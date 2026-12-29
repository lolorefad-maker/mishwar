package jo.mishwar.web;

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
import jo.mishwar.security.Sessions;
import jo.mishwar.service.Alerts;
import jo.mishwar.service.Files;
import jo.mishwar.service.Payments;
import jo.mishwar.service.Pricing;
import jo.mishwar.service.Trips;
import jo.mishwar.service.Trust;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/** Reviewers' tools. WebConfig lets only admins reach any /v1/admin path. */
@RestController
@RequestMapping("/v1/admin")
public record AdminController(Db db, Settings settings, Audit audit, Sessions sessions, Files files, Payments payments, Trust trust, Trips trips, Alerts alerts) {
    private static final Map<String, Object> OK = Map.of("ok", true);
    private Row need(String what, String sql, Object... args) { Row r = db.one(sql, args); if (r == null) throw ApiException.notFound(what); return r; }

    @GetMapping("/overview")
    Map<String, Object> overview() {
        return J.obj("users", db.count("users WHERE deleted_at IS NULL"), "kycPending", db.count("users WHERE kyc_status = 'pending'"), "carsPending", db.count("cars WHERE status = 'pending'"),
            "reportsOpen", db.count("reports WHERE status = 'open'"), "claimsOpen", db.count("claims WHERE status = 'open'"), "activeTrips", db.count("bookings WHERE status = 'active'"),
            "gmv", db.one("SELECT COALESCE(SUM(total), 0) s FROM bookings WHERE status IN ('confirmed','active','completed')").get("s"), "auditChain", audit.verify());
    }

    // ---------------- Identity ----------------
    @GetMapping("/kyc")
    Map<String, Object> kyc() {
        List<Row> items = db.all("SELECT id, name, email, dob, license_issued, kyc_submitted_at FROM users WHERE kyc_status = 'pending' ORDER BY kyc_submitted_at");
        items.forEach(u -> { u.put("age", Trust.years(u.str("dob"))); u.put("docs", db.all("SELECT id, kind FROM kyc_docs WHERE user_id = ? AND car_id IS NULL AND purged_at IS NULL", u.get("id"))); });
        return J.obj("items", items);
    }
    /** Every view of an identity document is logged. */
    @GetMapping("/kyc/doc/{id}")
    ResponseEntity<byte[]> document(Caller c, @PathVariable String id) {
        Row d = need("Document", "SELECT * FROM kyc_docs WHERE id = ? AND purged_at IS NULL", id);
        audit.log(c, "kyc.document_viewed", id, J.obj("owner", d.get("user_id"), "kind", d.get("kind")));
        return ResponseEntity.ok().header("Cache-Control", "no-store").contentType(MediaType.parseMediaType(d.str("mime"))).body(files.readPrivate(d.str("file_path")));
    }
    @PostMapping("/kyc/{userId}/decision")
    Map<String, Object> decideKyc(Caller c, @PathVariable String userId, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); boolean ok = b.bool("approve"); String note = b.optStr("note", 300);
        if (db.run("UPDATE users SET kyc_status = ?, kyc_note = ?, kyc_verified_at = ? WHERE id = ? AND kyc_status = 'pending'", ok ? "verified" : "rejected", note, ok ? Time.now() : null, userId) == 0) throw new ApiException(404, "No pending verification");
        // Keep only the hashes of what was checked; the images are deleted.
        for (Row d : db.all("SELECT file_path FROM kyc_docs WHERE user_id = ? AND car_id IS NULL AND file_path IS NOT NULL", userId)) files.purge(d.str("file_path"));
        db.run("UPDATE kyc_docs SET file_path = NULL, purged_at = ? WHERE user_id = ? AND car_id IS NULL AND purged_at IS NULL", Time.now(), userId);
        db.notify(userId, ok ? "تم توثيق حسابك ✅ / You are verified" : "التوثيق لم يكتمل / Verification failed", ok ? "You can now book and list cars." : note == null || note.isEmpty() ? "Please upload clearer photos." : note, null);
        audit.log(c, ok ? "kyc.approved" : "kyc.rejected", userId);
        return OK;
    }
    @PostMapping("/demo/verify-all")
    Map<String, Object> verifyAll(Caller c) {
        if (!settings.demo) throw new ApiException(404, "Not found", "NOT_FOUND");
        int n = db.run("UPDATE users SET kyc_status = 'verified', kyc_verified_at = ? WHERE kyc_status = 'pending'", Time.now());
        audit.log(c, "kyc.demo_verify_all", null, J.obj("n", n));
        return J.obj("verified", n);
    }

    // ---------------- Cars and reports ----------------
    @GetMapping("/cars/pending") Map<String, Object> pendingCars() { return J.obj("items", db.all("SELECT c.id, c.make, c.model, c.year, c.city, c.price_day, u.name host FROM cars c JOIN users u ON u.id = c.host_id WHERE c.status = 'pending'")); }
    @PostMapping("/cars/{id}/decision")
    Map<String, Object> decideCar(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        boolean ok = Body.of(json).bool("approve"); Row car = need("Car", "SELECT * FROM cars WHERE id = ? AND status = 'pending'", id);
        db.run("UPDATE cars SET status = ? WHERE id = ?", ok ? "active" : "rejected", id);
        if (ok) alerts.match(id);
        db.notify(car.str("host_id"), ok ? "سيارتك منشورة 🚗 / Your car is live" : "لم تُقبل السيارة / Listing rejected", car.str("make") + " " + car.str("model"), null);
        audit.log(c, ok ? "car.approved" : "car.rejected", id);
        return OK;
    }
    @GetMapping("/reports") Map<String, Object> reports() { return J.obj("items", db.all("SELECT * FROM reports WHERE status = 'open' ORDER BY created_at")); }
    @PostMapping("/reports/{id}/resolve")
    Map<String, Object> resolveReport(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); String action = b.oneOf("action", List.of("dismiss", "hide_content", "suspend_user")), note = b.optStr("note", 300);
        Row r = need("Report", "SELECT * FROM reports WHERE id = ?", id); String target = r.str("target_id");
        if (r.is("target_type", "review") && !action.equals("suspend_user")) {
            db.run("UPDATE reviews SET hidden = ? WHERE id = ?", action.equals("hide_content") ? 1 : 0, target);
            Row v = db.one("SELECT car_id FROM reviews WHERE id = ?", target);
            if (v != null && v.has("car_id")) trust.refreshRating(v.str("car_id"));
        }
        if (action.equals("hide_content") && r.is("target_type", "car")) db.run("UPDATE cars SET status = 'paused' WHERE id = ?", target);
        if (action.equals("suspend_user") && r.is("target_type", "user")) { db.run("UPDATE users SET locked_until = '9999-12-31' WHERE id = ?", target); sessions.endAll(target); }
        db.run("UPDATE reports SET status = ?, resolution = ? WHERE target_type = ? AND target_id = ? AND status = 'open'", action.equals("dismiss") ? "dismissed" : "actioned", note == null ? action : note, r.get("target_type"), target);
        audit.log(c, "report.resolved", id, J.obj("action", action, "note", note));
        return OK;
    }

    // ---------------- Money ----------------
    @GetMapping("/claims") Map<String, Object> claims() { return J.obj("items", db.all("SELECT * FROM claims WHERE status = 'open'")); }
    @PostMapping("/claims/{id}/resolve")
    Map<String, Object> resolveClaim(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        double award = Pricing.round(Body.of(json).num("awardFromDeposit", 0, 10_000)); Row claim = need("Claim", "SELECT * FROM claims WHERE id = ? AND status = 'open'", id);
        return trips.locked(c, claim.str("booking_id"), b -> {
            if (db.run("UPDATE claims SET status = 'resolved', resolution = ? WHERE id = ? AND status = 'open'", "awarded " + J.text(award), id) == 0) throw ApiException.notFound("Claim");
            payments.releaseDeposit(b, award);
            payments.schedulePayout(b, "claim", Math.min(award, b.num("deposit")));
            audit.log(c, "claim.resolved", id, J.obj("awardFromDeposit", award));
            return OK;
        });
    }
    @GetMapping("/charges")
    Map<String, Object> charges() {
        return J.obj("items", db.all("SELECT t.*, g.name guest, h.name host FROM trip_charges t JOIN bookings b ON b.id = t.booking_id JOIN users g ON g.id = b.guest_id JOIN users h ON h.id = b.host_id WHERE t.status = 'disputed'").stream()
            .map(t -> { Map<String, Object> m = Trips.charge(t); m.putAll(J.obj("bookingId", t.get("booking_id"), "guest", t.get("guest"), "host", t.get("host"))); return m; }).toList());
    }
    /** A reviewer decides the fair amount of a disputed charge; 0 dismisses it. */
    @PostMapping("/charges/{id}/resolve")
    Map<String, Object> resolveCharge(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        double amount = Pricing.round(Body.of(json).num("amount", 0, 1000)); String booking = need("Charge", "SELECT booking_id FROM trip_charges WHERE id = ?", id).str("booking_id");
        return trips.locked(c, booking, b -> {
            Row x = need("Charge", "SELECT * FROM trip_charges WHERE id = ? AND status = 'disputed'", id);
            if (amount > x.num("amount")) throw new ApiException(400, "Cannot award more than was requested");
            if (amount > 0) { payments.chargeExtra(b, "charge_" + x.str("kind"), amount, id + ":charge"); payments.schedulePayout(b, "charge:" + id, amount); }
            db.run("UPDATE trip_charges SET status = ?, amount = ?, decided_at = ? WHERE id = ?", amount > 0 ? "paid" : "cancelled", amount > 0 ? amount : x.num("amount"), Time.now(), id);
            for (String k : List.of("guest_id", "host_id")) db.notify(b.str(k), "قرار بخصوص الرسوم / Charge decision", amount > 0 ? J.text(amount) + " JOD approved." : "The charge was dismissed.", Trips.link(b));
            audit.log(c, "charge.resolved", id, J.obj("amount", amount));
            return OK;
        });
    }
    @PostMapping("/promos") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> promo(Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); String code = b.str("code", 3, 20).toUpperCase(); double percent = b.num("percent", 1, 50), max = b.num("maxDiscount", 1, 100); int first = b.bool("firstTripOnly", false) ? 1 : 0; String until = b.optInstant("expiresAt");
        if (!code.matches("[A-Z0-9]+")) throw ApiException.invalid("code", "Letters and digits only");
        db.tx(() -> {
            db.run("DELETE FROM promos WHERE code = ?", code);
            db.insert("promos", "code", code, "percent", percent, "max_discount", max, "first_trip_only", first, "expires_at", until);
            return null;
        });
        audit.log(c, "promo.saved", code, J.obj("percent", percent, "maxDiscount", max));
        return OK;
    }
    @PostMapping("/bookings/{id}/refund")
    Map<String, Object> refund(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        double amount = Body.of(json).money("amount", 100_000);
        return trips.locked(c, id, b -> {
            // Never give back more than was paid, counting refunds already made.
            double paid = db.one("SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount WHEN kind IN ('charge','change_charge') OR kind LIKE 'charge\\_%' THEN amount ELSE 0 END), 0) s FROM payments WHERE booking_id = ? AND status = 'succeeded'", id).num("s");
            if (amount > Pricing.round(paid)) throw new ApiException(400, "Only " + J.text(Pricing.round(paid)) + " JOD can still be refunded");
            payments.refund(b, amount, id + ":admin_refund:" + Db.id());
            audit.log(c, "booking.refund_admin", id, J.obj("amount", amount));
            return OK;
        });
    }
    @GetMapping("/audit") Map<String, Object> log() { return J.obj("chain", audit.verify(), "items", db.all("SELECT seq, user_id, action, target, created_at FROM audit_log ORDER BY seq DESC LIMIT 200")); }
}
