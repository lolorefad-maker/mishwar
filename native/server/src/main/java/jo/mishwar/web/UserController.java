package jo.mishwar.web;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Open;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import jo.mishwar.security.Audit;
import jo.mishwar.security.Crypto;
import jo.mishwar.security.Sessions;
import jo.mishwar.service.Cars;
import jo.mishwar.service.Files;
import jo.mishwar.service.Trust;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;
import tools.jackson.databind.JsonNode;

/** Profile, verification, privacy, favourites, rewards and payouts. */
@RestController
@RequestMapping("/v1/users")
public record UserController(Db db, Settings settings, Crypto crypto, Sessions sessions, Audit audit, Files files, Trust trust, Cars cars) {
    private Row user(String id) { return db.one("SELECT * FROM users WHERE id = ?", id); }

    @GetMapping("/me")
    Map<String, Object> me(Caller c) {
        return J.obj("user", Sessions.self(c.user()), "badges", trust.badges(c.user()), "asHost", trust.rating(c.id(), "guest_to_host"), "asGuest", trust.rating(c.id(), "host_to_guest"),
            "unread", db.count("notifications WHERE user_id = ? AND read_at IS NULL", c.id()));
    }

    @PatchMapping("/me")
    Map<String, Object> edit(Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); Map<String, Object> set = new LinkedHashMap<>();
        if (b.has("name")) set.put("name", b.str("name", 2, 80));
        if (b.has("bio")) set.put("bio", b.str("bio", 0, 400));
        if (b.has("phone")) set.put("phone", b.phone("phone"));
        if (b.has("lang")) set.put("lang", b.oneOf("lang", List.of("ar", "en")));
        set.forEach((k, v) -> db.run("UPDATE users SET " + k + " = ? WHERE id = ?", v, c.id())); // k is one of the four names above
        return J.obj("user", Sessions.self(user(c.id())));
    }

    private void purgeDocs(String userId) {
        for (Row d : db.all("SELECT file_path FROM kyc_docs WHERE user_id = ? AND car_id IS NULL AND file_path IS NOT NULL", userId)) files.purge(d.str("file_path"));
        db.run("UPDATE kyc_docs SET purged_at = ?, file_path = NULL WHERE user_id = ? AND car_id IS NULL AND purged_at IS NULL", Time.now(), userId);
    }

    /** ID and licence photos: encrypted one by one, and deleted once a decision is made. */
    @PostMapping("/me/kyc")
    Map<String, Object> kyc(Caller c, MultipartHttpServletRequest req, @RequestParam Map<String, String> form) {
        Body b = Body.form(form); String dob = b.date("dob"), issued = b.date("licenseIssued");
        b.mustBeTrue("consent");
        if (c.user().is("kyc_status", "verified")) throw new ApiException(409, "Already verified", "ALREADY_VERIFIED");
        Map<String, String> kinds = Map.of("idFront", "id_front", "idBack", "id_back", "license", "license", "selfie", "selfie");
        for (String k : kinds.keySet()) if (req.getFile(k) == null) throw new ApiException(400, "Missing " + k, "MISSING_DOC");
        if (Trust.years(dob) < Settings.MIN_AGE) throw new ApiException(400, "You must be at least " + Settings.MIN_AGE + " years old to drive on Mishwar", "UNDERAGE");
        if (Trust.years(issued) < Settings.MIN_LICENSE_YEARS) throw new ApiException(400, "Your licence must be at least 1 year old", "LICENSE_TOO_NEW");
        Map<String, Files.Stored> stored = new LinkedHashMap<>();
        kinds.forEach((field, kind) -> stored.put(kind, files.savePrivate(req.getFile(field))));
        db.tx(() -> {
            purgeDocs(c.id());
            stored.forEach((kind, s) -> db.insert("kyc_docs", "id", Db.id(), "user_id", c.id(), "kind", kind, "file_path", s.name(), "sha256", s.sha256(), "mime", s.mime(), "created_at", Time.now()));
            db.run("UPDATE users SET dob = ?, license_issued = ?, kyc_status = 'pending', kyc_note = NULL, kyc_submitted_at = ? WHERE id = ?", dob, issued, Time.now(), c.id());
            return null;
        });
        audit.log(c, "kyc.submitted");
        if (!settings.autoKyc) return J.obj("kycStatus", "pending");
        // Demo mode only: approve at once, so the whole flow can be tried without a verification provider.
        purgeDocs(c.id());
        db.run("UPDATE users SET kyc_status = 'verified', kyc_verified_at = ? WHERE id = ?", Time.now(), c.id());
        audit.log(c, "kyc.demo_auto_approved");
        return J.obj("kycStatus", "verified", "demo", true);
    }

    @PostMapping("/me/ai-consent")
    Map<String, Object> consent(Caller c, @RequestBody(required = false) JsonNode json) {
        boolean ok = Body.of(json).bool("accept");
        db.run("UPDATE users SET ai_consent_at = ? WHERE id = ?", ok ? Time.now() : null, c.id());
        audit.log(c, ok ? "ai.consent_given" : "ai.consent_withdrawn");
        return J.obj("aiConsent", ok);
    }

    @GetMapping("/me/notifications")
    Map<String, Object> notifications(Caller c) {
        List<Row> items = db.all("SELECT id, title, body, data, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", c.id());
        items.forEach(n -> n.put("data", J.any(n.str("data"))));
        db.run("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", Time.now(), c.id());
        return J.obj("items", items);
    }

    // ---------------- Favourites ----------------
    @GetMapping("/me/favorites") Map<String, Object> favorites(Caller c) { return J.obj("ids", db.all("SELECT car_id FROM favorites WHERE user_id = ?", c.id()).stream().map(r -> r.get("car_id")).toList()); }
    @GetMapping("/me/favorites/cars")
    Map<String, Object> favoriteCars(Caller c) {
        return J.obj("items", db.all("SELECT c.* FROM favorites f JOIN cars c ON c.id = f.car_id WHERE f.user_id = ? AND c.status = 'active'", c.id()).stream().map(x -> cars.card(c, x)).toList());
    }
    @PutMapping("/me/favorites/{carId}")
    Map<String, Object> favorite(Caller c, @PathVariable String carId) {
        if (!db.exists("SELECT 1 x FROM cars WHERE id = ?", carId)) throw ApiException.notFound("Car");
        db.run("INSERT IGNORE INTO favorites (user_id, car_id) VALUES (?,?)", c.id(), carId);
        return J.obj("ok", true);
    }
    @DeleteMapping("/me/favorites/{carId}") Map<String, Object> unfavorite(Caller c, @PathVariable String carId) { db.run("DELETE FROM favorites WHERE user_id = ? AND car_id = ?", c.id(), carId); return J.obj("ok", true); }

    // ---------------- Rewards ----------------
    @GetMapping("/me/referral")
    Map<String, Object> referral(Caller c) {
        if (!c.user().has("referral_code")) db.run("UPDATE users SET referral_code = ? WHERE id = ? AND referral_code IS NULL", Crypto.hex(Crypto.random(4)).toUpperCase(), c.id());
        Row s = db.one("SELECT COUNT(*) joined, COALESCE(SUM(referral_paid), 0) rewarded FROM users WHERE referred_by = ?", c.id());
        return J.obj("code", user(c.id()).get("referral_code"), "reward", Settings.REFERRAL_CREDIT, "joined", s.integer("joined"), "rewarded", s.integer("rewarded"), "credit", c.user().get("credit"));
    }
    @PostMapping("/me/points/redeem")
    Map<String, Object> redeem(Caller c, @RequestBody(required = false) JsonNode json) {
        int points = Body.of(json).integer("points", 100, 1_000_000);
        if (points % Settings.POINTS_PER_JOD != 0) throw ApiException.invalid("points", "Must be a multiple of " + Settings.POINTS_PER_JOD);
        int jod = points / Settings.POINTS_PER_JOD;
        if (db.run("UPDATE users SET points = points - ?, credit = credit + ? WHERE id = ? AND points >= ?", points, jod, c.id(), points) == 0) throw new ApiException(400, "Not enough points", "NOT_ENOUGH_POINTS");
        audit.log(c, "points.redeemed", null, J.obj("points", points, "jod", jod));
        return J.obj("user", Sessions.self(user(c.id())));
    }

    // ---------------- Owner payouts ----------------
    private double payoutTotal(Caller c, String status) { return db.one("SELECT COALESCE(SUM(amount), 0) s FROM payouts WHERE host_id = ? AND status = ?", c.id(), status).num("s"); }
    @GetMapping("/me/payouts")
    Map<String, Object> payouts(Caller c) {
        List<Map<String, Object>> items = new ArrayList<>();
        for (Row p : db.all("SELECT * FROM payouts WHERE host_id = ? ORDER BY due_at DESC LIMIT 100", c.id()))
            items.add(J.obj("id", p.get("id"), "bookingId", p.get("booking_id"), "kind", p.str("kind").split(":")[0], "amount", p.get("amount"), "status", p.get("status"), "dueAt", p.get("due_at"), "paidAt", p.get("paid_at")));
        return J.obj("method", c.user().get("payout_hint"), "scheduled", payoutTotal(c, "scheduled"), "paid", payoutTotal(c, "paid"), "items", items);
    }
    static boolean validIban(String v) {
        if (!v.matches("JO[0-9]{2}[A-Z]{4}[0-9]{4}[A-Z0-9]{18}")) return false;
        int m = 0;
        for (char ch : (v.substring(4) + v.substring(0, 4)).toCharArray()) { int d = Character.getNumericValue(ch); m = (m * (d > 9 ? 100 : 10) + d) % 97; }
        return m == 1;
    }
    /** A Jordanian IBAN or a CliQ alias. Encrypted; only the last characters are ever shown. */
    @PutMapping("/me/payout-method")
    Map<String, Object> payoutMethod(Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); boolean iban = b.oneOf("type", List.of("iban", "cliq")).equals("iban");
        String v = b.str("value", 1, 60).replaceAll("\\s", "").toUpperCase();
        if (iban && !validIban(v)) throw ApiException.invalid("value", "This IBAN is not valid");
        if (!iban && !v.matches("[A-Z][A-Z0-9]{2,9}")) throw ApiException.invalid("value", "A CliQ alias is 3-10 letters or digits");
        String hint = (iban ? "IBAN" : "CliQ") + " ••" + v.substring(v.length() - (iban ? 4 : 2));
        db.run("UPDATE users SET payout_enc = ?, payout_hint = ? WHERE id = ?", crypto.encrypt(J.write(J.obj("type", iban ? "iban" : "cliq", "value", v))), hint, c.id());
        audit.log(c, "payout.method_changed", null, J.obj("hint", hint));
        // Tell the owner every time: a changed payout account is the first sign of a stolen account.
        db.notify(c.id(), "تغيّرت طريقة استلام أرباحك / Payout method changed", hint + ". If this wasn't you, sign out of all devices and change your password.", null);
        return J.obj("method", hint);
    }

    // ---------------- Privacy ----------------
    @GetMapping("/me/export")
    Map<String, Object> export(Caller c) {
        audit.log(c, "privacy.export");
        return J.obj("profile", Sessions.self(c.user()), "cars", db.all("SELECT id, make, model, year, city, price_day, status FROM cars WHERE host_id = ?", c.id()),
            "bookings", db.all("SELECT id, car_id, start_at, end_at, total, status FROM bookings WHERE guest_id = ? OR host_id = ?", c.id(), c.id()),
            "reviewsWritten", db.all("SELECT booking_id, rating, comment, created_at FROM reviews WHERE author_id = ?", c.id()),
            "messages", db.all("SELECT booking_id, body, created_at FROM messages WHERE sender_id = ?", c.id()));
    }

    /** In-app account deletion. Personal data is erased; money records stay, without a name, as the law requires. */
    @DeleteMapping("/me")
    Map<String, Object> delete(Caller c, @RequestBody(required = false) JsonNode json) {
        if (!"DELETE".equals(Body.of(json).str("confirm", 1, 20))) throw ApiException.invalid("confirm", "Type DELETE to confirm");
        String u = c.id();
        if (c.user().has("payout_enc") && db.exists("SELECT 1 x FROM payouts WHERE host_id = ? AND status = 'scheduled'", u)) throw new ApiException(409, "You have earnings on the way. Try again once they are paid.", "PAYOUT_PENDING");
        if (db.exists("SELECT 1 x FROM bookings WHERE (guest_id = ? OR host_id = ?) AND status IN ('confirmed','active')", u, u)) throw new ApiException(409, "Finish or cancel your active trips before deleting your account", "ACTIVE_TRIPS");
        db.tx(() -> {
            for (Row b : db.all("SELECT * FROM bookings WHERE (guest_id = ? OR host_id = ?) AND status IN ('pending','approved') FOR UPDATE", u, u)) {
                db.run("UPDATE bookings SET status = 'cancelled', cancelled_by = 'system', cancelled_at = ? WHERE id = ?", Time.now(), b.get("id"));
                if (b.num("credit_used") > 0) db.run("UPDATE users SET credit = credit + ? WHERE id = ?", b.get("credit_used"), b.get("guest_id"));
            }
            for (Row d : db.all("SELECT file_path FROM kyc_docs WHERE user_id = ? AND file_path IS NOT NULL", u)) files.purge(d.str("file_path"));
            db.run("UPDATE kyc_docs SET file_path = NULL, purged_at = ? WHERE user_id = ? AND purged_at IS NULL", Time.now(), u);
            db.run("UPDATE cars SET status = 'deleted', deleted_at = ?, plate_enc = NULL WHERE host_id = ?", Time.now(), u);
            for (String t : List.of("favorites", "notifications", "booking_drivers", "price_alerts", "agent_memory")) db.run("DELETE FROM " + t + " WHERE user_id = ?", u);
            sessions.endAll(u);
            db.run("UPDATE users SET email = NULL, phone = NULL, name = 'Deleted user', password_hash = NULL, apple_sub = NULL, dob = NULL, license_issued = NULL, bio = NULL, payout_enc = NULL, payout_hint = NULL, "
                + "referral_code = NULL, credit = 0, totp_secret_enc = NULL, totp_enabled = 0, deleted_at = ? WHERE id = ?", Time.now(), u);
            return null;
        });
        audit.log(c, "account.deleted");
        return J.obj("ok", true);
    }

    @GetMapping("/{id}")
    Map<String, Object> profile(@Open Caller c, @PathVariable String id) {
        trust.publishDueReviews();
        Row u = db.one("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL", id);
        if (u == null) throw ApiException.notFound("User");
        return J.obj("user", Sessions.publicUser(u), "badges", trust.badges(u), "asHost", trust.rating(id, "guest_to_host"), "asGuest", trust.rating(id, "host_to_guest"),
            "trips", db.count("bookings WHERE (guest_id = ? OR host_id = ?) AND status = 'completed'", id, id),
            "reviews", db.all("SELECT r.id, r.rating, r.comment, r.direction, r.created_at, r.reply, a.name author FROM reviews r JOIN users a ON a.id = r.author_id "
                + "WHERE r.target_user_id = ? AND r.published_at IS NOT NULL AND r.hidden = 0 ORDER BY r.created_at DESC LIMIT 30", id));
    }
}
