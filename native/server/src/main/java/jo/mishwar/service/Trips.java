package jo.mishwar.service;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import jo.mishwar.security.Sessions;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Loading, locking and showing trips, plus the background housekeeping. */
@Component
public record Trips(Db db, Cars cars, Payments payments) {
    public static final List<String> CONTACT_OK = List.of("confirmed", "active", "completed");

    public static String role(Caller c, Row b) { return b.is("guest_id", c.id()) ? "guest" : b.is("host_id", c.id()) ? "host" : "admin"; }
    private static Row check(Caller c, Row b) {
        if (b == null || (role(c, b).equals("admin") && !c.admin())) throw ApiException.notFound("Trip"); // same answer as a trip that does not exist
        return b;
    }
    public Row load(Caller c, String id) { return check(c, db.one("SELECT * FROM bookings WHERE id = ?", id)); }
    /** Runs fn while holding the trip's row, so two requests can never both pay, cancel or finish the same trip. */
    public <T> T locked(Caller c, String id, Function<Row, T> fn) { return db.tx(() -> fn.apply(check(c, db.one("SELECT * FROM bookings WHERE id = ? FOR UPDATE", id)))); }
    public static void only(Caller c, Row b, String role, String message) { if (!role(c, b).equals(role)) throw new ApiException(403, message); }
    public String otherSide(Caller c, Row b) { return role(c, b).equals("guest") ? b.str("host_id") : b.str("guest_id"); }

    public void returnCredit(Row b) { if (b.num("credit_used") > 0) db.run("UPDATE users SET credit = credit + ? WHERE id = ?", b.get("credit_used"), b.get("guest_id")); }

    public static boolean hasExtra(Row b, String key) { return J.list(b.str("extras")).stream().anyMatch(x -> key.equals(x.get("key"))); }
    public static Map<String, Object> change(Row c) { return J.obj("id", c.get("id"), "byUser", c.get("by_user"), "newStart", c.get("new_start"), "newEnd", c.get("new_end"), "newTotal", c.get("new_total"), "diff", c.get("diff"), "status", c.get("status"), "amendmentHash", c.get("amendment_hash")); }
    public static Map<String, Object> charge(Row c) { return J.obj("id", c.get("id"), "kind", c.get("kind"), "amount", c.get("amount"), "note", c.get("note"), "status", c.get("status"), "disputeReason", c.get("dispute_reason"), "createdAt", c.get("created_at")); }
    public static Map<String, Object> link(Row b) { return J.obj("bookingId", b.get("id")); }
    // ---------------- Live trip ----------------
    public Row share(String booking) { return db.one("SELECT * FROM trip_shares WHERE booking_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1", booking, Time.now()); }
    /** Run when a trip ends, or its renter stops sharing: the link dies and the places are forgotten. */
    public void endLive(String booking) {
        db.run("UPDATE trip_shares SET revoked_at = ? WHERE booking_id = ? AND revoked_at IS NULL", Time.now(), booking);
        db.run("DELETE FROM trip_locations WHERE booking_id = ?", booking);
    }
    /** What the trip screen needs for the share switch and the damage report. */
    private void live(Map<String, Object> out, Row b, String role) {
        Row s = role.equals("guest") ? share(b.str("id")) : null, d = db.one("SELECT * FROM damage_checks WHERE booking_id = ? ORDER BY created_at DESC LIMIT 1", b.get("id"));
        Map<String, Object> check = d == null ? null : J.obj("mode", d.get("check_mode"), "verdict", d.get("verdict"), "at", d.get("created_at"));
        if (d != null) J.tree(d.str("details")).properties().forEach(e -> check.put(e.getKey(), e.getValue()));
        out.put("sharing", s == null ? null : J.obj("since", s.get("created_at"), "until", s.get("expires_at")));
        out.put("damageCheck", check);
        out.put("canDamageCheck", b.is("status", "completed") && !role.equals("admin") && ((Number) db.one("SELECT count(DISTINCT phase) n FROM inspections WHERE booking_id = ? AND phase IN ('checkin','checkout')", b.get("id")).get("n")).intValue() == 2); // nothing to compare without both sets of photos
    }

    public static boolean reviewOpen(Row b) { return Time.ms(b.str("end_at")) > System.currentTimeMillis() - Settings.REVIEW_WINDOW_DAYS * 864e5; }

    public Map<String, Object> view(Caller c, String id) { return view(c, db.one("SELECT * FROM bookings WHERE id = ?", id)); }
    public Map<String, Object> view(Caller c, Row b) {
        String role = role(c, b); String id = b.str("id"); boolean open = CONTACT_OK.contains(b.str("status"));
        Row car = db.one("SELECT * FROM cars WHERE id = ?", b.get("car_id"));
        Row other = db.one("SELECT * FROM users WHERE id = ?", otherSide(c, b));
        Map<String, Object> person = Sessions.publicUser(other); person.put("phone", open ? other.get("phone") : null);
        boolean reviewed = db.exists("SELECT 1 x FROM reviews WHERE booking_id = ? AND author_id = ?", id, c.id());
        List<Map<String, Object>> extras = J.list(b.str("extras")); extras.forEach(x -> x.put("label", Pricing.extraLabel(x.get("key"))));
        List<Row> inspections = db.all("SELECT phase, by_user, odometer, fuel_level, notes, photos, created_at, chain_hash FROM inspections WHERE booking_id = ? ORDER BY created_at", id);
        inspections.forEach(i -> i.put("photos", J.list(i.str("photos")).stream().map(p -> J.obj("url", c.base() + "/media/" + p.get("name"), "sha256", p.get("sha256"))).toList()));
        Map<String, Object> out = J.obj("id", id, "role", role, "status", b.get("status"), "startAt", b.get("start_at"), "endAt", b.get("end_at"), "days", b.get("days"),
            "price", J.obj("priceDay", b.get("price_day"), "subtotal", b.get("subtotal"), "discount", b.get("discount"), "serviceFee", b.get("service_fee"), "insurancePlan", b.get("insurance_plan"), "insuranceFee", b.get("insurance_fee"),
                "deliveryFee", b.get("delivery_fee"), "extras", extras, "extrasFee", b.get("extras_fee"), "promoCode", b.get("promo_code"), "promoDiscount", b.get("promo_discount"), "creditUsed", b.get("credit_used"), "total", b.get("total"), "deposit", b.get("deposit")),
            "pickup", open && car.has("lat") && car.has("lng") ? J.obj("lat", car.get("lat"), "lng", car.get("lng")) : null, // the exact spot, only once confirmed
            "deliveryAddress", b.get("delivery_address"), "cancelPolicy", b.get("cancel_policy"), "refundAmount", b.get("refund_amount"),
            "contractSigned", b.has("guest_signed_at") && b.has("host_signed_at"), "contractHash", b.get("contract_hash"), "car", cars.card(c, car), "other", person,
            "drivers", db.all("SELECT u.id, u.name, d.status FROM booking_drivers d JOIN users u ON u.id = d.user_id WHERE d.booking_id = ? ORDER BY d.created_at", id),
            "changes", db.all("SELECT * FROM trip_changes WHERE booking_id = ? ORDER BY created_at DESC", id).stream().map(Trips::change).toList(),
            "charges", db.all("SELECT * FROM trip_charges WHERE booking_id = ? ORDER BY created_at", id).stream().map(Trips::charge).toList(),
            "inspections", inspections, "reviewed", reviewed, "canReview", b.is("status", "completed") && !reviewed && reviewOpen(b), "createdAt", b.get("created_at"));
        live(out, b, role);
        if (role.equals("host")) { out.put("hostEarns", Pricing.net(b)); out.put("risk", J.obj("score", b.get("risk_score"), "flags", J.any(b.str("risk_flags")))); }
        return out;
    }

    public String contract(Row b) {
        if (b.has("contract_text")) return b.str("contract_text"); // once signed, always the exact text that was signed
        Row car = db.one("SELECT * FROM cars WHERE id = ?", b.get("car_id"));
        String guest = db.one("SELECT name FROM users WHERE id = ?", b.get("guest_id")).str("name"); String host = db.one("SELECT name FROM users WHERE id = ?", b.get("host_id")).str("name");
        String extras = J.list(b.str("extras")).stream().map(x -> (String) Pricing.EXTRAS.get(x.get("key")).get("en")).collect(Collectors.joining(", "));
        String km = hasExtra(b, "unlimited_km") ? "unlimited/مفتوح" : car.integer("mileage_limit") + " km/day, then " + J.text(car.num("extra_km_price")) + " JOD/km";
        return List.of(
            "MISHWAR PEER-TO-PEER VEHICLE RENTAL AGREEMENT / عقد تأجير مركبة بين أفراد — مشوار",
            "Booking: " + b.str("id"),
            "Owner/المالك: " + host + "  —  Renter/المستأجر: " + guest,
            "Vehicle/المركبة: " + car.str("make") + " " + car.str("model") + " " + car.integer("year") + " (" + car.str("city") + ")",
            "Period/المدة: " + b.str("start_at") + " → " + b.str("end_at") + " (" + b.integer("days") + " day/s)",
            "Total/المجموع: " + J.text(b.num("total")) + " JOD  ·  Security deposit hold/التأمين المسترد: " + J.text(b.num("deposit")) + " JOD",
            "Protection plan/الحماية: " + b.str("insurance_plan") + " (deductible " + Pricing.INSURANCE.get(b.str("insurance_plan")).get("deductible") + " JOD)",
            extras.isEmpty() ? "" : "Extras/إضافات: " + extras,
            "Mileage limit/حد الكيلومترات: " + km + " · Fuel/الوقود: " + car.str("fuel_policy"),
            "Cancellation/الإلغاء: " + Pricing.CANCEL.get(b.str("cancel_policy")).get("en"),
            "1. Only the verified renter and verified additional drivers added in the app may drive. 2. No smoking, racing, towing or off-road use. 3. Traffic fines during the trip are the renter's responsibility.",
            "4. Both parties record the car with photos at pick-up and return in the app; these photos are the reference for any damage claim.",
            "5. Damage claims must be opened within 48 hours of return. 6. Leaving Jordan with the vehicle is prohibited.",
            car.has("rules") ? "Owner rules/شروط المالك: " + car.str("rules") : ""
        ).stream().filter(s -> !s.isEmpty()).collect(Collectors.joining("\n"));
    }

    /** Every minute: expire stale requests, release deposits after the claim window, send due payouts. */
    @Scheduled(fixedDelay = 60_000, initialDelay = 20_000)
    public void sweep() {
        for (Row s : db.all("SELECT id FROM bookings WHERE (status = 'pending' AND created_at < ?) OR (status = 'approved' AND approved_at < ?)", Time.ago(Duration.ofHours(24)), Time.ago(Duration.ofHours(3)))) {
            db.tx(() -> {
                Row b = db.one("SELECT * FROM bookings WHERE id = ? AND status IN ('pending','approved') FOR UPDATE", s.get("id"));
                if (b == null) return null; // paid or answered in the meantime
                db.run("UPDATE bookings SET status = 'expired' WHERE id = ?", b.get("id"));
                returnCredit(b);
                db.notify(b.str("guest_id"), "انتهت صلاحية الطلب / Request expired", "The request expired before it was confirmed.", link(b));
                return null;
            });
        }
        db.run("UPDATE trip_changes SET status = 'expired' WHERE status = 'pending' AND created_at < ?", Time.ago(Duration.ofHours(24)));
        payments.sendDuePayouts();
        for (Row d : db.all("SELECT b.id FROM bookings b JOIN payments p ON p.booking_id = b.id AND p.kind = 'deposit_hold' AND p.status = 'held' WHERE b.status = 'completed' AND b.completed_at < ? "
            + "AND NOT EXISTS (SELECT 1 FROM claims c WHERE c.booking_id = b.id AND c.status = 'open')", Time.ago(Duration.ofHours(Settings.DEPOSIT_RELEASE_HOURS)))) {
            db.tx(() -> {
                Row b = db.one("SELECT * FROM bookings WHERE id = ? FOR UPDATE", d.get("id"));
                payments.releaseDeposit(b, 0);
                db.notify(b.str("guest_id"), "تم إرجاع التأمين / Deposit released", "Your " + J.text(b.num("deposit")) + " JOD deposit hold was released.", link(b));
                return null;
            });
        }
    }
}
