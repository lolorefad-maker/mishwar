package jo.mishwar;

import java.io.IOException;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import jo.mishwar.security.Crypto;
import jo.mishwar.service.Files;
import jo.mishwar.service.Payments;
import jo.mishwar.service.Pricing;
import jo.mishwar.service.Trust;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/** Demo data. Runs only with SEED_DEMO=true, only on an empty database, never in production. */
@Component
@ConditionalOnProperty(name = "SEED_DEMO", havingValue = "true")
public class Seed implements ApplicationRunner {
    private final Db db; private final Crypto crypto; private final Pricing pricing; private final Payments payments; private final Trust trust; private final Settings settings; private final Files files;
    private String password;

    public Seed(Db db, Crypto crypto, Pricing pricing, Payments payments, Trust trust, Settings settings, Files files) { this.db = db; this.crypto = crypto; this.pricing = pricing; this.payments = payments; this.trust = trust; this.settings = settings; this.files = files; }

    private String user(String name, String email, String role, String kyc, String bio, String phone) {
        String id = Db.id();
        db.insert("users", "id", id, "email", email, "name", name, "password_hash", password, "role", role, "dob", "1992-04-10", "license_issued", "2012-06-01", "kyc_status", kyc, "kyc_verified_at", Time.now(), "bio", bio, "phone", phone, "created_at", Time.ago(Duration.ofDays(200)));
        return id;
    }

    @Override public void run(ApplicationArguments args) throws Exception {
        if (settings.production || db.count("users") > 0) { LoggerFactory.getLogger(Seed.class).info("Demo data skipped: production, or the database is not empty"); return; }
        password = Crypto.hashPassword("Mishwar@2026"); // the public demo password from the README
        JsonNode data; try (var in = new ClassPathResource("seed.json").getInputStream()) { data = J.MAPPER.readTree(in); }
        db.tx(() -> { fill(data); return null; });
        LoggerFactory.getLogger(Seed.class).info("Demo data ready: guest@ omar@ admin@ new@mishwar.jo");
    }

    private void fill(JsonNode data) {
        user("Mishwar Admin", "admin@mishwar.jo", "admin", "verified", null, null);
        List<String> hosts = List.of(user("Omar Haddad", "omar@mishwar.jo", "user", "verified", "بحب السيارات النظيفة والمواعيد الدقيقة. عمّان - عبدون.", "+962790000001"), user("Lina Khoury", "lina@mishwar.jo", "user", "verified", "Host in Aqaba — airport delivery available.", "+962790000002"),
            user("Yazan Al-Masri", "yazan@mishwar.jo", "user", "verified", "سيارات عائلية وجيبات لرحلات وادي رم.", "+962790000003"), user("Rania Tamimi", "rania@mishwar.jo", "user", "verified", "Electric & hybrid cars in Amman and Irbid.", "+962790000004"));
        List<String> guests = List.of(user("Sara Nasser", "guest@mishwar.jo", "user", "verified", "بحب الرحلات بالأردن 🇯🇴", "+962790000009"), user("Khaled Odeh", "khaled@mishwar.jo", "user", "verified", null, null),
            user("Dana Saleh", "dana@mishwar.jo", "user", "verified", null, null), user("Fadi Zoubi", "fadi@mishwar.jo", "user", "verified", null, null));
        user("New User", "new@mishwar.jo", "user", "none", null, null);
        db.run("UPDATE users SET credit = 5, points = 240 WHERE id = ?", guests.get(0));
        db.insert("promos", "code", "MISHWAR10", "percent", 10, "max_discount", 15); db.insert("promos", "code", "AHLAN20", "percent", 20, "max_discount", 20, "first_trip_only", 1);

        int i = 0, k = 0;
        for (JsonNode c : data.get("cars")) {
            String id = Db.id(), type = c.get(4).stringValue(), host = hosts.get(c.get(0).intValue()); double price = c.get(13).doubleValue(); boolean rugged = type.equals("suv") || type.equals("pickup");
            List<Object> extras = new ArrayList<>(List.of(J.obj("key", "child_seat", "price", 5), J.obj("key", "phone_mount", "price", 2), J.obj("key", "unlimited_km", "price", 6)));
            if (rugged) extras.addAll(List.of(J.obj("key", "cooler", "price", 4), J.obj("key", "camping_kit", "price", 8)));
            db.insert("cars", "id", id, "host_id", host, "make", c.get(1).stringValue(), "model", c.get(2).stringValue(), "year", c.get(3).intValue(), "type", type, "transmission", c.get(5).stringValue(), "fuel", c.get(6).stringValue(), "seats", c.get(7).intValue(), "color", c.get(8).stringValue(),
                "plate_enc", crypto.encrypt((10 + i) + "-" + (12345 + i * 7)), "city", c.get(9).stringValue(), "area", c.get(10).stringValue(), "lat", c.get(11).doubleValue(), "lng", c.get(12).doubleValue(), "price_day", price, "deposit", c.get(14).doubleValue(), "delivery_available", i % 3 == 0 ? 1 : 0, "delivery_fee", i % 3 == 0 ? 7 : 0,
                "instant_book", type.equals("luxury") || type.equals("sports") ? 0 : 1, "mileage_limit", type.equals("suv") ? 300 : 250, "cancel_policy", List.of("flexible", "moderate", "strict").get(i % 3), "features", J.write(c.get(15)), "description", c.get(16).stringValue(),
                "rules", "ممنوع التدخين · No smoking. No pets without asking.", "status", "active", "created_at", Time.ago(Duration.ofDays(200)), "weekend_price", i % 2 == 1 ? Math.round(price * 1.15) : null, "buffer_hours", i % 4 == 0 ? 2 : 0, "extras", J.write(extras));
            photo(id, c.get(1).stringValue() + "-" + c.get(2).stringValue());
            // Past trips with two-way reviews, so ratings and badges are real.
            for (int t = 0; t < 2 + i % 3; t++) {
                String guest = guests.get((i + t) % guests.size()), booking = Db.id(); int ago = 20 + i * 6 + t * 9, stars = (i + t) % 5 == 4 ? 4 : 5;
                String start = Time.ago(Duration.ofDays(ago)), end = Time.ago(Duration.ofDays(ago - 2 - t % 3)); JsonNode said = data.get("comments").get(k++ % data.get("comments").size());
                Row plain = new Row(); plain.put("price_day", price); plain.put("deposit", c.get(14).doubleValue());
                Pricing.Quote q = pricing.quote(plain, Pricing.Options.basic(start, end, "standard"));
                db.insert("bookings", "id", booking, "car_id", id, "guest_id", guest, "host_id", host, "start_at", start, "end_at", end, "days", q.days(), "price_day", price, "subtotal", q.subtotal(), "discount", q.discount(), "service_fee", q.serviceFee(), "insurance_plan", "standard", "insurance_fee", q.insuranceFee(),
                    "delivery_fee", 0, "total", q.total(), "deposit", q.deposit(), "status", "completed", "cancel_policy", "moderate", "risk_flags", "[]", "extras", "[]", "created_at", start, "approved_at", start, "paid_at", start, "completed_at", end, "guest_signed_at", start, "host_signed_at", start);
                db.insert("reviews", "id", Db.id(), "booking_id", booking, "author_id", guest, "target_user_id", host, "car_id", id, "direction", "guest_to_host", "rating", stars, "scores", J.write(J.obj("cleanliness", 5, "accuracy", stars, "communication", 5, "punctuality", stars)), "comment", said.get(0).stringValue(), "created_at", end);
                db.insert("reviews", "id", Db.id(), "booking_id", booking, "author_id", host, "target_user_id", guest, "direction", "host_to_guest", "rating", 5, "scores", J.write(J.obj("care", 5, "punctuality", 5, "communication", 5, "rules", 5)), "comment", said.get(1).stringValue(), "created_at", end);
                Row b = db.one("SELECT * FROM bookings WHERE id = ?", booking);
                payments.schedulePayout(b, "trip", Pricing.net(b), -1);
                db.run("UPDATE cars SET trips_count = trips_count + 1 WHERE id = ?", id);
            }
            i++;
        }
        trust.publishDueReviews();
        liveTrip(guests.get(0));
    }

    /** Real photos of the same models (licences in demo-photos/credits.json). A missing one falls back to the drawn car. */
    private void photo(String car, String model) {
        String name = "demo-" + model.toLowerCase(Locale.ROOT).replace(' ', '-') + ".jpg"; var file = new ClassPathResource("demo-photos/" + name.substring(5));
        if (!file.exists()) return;
        try (var in = file.getInputStream()) { java.nio.file.Files.copy(in, files.publicPath(name), StandardCopyOption.REPLACE_EXISTING); } catch (IOException e) { throw new IllegalStateException("Could not copy the demo photo", e); }
        db.insert("car_photos", "id", Db.id(), "car_id", car, "name", name, "sort", 0);
    }

    /** One trip under way for the demo renter, so live sharing can be tried. */
    private void liveTrip(String guest) {
        Row car = db.one("SELECT * FROM cars WHERE type IN ('suv','electric','luxury') AND host_id <> ? ORDER BY price_day LIMIT 1", guest); String id = Db.id(), at = Time.ago(Duration.ofHours(2)), end = Time.in(Duration.ofHours(70));
        Pricing.Quote q = pricing.quote(car, Pricing.Options.basic(at, end, "standard"));
        db.insert("bookings", "id", id, "car_id", car.get("id"), "guest_id", guest, "host_id", car.get("host_id"), "start_at", at, "end_at", end, "days", q.days(), "price_day", car.get("price_day"), "subtotal", q.subtotal(), "discount", q.discount(), "service_fee", q.serviceFee(), "insurance_plan", "standard",
            "insurance_fee", q.insuranceFee(), "delivery_fee", 0, "total", q.total(), "deposit", q.deposit(), "status", "active", "cancel_policy", car.get("cancel_policy"), "risk_flags", "[]", "extras", "[]", "created_at", at, "approved_at", at, "paid_at", at, "started_at", at, "guest_signed_at", at, "host_signed_at", at,
            "contract_hash", Crypto.sha256("demo-contract-" + id));
        db.insert("inspections", "id", Db.id(), "booking_id", id, "phase", "checkin", "by_user", guest, "odometer", 48210, "fuel_level", 90, "notes", "Demo pick-up", "photos", "[]", "chain_hash", Crypto.sha256("demo-checkin-" + id), "created_at", at);
    }
}
