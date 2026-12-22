package jo.mishwar.web;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Time;
import jo.mishwar.security.Audit;
import jo.mishwar.security.Crypto;
import jo.mishwar.security.Moderation;
import jo.mishwar.service.Cars;
import jo.mishwar.service.Payments;
import jo.mishwar.service.Pricing;
import jo.mishwar.service.Trips;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/** Trip changes, additional drivers, after-trip charges and review replies. */
@RestController
@RequestMapping("/v1/bookings")
public record TripExtrasController(Db db, Audit audit, Pricing pricing, Payments payments, Cars cars, Trips trips) {
    private static final int TANK_LITRES = 50;
    private Map<String, Object> out(Caller c, String id) { return J.obj("booking", trips.view(c, id)); }

    @PostMapping("/reviews/{reviewId}/reply") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> reply(Caller c, @PathVariable String reviewId, @RequestBody(required = false) JsonNode json) {
        String text = Moderation.clean(Body.of(json).str("reply", 2, 600), false).body();
        if (!db.exists("SELECT 1 x FROM reviews WHERE id = ? AND target_user_id = ? AND published_at IS NOT NULL", reviewId, c.id())) throw ApiException.notFound("Review");
        if (db.run("UPDATE reviews SET reply = ?, replied_at = ? WHERE id = ? AND reply IS NULL", text, Time.now(), reviewId) == 0) throw new ApiException(409, "You already replied");
        audit.log(c, "review.replied", reviewId);
        return J.obj("ok", true);
    }

    // ---------------- Change or extend a trip ----------------
    private record Plan(String start, String end, Pricing.Quote quote, double total, double diff) {}

    /** The same trip on new dates, with the plan, delivery, extras, promo and credit agreed at booking. */
    private Plan price(Row b, Row car, String start, String end) {
        List<Map<String, Object>> extras = J.list(b.str("extras"));
        Pricing.Quote q = pricing.quote(car, extras, new Pricing.Options(start, end, b.str("insurance_plan"), false, extras.stream().map(x -> (String) x.get("key")).toList(), null, 0));
        double total = Pricing.round(Math.max(0, q.total() + b.num("delivery_fee") - b.num("promo_discount") - b.num("credit_used")));
        return new Plan(start, end, q, total, Pricing.round(total - b.num("total")));
    }
    private Row car(Row b) { return db.one("SELECT * FROM cars WHERE id = ? FOR UPDATE", b.get("car_id")); }

    private Plan plan(Caller c, Row b, Body in) {
        Trips.only(c, b, "guest", "Only the renter can ask to change the trip");
        boolean active = b.is("status", "active"); String now = Time.now(), was = b.str("start_at");
        if (!active && !b.is("status", "confirmed")) throw new ApiException(409, "Only confirmed trips can be changed");
        String start = active || !in.has("start") ? was : in.instant("start"), end = in.instant("end");
        if (start.equals(was) && end.equals(b.str("end_at"))) throw new ApiException(400, "Nothing to change");
        if (end.compareTo(now) <= 0 || (!start.equals(was) && start.compareTo(now) < 0)) throw new ApiException(400, "Those dates are not possible");
        Cars.checkRange(start, end);
        Row car = car(b);
        if (!cars.available(car, start, end, b.str("id"))) throw new ApiException(409, "The car is not available for these dates", "UNAVAILABLE");
        Plan p = price(b, car, start, end);
        // Returning early during a trip is allowed but not refunded: the owner already reserved those days.
        return active && p.diff < 0 ? new Plan(start, end, p.quote, b.num("total"), 0) : p;
    }

    @PostMapping("/{id}/changes/preview")
    Map<String, Object> preview(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        return trips.locked(c, id, b -> { Plan p = plan(c, b, Body.of(json)); return J.obj("start", p.start, "end", p.end, "days", p.quote.days(), "newTotal", p.total, "diff", p.diff); });
    }
    @PostMapping("/{id}/changes") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> request(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        return trips.locked(c, id, b -> {
            Plan p = plan(c, b, Body.of(json));
            if (db.exists("SELECT 1 x FROM trip_changes WHERE booking_id = ? AND status = 'pending'", id)) throw new ApiException(409, "A change request is already waiting", "CHANGE_PENDING");
            String cid = Db.id();
            db.insert("trip_changes", "id", cid, "booking_id", id, "by_user", c.id(), "new_start", p.start, "new_end", p.end, "new_total", p.total, "diff", p.diff, "created_at", Time.now());
            db.notify(b.str("host_id"), "طلب تعديل رحلة / Trip change request", Time.jordanDate(p.start) + " → " + Time.jordanDate(p.end), Trips.link(b));
            audit.log(c, "trip.change_requested", id, J.obj("change", cid, "diff", p.diff));
            return out(c, id);
        });
    }
    @PostMapping("/{id}/changes/{changeId}/respond")
    Map<String, Object> respond(Caller c, @PathVariable String id, @PathVariable String changeId, @RequestBody(required = false) JsonNode json) {
        boolean accept = Body.of(json).bool("accept");
        return trips.locked(c, id, b -> {
            Trips.only(c, b, "host", "Only the owner can respond");
            Row ch = db.one("SELECT * FROM trip_changes WHERE id = ? AND booking_id = ? AND status = 'pending'", changeId, id);
            if (ch == null) throw new ApiException(404, "This request was already handled");
            if (accept) apply(b, ch); else db.run("UPDATE trip_changes SET status = 'declined', decided_at = ? WHERE id = ?", Time.now(), changeId);
            db.notify(b.str("guest_id"), accept ? "تمت الموافقة على التعديل ✅ / Change approved" : "تم رفض التعديل / Change declined", Time.jordanDate(ch.str("new_start")) + " → " + Time.jordanDate(ch.str("new_end")), Trips.link(b));
            audit.log(c, accept ? "trip.change_accepted" : "trip.change_declined", id, J.obj("change", changeId, "diff", ch.get("diff")));
            return out(c, id);
        });
    }
    private void apply(Row b, Row ch) {
        String id = b.str("id"), cid = ch.str("id"), start = ch.str("new_start"), end = ch.str("new_end"); double diff = ch.num("diff"); boolean active = b.is("status", "active");
        if (!active && !b.is("status", "confirmed")) throw new ApiException(409, "This trip can no longer be changed");
        Row car = car(b);
        if (!cars.available(car, start, end, id)) throw new ApiException(409, "The car is not available for these dates", "UNAVAILABLE");
        Plan p = price(b, car, start, end); boolean early = active && diff == 0; // early return: dates move, money stays
        if (!early && p.total != ch.num("new_total")) throw new ApiException(409, "The price changed since this request. Ask the renter to send it again.", "PRICE_CHANGED");
        if (diff > 0) payments.chargeExtra(b, "change_charge", diff, cid + ":charge");
        if (diff < 0) payments.refund(b, -diff, cid + ":refund");
        Pricing.Quote q = p.quote;
        if (early) db.run("UPDATE bookings SET end_at = ? WHERE id = ?", end, id);
        else db.run("UPDATE bookings SET start_at = ?, end_at = ?, days = ?, subtotal = ?, discount = ?, service_fee = ?, insurance_fee = ?, extras = ?, extras_fee = ?, total = ? WHERE id = ?",
            start, end, q.days(), q.subtotal(), q.discount(), q.serviceFee(), q.insuranceFee(), J.write(q.extras()), q.extrasFee(), p.total, id);
        // Each accepted change is chained to the signed contract, so the history cannot be rewritten.
        Row last = db.one("SELECT amendment_hash FROM trip_changes WHERE booking_id = ? AND status = 'accepted' ORDER BY decided_at DESC LIMIT 1", id);
        String hash = Crypto.sha256(String.join("|", last != null ? last.str("amendment_hash") : b.str("contract_hash"), cid, start, end, J.text(ch.num("new_total"))));
        db.run("UPDATE trip_changes SET status = 'accepted', decided_at = ?, amendment_hash = ? WHERE id = ?", Time.now(), hash, cid);
    }

    // ---------------- Additional drivers ----------------
    @PostMapping("/{id}/drivers") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> invite(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        String email = Body.of(json).email("email");
        return trips.locked(c, id, b -> {
            Trips.only(c, b, "guest", "Only the renter can add drivers");
            if (!List.of("approved", "confirmed", "active").contains(b.str("status"))) throw new ApiException(409, "Drivers can be added once the trip is approved");
            Row u = db.one("SELECT id FROM users WHERE email = ? AND deleted_at IS NULL AND kyc_status = 'verified'", email);
            // Same answer for unknown and unverified emails, so this cannot be used to look people up.
            if (u == null || u.is("id", b.str("guest_id")) || u.is("id", b.str("host_id"))) throw new ApiException(404, "No verified Mishwar driver uses this email. Ask them to sign up and verify first.", "DRIVER_NOT_FOUND");
            if (db.exists("SELECT 1 x FROM booking_drivers WHERE booking_id = ? AND user_id = ?", id, u.get("id"))) return out(c, id);
            if (db.count("booking_drivers WHERE booking_id = ?", id) >= 3) throw new ApiException(400, "Up to 3 additional drivers");
            db.insert("booking_drivers", "booking_id", id, "user_id", u.get("id"), "created_at", Time.now());
            db.notify(u.str("id"), "دعوة كسائق إضافي / Additional driver invite", c.name() + " added you as a driver.", J.obj("driverInvite", id));
            audit.log(c, "trip.driver_invited", id, J.obj("driver", u.get("id")));
            return out(c, id);
        });
    }
    @PostMapping("/{id}/drivers/respond")
    Map<String, Object> answer(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        boolean accept = Body.of(json).bool("accept");
        if (db.run("UPDATE booking_drivers SET status = ? WHERE booking_id = ? AND user_id = ? AND status = 'invited'", accept ? "accepted" : "declined", id, c.id()) == 0) throw ApiException.notFound("Invitation");
        Row b = db.one("SELECT * FROM bookings WHERE id = ?", id);
        for (String k : List.of("guest_id", "host_id")) db.notify(b.str(k), accept ? "سائق إضافي موثّق / Additional driver confirmed" : "السائق رفض الدعوة / Driver declined", c.name(), Trips.link(b));
        audit.log(c, accept ? "trip.driver_accepted" : "trip.driver_declined", id);
        return J.obj("ok", true);
    }
    @DeleteMapping("/{id}/drivers/{userId}")
    Map<String, Object> remove(Caller c, @PathVariable String id, @PathVariable String userId) {
        Trips.only(c, trips.load(c, id), "guest", "Only the renter can remove drivers");
        db.run("DELETE FROM booking_drivers WHERE booking_id = ? AND user_id = ?", id, userId);
        audit.log(c, "trip.driver_removed", id, J.obj("driver", userId));
        return out(c, id);
    }

    // ---------------- After-trip charges ----------------
    /** What the pick-up and return records say is owed. The owner still decides whether to ask for it. */
    private List<Map<String, Object>> suggest(Row b) {
        Row car = db.one("SELECT * FROM cars WHERE id = ?", b.get("car_id")); String sql = "SELECT * FROM inspections WHERE booking_id = ? AND phase = ? ORDER BY created_at ";
        Row out = db.one(sql + "LIMIT 1", b.get("id"), "checkin"), back = db.one(sql + "DESC LIMIT 1", b.get("id"), "checkout"); List<Map<String, Object>> list = new ArrayList<>();
        if (out == null || back == null) return list;
        int km = back.integer("odometer") - out.integer("odometer") - car.integer("mileage_limit") * b.integer("days"), before = out.integer("fuel_level"), after = back.integer("fuel_level"); double perKm = car.num("extra_km_price");
        if (km > 0 && perKm > 0 && !Trips.hasExtra(b, "unlimited_km")) list.add(J.obj("kind", "extra_km", "amount", Pricing.round(km * perKm), "note", km + " km × " + J.text(perKm) + " JOD"));
        if (before - after >= 10 && !car.is("fuel", "electric") && !Trips.hasExtra(b, "prepaid_fuel")) list.add(J.obj("kind", "fuel", "amount", Pricing.round((before - after) / 100.0 * TANK_LITRES), "note", "Fuel " + before + "% → " + after + "%")); // 1 JOD a litre
        double late = (Time.ms(back.str("created_at")) - Time.ms(b.str("end_at"))) / 6e4, day = b.num("price_day");
        if (late > 30) list.add(J.obj("kind", "late", "amount", Pricing.round(Math.min(day, Math.ceil((late - 30) / 60) * day / 3)), "note", Math.round(late) + " min late"));
        return list;
    }
    @GetMapping("/{id}/charges")
    Map<String, Object> charges(Caller c, @PathVariable String id) {
        Row b = trips.load(c, id); List<Row> items = db.all("SELECT * FROM trip_charges WHERE booking_id = ? ORDER BY created_at", id);
        Set<String> asked = items.stream().filter(x -> !x.is("status", "cancelled")).map(x -> x.str("kind")).collect(Collectors.toSet());
        return J.obj("items", items.stream().map(Trips::charge).toList(), "suggestions", Trips.role(c, b).equals("host") && b.is("status", "completed") ? suggest(b).stream().filter(s -> !asked.contains(s.get("kind"))).toList() : List.of());
    }
    @PostMapping("/{id}/charges") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> ask(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Body in = Body.of(json); String kind = in.oneOf("kind", List.of("extra_km", "fuel", "late", "cleaning", "fine", "other")), note = Moderation.text(in.str("note", 3, 400)); double amount = in.money("amount", 1000);
        return trips.locked(c, id, b -> {
            Trips.only(c, b, "host", "Only the owner can request a charge");
            if (!b.is("status", "completed")) throw new ApiException(409, "Charges are for completed trips");
            int days = kind.equals("fine") ? 90 : 7; // traffic fines arrive late
            if (System.currentTimeMillis() - Time.ms(b.str("completed_at")) > days * 864e5) throw new ApiException(409, "This type of charge must be requested within " + days + " days", "TOO_LATE");
            if (db.count("trip_charges WHERE booking_id = ? AND status <> 'cancelled'", id) >= 10) throw new ApiException(400, "Too many charges on this trip");
            db.insert("trip_charges", "id", Db.id(), "booking_id", id, "kind", kind, "amount", amount, "note", note, "created_at", Time.now());
            db.notify(b.str("guest_id"), "طلب رسوم بعد الرحلة / After-trip charge", J.text(amount) + " JOD — review it: pay or dispute.", Trips.link(b));
            audit.log(c, "charge.requested", id, J.obj("kind", kind, "amount", amount));
            return out(c, id);
        });
    }
    /** The renter pays or disputes; the owner can withdraw. Nothing is charged without the renter or a reviewer. */
    @PostMapping("/{id}/charges/{chargeId}/{action:pay|dispute|withdraw}")
    Map<String, Object> act(Caller c, @PathVariable String id, @PathVariable String chargeId, @PathVariable String action, @RequestBody(required = false) JsonNode json) {
        boolean withdraw = action.equals("withdraw");
        return trips.locked(c, id, b -> {
            Trips.only(c, b, withdraw ? "host" : "guest", "Not allowed");
            Row x = db.one("SELECT * FROM trip_charges WHERE id = ? AND booking_id = ? AND status IN ('pending','disputed')", chargeId, id);
            if (x == null) throw ApiException.notFound("Charge");
            String title;
            if (action.equals("pay")) {
                payments.chargeExtra(b, "charge_" + x.str("kind"), x.num("amount"), chargeId + ":charge");
                payments.schedulePayout(b, "charge:" + chargeId, x.num("amount"));
                db.run("UPDATE trip_charges SET status = 'paid', decided_at = ? WHERE id = ?", Time.now(), chargeId); title = "تم دفع الرسوم ✅ / Charge paid";
            } else if (withdraw) {
                db.run("UPDATE trip_charges SET status = 'cancelled', decided_at = ? WHERE id = ?", Time.now(), chargeId); title = "تم سحب الرسوم / Charge withdrawn";
            } else {
                db.run("UPDATE trip_charges SET status = 'disputed', dispute_reason = ? WHERE id = ?", Moderation.text(Body.of(json).str("reason", 5, 600)), chargeId); title = "اعتراض على الرسوم / Charge disputed";
            }
            db.notify(b.str(withdraw ? "guest_id" : "host_id"), title, J.text(x.num("amount")) + " JOD", Trips.link(b));
            audit.log(c, "charge." + action, id, J.obj("charge", chargeId, "amount", x.get("amount")));
            return out(c, id);
        });
    }
}
