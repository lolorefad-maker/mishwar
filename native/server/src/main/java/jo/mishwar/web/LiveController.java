package jo.mishwar.web;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Time;
import jo.mishwar.security.Audit;
import jo.mishwar.security.Crypto;
import jo.mishwar.service.DamageCheck;
import jo.mishwar.service.Trips;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;
import tools.jackson.databind.JsonNode;

/** Live trip sharing (a link for family, until the trip ends) and the damage check after it. */
@RestController
public record LiveController(Db db, Audit audit, Trips trips, DamageCheck checker) {
    private static final int MAX_LOCATIONS = 60;
    private static String hash(String token) { return Crypto.sha256("share|" + token); }

    @PostMapping("/v1/bookings/{id}/share")
    Map<String, Object> share(Caller c, @PathVariable String id) {
        return trips.locked(c, id, b -> {
            Trips.only(c, b, "guest", "Only the renter can share the trip");
            if (!List.of("confirmed", "active").contains(b.str("status"))) throw new ApiException(409, "You can share a trip once it is confirmed");
            db.run("UPDATE trip_shares SET revoked_at = ? WHERE booking_id = ? AND revoked_at IS NULL", Time.now(), id);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(Crypto.random(24)), until = Time.iso(Instant.parse(b.str("end_at")).plus(Duration.ofHours(2)));
            db.insert("trip_shares", "token_hash", hash(token), "booking_id", id, "created_by", c.id(), "expires_at", until, "created_at", Time.now());
            audit.log(c, "trip.shared", id);
            return J.obj("token", token, "url", c.base() + "/t/" + token, "until", until, "booking", trips.view(c, b));
        });
    }
    @DeleteMapping("/v1/bookings/{id}/share")
    Map<String, Object> stop(Caller c, @PathVariable String id) {
        return trips.locked(c, id, b -> {
            Trips.only(c, b, "guest", "Only the renter can stop sharing");
            trips.endLive(id);
            audit.log(c, "trip.share_stopped", id);
            return J.obj("ok", true, "booking", trips.view(c, b));
        });
    }
    /** The renter's phone sends its place only while a share is on: no share, nothing is kept. */
    @PostMapping("/v1/bookings/{id}/location")
    Map<String, Object> location(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Body in = Body.of(json);
        return trips.locked(c, id, b -> { // locked, so a place cannot arrive just after the trip ended and stay
            Trips.only(c, b, "guest", "Only the renter sends the trip location");
            double lat = in.num("lat", -90, 90), lng = in.num("lng", -180, 180); Double speed = in.optNum("speed", 0, 120);
            if (!b.is("status", "active") || trips.share(id) == null) return J.obj("kept", false);
            db.insert("trip_locations", "id", Db.id(), "booking_id", id, "lat", lat, "lng", lng, "speed", speed, "seen_at", Time.now());
            Row oldest = db.one("SELECT seen_at FROM trip_locations WHERE booking_id = ? ORDER BY seen_at DESC LIMIT 1 OFFSET " + (MAX_LOCATIONS - 1), id);
            if (oldest != null) db.run("DELETE FROM trip_locations WHERE booking_id = ? AND seen_at < ?", id, oldest.get("seen_at"));
            return J.obj("kept", true);
        });
    }

    @PostMapping("/v1/bookings/{id}/damage-check")
    Map<String, Object> damage(Caller c, @PathVariable String id) {
        Row b = trips.load(c, id); String role = Trips.role(c, b), sql = "SELECT * FROM inspections WHERE booking_id = ? AND phase = ? ORDER BY created_at ";
        if (role.equals("admin")) throw new ApiException(403, "Only the renter or the owner can ask");
        if (!b.is("status", "completed")) throw new ApiException(409, "The check runs after the car is returned");
        Row pickup = db.one(sql + "LIMIT 1", id, "checkin"), back = db.one(sql + "DESC LIMIT 1", id, "checkout");
        if (pickup == null || back == null) throw new ApiException(409, "Pick-up and return photos are both needed");
        if (db.count("damage_checks WHERE booking_id = ? AND created_at > ?", id, Time.ago(Duration.ofDays(1))) >= 3) throw new ApiException(429, "This trip was checked enough times today", "CHECK_LIMIT");
        DamageCheck.Result r = checker.run(pickup, back, c.user().has("ai_consent_at"));
        db.insert("damage_checks", "id", Db.id(), "booking_id", id, "requested_by", c.id(), "check_mode", r.mode(), "verdict", r.verdict(), "details", J.write(r.details()), "created_at", Time.now());
        if (r.verdict().equals("damage")) db.notify(trips.otherSide(c, b), "فحص الأضرار / Damage check", "The AI check noted possible new marks. Look at the trip.", Trips.link(b));
        audit.log(c, "trip.damage_check", id, J.obj("mode", r.mode(), "verdict", r.verdict()));
        return J.obj("booking", trips.view(c, id));
    }

    // ---------------- The public link: no account, first name only, no plates, no phone numbers ----------------
    private Row open(String token) {
        Row s = token.matches("[\\w-]{20,64}") ? db.one("SELECT * FROM trip_shares WHERE token_hash = ?", hash(token)) : null;
        return s == null || s.has("revoked_at") || s.str("expires_at").compareTo(Time.now()) < 0 ? null : s;
    }
    private List<Row> path(Row b) {
        if (!b.is("status", "active")) return List.of();
        List<Row> p = new ArrayList<>(db.all("SELECT lat, lng, speed, seen_at FROM trip_locations WHERE booking_id = ? ORDER BY seen_at DESC LIMIT 20", b.get("id")));
        Collections.reverse(p); p.forEach(x -> x.put("at", x.remove("seen_at")));
        return p;
    }
    private String renter(Row b) { return db.one("SELECT name FROM users WHERE id = ?", b.get("guest_id")).str("name").split(" ")[0]; }

    @GetMapping("/v1/share/{token}")
    Map<String, Object> data(@PathVariable String token, HttpServletResponse res) {
        Row s = open(token);
        if (s == null) throw new ApiException(404, "This link has ended", "SHARE_ENDED");
        Row b = db.one("SELECT * FROM bookings WHERE id = ?", s.get("booking_id")); List<Row> path = path(b);
        res.setHeader("Cache-Control", "no-store");
        return J.obj("renter", renter(b), "car", db.one("SELECT make, model, year, color, type FROM cars WHERE id = ?", b.get("car_id")), "status", b.get("status"), "startAt", b.get("start_at"), "endAt", b.get("end_at"),
            "last", path.isEmpty() ? null : path.get(path.size() - 1), "path", path, "until", s.get("expires_at"));
    }

    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT).withLocale(Locale.forLanguageTag("ar-JO")).withZone(Time.JORDAN);
    private static String esc(Object v) { return v == null ? "" : HtmlUtils.htmlEscape(v.toString(), "UTF-8"); }
    private static String f(String pattern, Object... v) { return String.format(Locale.ROOT, pattern, v); }

    /** A small drawing of the recent path, scaled to fit. */
    private static String drawing(List<Row> p) {
        if (p.size() < 2) return "";
        var x = p.stream().mapToDouble(r -> r.num("lng")).summaryStatistics(); var y = p.stream().mapToDouble(r -> r.num("lat")).summaryStatistics();
        double k = Math.min(260 / Math.max(x.getMax() - x.getMin(), 1e-4), 120 / Math.max(y.getMax() - y.getMin(), 1e-4)); StringBuilder d = new StringBuilder();
        for (Row r : p) d.append(d.isEmpty() ? 'M' : 'L').append(f("%.1f %.1f ", 20 + (r.num("lng") - x.getMin()) * k, 140 - (r.num("lat") - y.getMin()) * k));
        return "<svg viewBox=\"0 0 300 160\" role=\"img\" aria-label=\"مسار الرحلة\"><path d=\"" + d + "\" fill=\"none\" stroke=\"#35D19A\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";
    }

    /** The page family opens from the shared link: no app, no scripts. It refreshes itself every minute. */
    @GetMapping("/t/{token}")
    void page(@PathVariable String token, HttpServletResponse res) throws IOException {
        Row s = open(token); boolean active = false; String hero = "مشوار", ar = "انتهت المشاركة", en = "This link has ended", body;
        if (s == null) body = "<div class=\"card muted\">صاحب الرحلة وقّف المشاركة أو الرحلة خلصت. ما بنحتفظ بالمواقع بعد نهاية الرحلة.</div><div class=\"card en muted\">This link has ended</div>";
        else {
            Row b = db.one("SELECT * FROM bookings WHERE id = ?", s.get("booking_id")), car = db.one("SELECT make, model, year, color FROM cars WHERE id = ?", b.get("car_id")); List<Row> p = path(b); String who = esc(renter(b));
            active = b.is("status", "active"); hero = "رحلة " + who;
            ar = active ? "الرحلة شغالة الآن" : "الرحلة لسا ما بلشت"; en = active ? "Trip in progress" : "Trip has not started yet";
            String place;
            if (p.isEmpty()) place = "<div class=\"card muted\">" + (active ? "لسا ما وصل موقع. الصفحة بتتحدث لحالها كل دقيقة." : "الموقع بيظهر لما تبلش الرحلة.") + "</div>";
            else {
                Row last = p.get(p.size() - 1); long mins = Math.max(0, Math.round((System.currentTimeMillis() - Time.ms(last.str("at"))) / 6e4));
                place = "<div class=\"card\"><div class=\"muted\">آخر مكان · قبل " + mins + " دقيقة</div>" + drawing(p) + "<a class=\"btn\" style=\"margin-top:12px\" rel=\"noopener noreferrer\" href=\"https://www.google.com/maps/search/?api=1&amp;query="
                    + f("%.5f,%.5f", last.num("lat"), last.num("lng")) + "\">افتح على الخريطة</a></div>";
            }
            body = "<div class=\"card\"><div class=\"muted\">السيارة</div><div style=\"font-size:20px;font-weight:800\">" + esc(car.str("make")) + " " + esc(car.str("model")) + " " + car.integer("year") + (car.has("color") ? " · " + esc(car.str("color")) : "")
                + "</div><div class=\"muted\" style=\"margin-top:8px\">من " + esc(WHEN.format(Instant.parse(b.str("start_at")))) + "<br>لـ " + esc(WHEN.format(Instant.parse(b.str("end_at")))) + "</div></div>" + place
                + "<div class=\"card en muted\">" + who + " shared this trip with you. " + en + ". The page refreshes every minute and stops after the trip.</div>";
        }
        res.setStatus(s == null ? 404 : 200);
        res.setHeader("Cache-Control", "no-store"); res.setHeader("X-Robots-Tag", "noindex");
        res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        res.setContentType("text/html;charset=UTF-8");
        res.getWriter().write(PAGE.replace("{refresh}", s == null ? "" : "<meta http-equiv=\"refresh\" content=\"60\">").replace("{pill}", active ? "#35D19A;color:#04150E" : "rgba(255,255,255,.14);color:#fff")
            .replace("{status}", ar).replace("{hero}", hero).replace("{body}", body)); // names from people go in last, so they cannot stand for a placeholder
    }
    private static final String PAGE = """
        <!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        {refresh}<meta name="robots" content="noindex"><title>مشوار · Mishwar</title>
        <style>
        *{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#07090D;color:#F4F2EC;min-height:100vh}
        .hero{padding:28px 22px 34px;background:linear-gradient(180deg,#060A12 0%,#0E1A2E 45%,#3A3152 75%,#A65A4E 100%)}
        .brand{font-weight:800;opacity:.85}.big{font-size:30px;font-weight:800;margin:18px 0 6px}
        .pill{display:inline-block;padding:6px 14px;border-radius:999px;background:{pill};font-weight:700;font-size:14px}
        main{padding:20px;display:grid;gap:14px;max-width:560px;margin:0 auto}.card{background:#10141B;border:1px solid #202733;border-radius:22px;padding:18px}
        .muted{color:#9BA3B0;font-size:14px}.btn{display:block;text-align:center;padding:16px;border-radius:999px;background:#35D19A;color:#04150E;font-weight:800;text-decoration:none}
        svg{width:100%;height:auto;background:#0B0F15;border-radius:16px}.en{direction:ltr;text-align:left}
        </style></head><body>
        <div class="hero"><div class="brand">مشوار · MISHWAR</div><div class="big">{hero}</div><span class="pill">{status}</span></div>
        <main>{body}<div class="muted" style="text-align:center">بدون رقم تلفون ولا لوحة سيارة · No phone numbers, no plates</div></main></body></html>
        """;
}
