package jo.mishwar.web;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import jo.mishwar.security.Audit;
import jo.mishwar.security.Crypto;
import jo.mishwar.security.Moderation;
import jo.mishwar.service.Cars;
import jo.mishwar.service.Files;
import jo.mishwar.service.Payments;
import jo.mishwar.service.Pricing;
import jo.mishwar.service.Trips;
import jo.mishwar.service.Trust;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;

/** The life of a trip: request, contract, payment, pick-up, return, messages, reviews and claims. */
@RestController
@RequestMapping("/v1/bookings")
public record BookingController(Db db, Audit audit, Files files, Pricing pricing, Payments payments, Trust trust, Cars cars, Trips trips) {
    private Map<String, Object> out(Caller c, Row b) { return J.obj("booking", trips.view(c, b.str("id"))); }

    @GetMapping
    Map<String, Object> list(Caller c, @RequestParam(defaultValue = "guest") String as) {
        return J.obj("items", db.all("SELECT * FROM bookings WHERE " + (as.equals("host") ? "host_id" : "guest_id") + " = ? ORDER BY start_at DESC LIMIT 100", c.id()).stream().map(b -> trips.view(c, b)).toList());
    }
    @GetMapping("/{id}") Map<String, Object> get(Caller c, @PathVariable String id) { return J.obj("booking", trips.view(c, trips.load(c, id))); }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> create(Caller c, @RequestBody(required = false) JsonNode json) {
        c.requireVerified();
        Body b = Body.of(json); String start = b.instant("start"), end = b.instant("end"), address = b.optStr("deliveryAddress", 200), message = b.optStr("message", 600);
        if (Time.ms(start) < System.currentTimeMillis() - 5 * 60_000) throw new ApiException(400, "Start time is in the past");
        Cars.checkRange(start, end);
        Row listed = cars.active(b.str("carId", 36, 36));
        if (listed.is("host_id", c.id())) throw new ApiException(400, "You cannot book your own car");
        if (trust.blocked(c.id(), listed.str("host_id"))) throw new ApiException(403, "This booking is not possible", "BLOCKED");
        if (b.bool("delivery", false) && (address == null || address.isEmpty())) throw new ApiException(400, "Delivery address required");
        Trust.Risk risk = trust.risk(c.user(), listed, pricing.quote(listed, cars.options(b, c, start, end)).total(), start);
        if (risk.score() >= 80) {
            db.insert("reports", "id", Db.id(), "reporter_id", "system", "target_type", "user", "target_id", c.id(), "reason", "high_risk_booking", "details", J.write(risk), "created_at", Time.now());
            audit.log(c, "booking.blocked_risk", listed.str("id"), J.obj("score", risk.score(), "flags", risk.flags()));
            throw new ApiException(403, "We need to review your account before this trip. Our team will contact you.", "RISK_REVIEW");
        }
        return db.tx(() -> {
            // Holding the car's row means two renters cannot take the same dates.
            Row car = db.one("SELECT * FROM cars WHERE id = ? AND status = 'active' FOR UPDATE", listed.get("id"));
            if (car == null) throw ApiException.notFound("Car");
            String problem = Cars.ruleProblem(car, start, end);
            if (problem != null) throw new ApiException(400, problem, "TRIP_RULES");
            if (!cars.available(car, start, end, null)) throw new ApiException(409, "The car is not available for these dates", "UNAVAILABLE");
            Caller fresh = c.as(db.one("SELECT * FROM users WHERE id = ? FOR UPDATE", c.id())); // current credit and promo use
            Pricing.Quote q = pricing.quote(car, cars.options(b, fresh, start, end));
            boolean instant = car.flag("instant_book") && risk.score() < 50; String id = Db.id(); String now = Time.now();
            db.insert("bookings", "id", id, "car_id", car.get("id"), "guest_id", c.id(), "host_id", car.get("host_id"), "start_at", start, "end_at", end, "days", q.days(), "price_day", q.priceDay(), "subtotal", q.subtotal(), "discount", q.discount(),
                "service_fee", q.serviceFee(), "insurance_plan", q.insurancePlan(), "insurance_fee", q.insuranceFee(), "delivery_fee", q.deliveryFee(), "total", q.total(), "deposit", q.deposit(), "delivery_address", q.deliveryFee() > 0 || b.bool("delivery", false) ? address : null,
                "status", instant ? "approved" : "pending", "cancel_policy", car.get("cancel_policy"), "risk_score", risk.score(), "risk_flags", J.write(risk.flags()), "approved_at", instant ? now : null, "host_signed_at", instant ? now : null,
                "extras", J.write(q.extras()), "extras_fee", q.extrasFee(), "promo_code", q.promoCode(), "promo_discount", q.promoDiscount(), "credit_used", q.creditUsed(), "created_at", now);
            if (q.creditUsed() > 0) db.run("UPDATE users SET credit = credit - ? WHERE id = ?", q.creditUsed(), c.id());
            if (message != null && !message.isEmpty()) {
                Moderation.Clean m = Moderation.clean(message, false);
                db.insert("messages", "id", Db.id(), "booking_id", id, "sender_id", c.id(), "body", m.body(), "flagged", m.flagged() ? 1 : 0, "created_at", now);
            }
            db.notify(car.str("host_id"), instant ? "حجز فوري جديد / New instant booking" : "طلب حجز جديد / New booking request", car.str("make") + " " + car.str("model") + ": " + Time.jordanDate(start) + " → " + Time.jordanDate(end), J.obj("bookingId", id));
            audit.log(c, "booking.created", id, J.obj("instant", instant, "risk", risk.score()));
            return J.obj("booking", trips.view(c, id), "next", instant ? "pay" : "wait_for_host");
        });
    }

    @PostMapping("/{id}/respond")
    Map<String, Object> respond(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        boolean accept = Body.of(json).bool("accept");
        return trips.locked(c, id, b -> {
            Trips.only(c, b, "host", "Only the owner can respond");
            if (!b.is("status", "pending")) throw new ApiException(409, "This request was already handled");
            if (accept) db.run("UPDATE bookings SET status = 'approved', approved_at = ?, host_signed_at = ? WHERE id = ?", Time.now(), Time.now(), id);
            else { db.run("UPDATE bookings SET status = 'declined' WHERE id = ?", id); trips.returnCredit(b); }
            db.notify(b.str("guest_id"), accept ? "تمت الموافقة ✅ / Approved" : "تم الرفض / Declined", accept ? "Pay within 3 hours to confirm your trip." : "The owner could not accept this request.", Trips.link(b));
            audit.log(c, accept ? "booking.approved" : "booking.declined", id);
            return out(c, b);
        });
    }

    @GetMapping("/{id}/contract")
    Map<String, Object> contract(Caller c, @PathVariable String id) {
        Row b = trips.load(c, id); String text = trips.contract(b);
        return J.obj("text", text, "hash", Crypto.sha256(text), "guestSignedAt", b.get("guest_signed_at"), "hostSignedAt", b.get("host_signed_at"),
            "amendments", db.all("SELECT * FROM trip_changes WHERE booking_id = ? AND status = 'accepted' ORDER BY decided_at", id).stream().map(Trips::change).toList());
    }

    /** Pay = the renter signs the contract, the card is charged and the deposit is held. */
    @PostMapping("/{id}/pay")
    Map<String, Object> pay(Caller c, @PathVariable String id, @RequestHeader(name = "Idempotency-Key", defaultValue = "") String key, @RequestBody(required = false) JsonNode json) {
        Body in = Body.of(json); String signature = in.str("signature", 2, 80), hash = in.str("contractHash", 64, 64);
        in.mustBeTrue("acceptTerms");
        if (key.length() < 8 || key.length() > 80) throw ApiException.invalid("Idempotency-Key", "Must be 8 to 80 characters");
        return trips.locked(c, id, b -> {
            Trips.only(c, b, "guest", "Only the renter pays");
            if (b.is("status", "confirmed")) { Map<String, Object> r = out(c, b); r.put("replay", true); return r; }
            if (!b.is("status", "approved")) throw new ApiException(409, "This trip is not waiting for payment");
            String text = trips.contract(b);
            if (!Crypto.sha256(text).equals(hash)) throw new ApiException(409, "The contract changed, please review it again", "CONTRACT_CHANGED");
            if (!signature.equalsIgnoreCase(c.name())) throw new ApiException(400, "Type your full name exactly as on your profile to sign", "BAD_SIGNATURE");
            payments.chargeTrip(b, key);
            db.run("UPDATE bookings SET status = 'confirmed', paid_at = ?, guest_signed_at = ?, contract_hash = ?, contract_text = ? WHERE id = ?", Time.now(), Time.now(), hash, text, id);
            db.notify(b.str("host_id"), "تم تأكيد الرحلة 🎉 / Trip confirmed", Time.jordanDate(b.str("start_at")).toString(), Trips.link(b));
            audit.log(c, "booking.paid", id, J.obj("total", b.get("total")));
            return out(c, b);
        });
    }

    @PostMapping("/{id}/cancel")
    Map<String, Object> cancel(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        String reason = Body.of(json).optStr("reason", 300);
        return trips.locked(c, id, b -> {
            String role = Trips.role(c, b); boolean paid = b.is("status", "confirmed");
            if (!List.of("pending", "approved", "confirmed").contains(b.str("status"))) throw new ApiException(409, "This trip cannot be cancelled now");
            double refund = paid ? Pricing.refund(b, role) : 0; double base = Math.max(0, b.num("total") - b.num("service_fee"));
            if (paid) {
                payments.refund(b, refund, id + ":refund"); payments.releaseDeposit(b, 0);
                // The owner keeps their share of whatever was not refunded.
                if (role.equals("guest") && base > 0) payments.schedulePayout(b, "cancellation", Pricing.round(Pricing.net(b) * (1 - Math.min(1, refund / base))));
            }
            db.run("UPDATE bookings SET status = 'cancelled', cancelled_by = ?, cancel_reason = ?, cancelled_at = ?, refund_amount = ? WHERE id = ?", role, reason, Time.now(), refund, id);
            db.run("UPDATE trip_changes SET status = 'cancelled' WHERE booking_id = ? AND status = 'pending'", id);
            trips.endLive(id); // a shared link must not outlive a cancelled trip
            if (!paid || refund >= base) trips.returnCredit(b);
            db.notify(trips.otherSide(c, b), "تم إلغاء الرحلة / Trip cancelled", reason == null || reason.isEmpty() ? "The trip was cancelled." : reason, Trips.link(b));
            audit.log(c, "booking.cancelled", id, J.obj("by", role, "refund", refund));
            Map<String, Object> r = out(c, b); r.put("refund", refund); return r;
        });
    }

    /** Pick-up and return records. Each one includes the hash of the one before, so photos cannot be swapped later. */
    @PostMapping("/{id}/inspection") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> inspection(Caller c, @PathVariable String id, @RequestParam(name = "photos", defaultValue = "") List<MultipartFile> photos, @RequestParam Map<String, String> form) {
        Body in = Body.form(form); boolean pickup = in.oneOf("phase", List.of("checkin", "checkout")).equals("checkin"); String phase = pickup ? "checkin" : "checkout";
        int km = in.integer("odometer", 0, 2_000_000), fuel = in.integer("fuelLevel", 0, 100); String notes = Moderation.text(in.optStr("notes", 600)); Double lat = in.optNum("lat", -90, 90), lng = in.optNum("lng", -180, 180);
        if (photos.size() < 4) throw new ApiException(400, "Take at least 4 photos: front, back, both sides", "NEED_PHOTOS");
        if (photos.size() > 12) throw new ApiException(400, "Up to 12 photos");
        return trips.locked(c, id, b -> {
            if (pickup && !List.of("confirmed", "active").contains(b.str("status"))) throw new ApiException(409, "Trip is not ready for pick-up");
            if (pickup && Time.ms(b.str("start_at")) - System.currentTimeMillis() > 12 * 36e5) throw new ApiException(409, "Pick-up opens 12 hours before the trip");
            if (!pickup && !b.is("status", "active")) throw new ApiException(409, "Trip has not started");
            Row first = db.one("SELECT odometer FROM inspections WHERE booking_id = ? AND phase = 'checkin' ORDER BY created_at LIMIT 1", id);
            if (!pickup && first != null && km < first.integer("odometer")) throw new ApiException(400, "Odometer is lower than at pick-up");
            Row last = db.one("SELECT chain_hash FROM inspections WHERE booking_id = ? ORDER BY created_at DESC LIMIT 1", id);
            List<Files.Stored> saved = files.savePublic(photos); String now = Time.now();
            List<String> parts = new ArrayList<>(List.of(last != null ? last.str("chain_hash") : b.str("contract_hash"), phase, c.id(), "" + km, "" + fuel));
            saved.forEach(s -> parts.add(s.sha256())); parts.add(now);
            String chain = Crypto.sha256(String.join("|", parts));
            db.insert("inspections", "id", Db.id(), "booking_id", id, "phase", phase, "by_user", c.id(), "odometer", km, "fuel_level", fuel, "notes", notes, "lat", lat, "lng", lng, "chain_hash", chain, "created_at", now,
                "photos", J.write(saved.stream().map(s -> J.obj("name", s.name(), "sha256", s.sha256())).toList()));
            if (pickup && b.is("status", "confirmed")) {
                db.run("UPDATE bookings SET status = 'active', started_at = ? WHERE id = ?", now, id);
                db.notify(trips.otherSide(c, b), "بدأت الرحلة 🚗 / Trip started", "Pick-up photos were recorded.", Trips.link(b));
            }
            if (!pickup) finish(b, now);
            audit.log(c, "trip." + phase, id, J.obj("chain", chain));
            Map<String, Object> r = out(c, b); r.put("chainHash", chain); return r;
        });
    }
    private void finish(Row b, String now) {
        String id = b.str("id"), guest = b.str("guest_id");
        db.run("UPDATE bookings SET status = 'completed', completed_at = ? WHERE id = ?", now, id);
        db.run("UPDATE trip_changes SET status = 'cancelled' WHERE booking_id = ? AND status = 'pending'", id);
        trips.endLive(id);
        db.run("UPDATE cars SET trips_count = trips_count + 1 WHERE id = ?", b.get("car_id"));
        db.run("UPDATE users SET points = points + ? WHERE id = ?", (int) b.num("total"), guest); // loyalty: 1 point for each JOD
        payments.schedulePayout(b, "trip", Pricing.net(b));
        // Referral reward, once, after the invited person's first finished trip.
        if (db.run("UPDATE users SET referral_paid = 1 WHERE id = ? AND referred_by IS NOT NULL AND referral_paid = 0", guest) > 0) {
            String inviter = db.one("SELECT referred_by FROM users WHERE id = ?", guest).str("referred_by");
            if (db.run("UPDATE users SET credit = credit + ? WHERE id = ? AND deleted_at IS NULL", Settings.REFERRAL_CREDIT, inviter) > 0) db.notify(inviter, "وصلك رصيد 🎁 / Credit earned", "Your friend finished a trip: +" + Settings.REFERRAL_CREDIT + " JOD.", null);
        }
        for (String u : List.of(guest, b.str("host_id"))) db.notify(u, "انتهت الرحلة ⭐ / Trip completed", "Leave a review — it stays hidden until both of you review.", Trips.link(b));
    }

    // ---------------- Messages ----------------
    @GetMapping("/{id}/messages")
    Map<String, Object> messages(Caller c, @PathVariable String id) {
        Row b = trips.load(c, id); List<Row> items = db.all("SELECT id, sender_id, body, created_at FROM messages WHERE booking_id = ? ORDER BY created_at LIMIT 500", id);
        items.forEach(m -> m.put("mine", m.is("sender_id", c.id())));
        return J.obj("contactsUnlocked", Trips.CONTACT_OK.contains(b.str("status")), "items", items);
    }
    @PostMapping("/{id}/messages") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> send(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Row b = trips.load(c, id); String text = Body.of(json).str("body", 1, 1000);
        if (trust.blocked(b.str("guest_id"), b.str("host_id"))) throw new ApiException(403, "Messaging is not available", "BLOCKED");
        if (db.count("messages WHERE sender_id = ? AND created_at > ?", c.id(), Time.ago(Duration.ofMinutes(1))) >= 15) throw new ApiException(429, "Slow down a little");
        Moderation.Clean m = Moderation.clean(text, Trips.CONTACT_OK.contains(b.str("status"))); String mid = Db.id(), now = Time.now();
        db.insert("messages", "id", mid, "booking_id", id, "sender_id", c.id(), "body", m.body(), "flagged", m.flagged() ? 1 : 0, "created_at", now);
        db.notify(trips.otherSide(c, b), "رسالة جديدة / New message", m.body().substring(0, Math.min(80, m.body().length())), Trips.link(b));
        return J.obj("message", J.obj("id", mid, "body", m.body(), "mine", true, "created_at", now), "filtered", m.flagged());
    }

    // ---------------- Reviews (two-way, double-blind) ----------------
    @PostMapping("/{id}/review") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> review(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Body in = Body.of(json); int rating = in.integer("rating", 1, 5); String comment = Moderation.text(in.optStr("comment", 1000)); Body s = Body.of(json == null ? null : json.get("scores"));
        return trips.locked(c, id, b -> {
            String role = Trips.role(c, b); boolean guest = role.equals("guest");
            if (role.equals("admin")) throw new ApiException(403, "Only the two sides can review");
            if (!b.is("status", "completed")) throw new ApiException(409, "You can review after the trip ends");
            if (!Trips.reviewOpen(b)) throw new ApiException(409, "The review window has closed");
            if (db.exists("SELECT 1 x FROM reviews WHERE booking_id = ? AND author_id = ?", id, c.id())) throw new ApiException(409, "Already reviewed");
            Map<String, Object> scores = J.obj();
            for (String k : guest ? List.of("cleanliness", "accuracy", "communication", "punctuality") : List.of("care", "punctuality", "communication", "rules")) scores.put(k, s.integer(k, 1, 5));
            String rid = Db.id();
            db.insert("reviews", "id", rid, "booking_id", id, "author_id", c.id(), "target_user_id", guest ? b.get("host_id") : b.get("guest_id"), "car_id", guest ? b.get("car_id") : null, "direction", guest ? "guest_to_host" : "host_to_guest",
                "rating", rating, "scores", J.write(scores), "comment", comment, "created_at", Time.now());
            trust.publishDueReviews();
            audit.log(c, "review.created", id);
            return J.obj("ok", true, "published", db.one("SELECT published_at FROM reviews WHERE id = ?", rid).has("published_at"));
        });
    }

    // ---------------- Damage claims and incidents ----------------
    @PostMapping("/{id}/claim") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> claim(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Body in = Body.of(json); double amount = in.money("amount", 10_000); String text = Moderation.text(in.str("description", 10, 1500));
        return trips.locked(c, id, b -> {
            Trips.only(c, b, "host", "Only the owner can open a claim");
            if (!b.is("status", "completed")) throw new ApiException(409, "Claims are for completed trips");
            if (b.str("completed_at").compareTo(Time.ago(Duration.ofHours(Settings.DEPOSIT_RELEASE_HOURS))) < 0) throw new ApiException(409, "The 48-hour claim window has closed");
            db.insert("claims", "id", Db.id(), "booking_id", id, "opened_by", c.id(), "amount", amount, "description", text, "created_at", Time.now());
            db.notify(b.str("guest_id"), "مطالبة أضرار / Damage claim opened", "Our team will compare pick-up and return photos.", Trips.link(b));
            audit.log(c, "claim.opened", id, J.obj("amount", amount));
            return J.obj("ok", true);
        });
    }
    @PostMapping("/{id}/incident") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> incident(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Row b = trips.load(c, id); Body in = Body.of(json); String kind = in.oneOf("kind", List.of("sos", "accident", "breakdown", "theft"));
        db.insert("incidents", "id", Db.id(), "booking_id", id, "user_id", c.id(), "kind", kind, "lat", in.optNum("lat", -90, 90), "lng", in.optNum("lng", -180, 180), "notes", in.optStr("notes", 600), "created_at", Time.now());
        db.notify(trips.otherSide(c, b), "⚠️ بلاغ أثناء الرحلة / Trip incident", kind + " reported", Trips.link(b));
        audit.log(c, "incident.reported", id, J.obj("kind", kind));
        return J.obj("ok", true, "emergency", J.obj("police", "911", "ambulance", "911", "civilDefense", "911", "roadside", "+962 6 000 0000", "mishwarSupport", "+962 6 000 0001"));
    }
}
