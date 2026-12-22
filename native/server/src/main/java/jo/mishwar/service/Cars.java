package jo.mishwar.service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Time;
import jo.mishwar.security.Sessions;
import org.springframework.stereotype.Component;

/** Search, availability and how a car is shown. */
@Component
public record Cars(Db db, Pricing pricing, Trust trust) {
    public static final List<String> CITIES = List.of("Amman", "Irbid", "Zarqa", "Aqaba", "Salt", "Madaba", "Jerash", "Karak", "Mafraq", "Dead Sea");
    public static final List<String> TYPES = List.of("economy", "sedan", "suv", "luxury", "van", "pickup", "electric", "sports");
    public static final List<String> PLANS = List.copyOf(Pricing.INSURANCE.keySet());
    public static final String ACTIVE = "('pending','approved','confirmed','active')";

    public Row active(String id) {
        Row c = db.one("SELECT * FROM cars WHERE id = ? AND status = 'active'", id);
        if (c == null) throw ApiException.notFound("Car");
        return c;
    }

    public boolean available(Row car, String start, String end, String ignoreBooking) {
        Duration gap = Duration.ofHours(car.integer("buffer_hours")); // cleaning time between trips
        String from = Time.iso(Instant.parse(start).minus(gap)); String to = Time.iso(Instant.parse(end).plus(gap));
        return !db.exists("SELECT 1 x FROM bookings WHERE car_id = ? AND status IN " + ACTIVE + " AND start_at < ? AND end_at > ? AND id <> ?", car.get("id"), to, from, ignoreBooking == null ? "" : ignoreBooking)
            && !db.exists("SELECT 1 x FROM car_blocks WHERE car_id = ? AND start_at < ? AND end_at > ?", car.get("id"), end, start);
    }

    /** The owner's own trip rules. Returns a message when the dates break one, else null. */
    public static String ruleProblem(Row car, String start, String end) {
        int days = Pricing.tripDays(start, end);
        if (days < car.integer("min_days")) return "This car needs at least " + car.integer("min_days") + " day(s)";
        if (days > car.integer("max_days")) return "This car can be booked for up to " + car.integer("max_days") + " days";
        if (Time.ms(start) - System.currentTimeMillis() < car.integer("notice_hours") * 36e5 - 5 * 60e3) return "The owner needs " + car.integer("notice_hours") + " hour(s) notice";
        return null;
    }
    public static void checkRange(String start, String end) {
        if (end.compareTo(start) <= 0) throw new ApiException(400, "End must be after start");
        if (Time.ms(end) - Time.ms(start) > 60 * 864e5) throw new ApiException(400, "Maximum trip length is 60 days");
    }

    /** Strangers see an approximate spot (about 1 km); the exact one unlocks with a confirmed trip. */
    private static Double approx(Object n) { return n == null ? null : Pricing.round(J.num(n)); }

    public Map<String, Object> card(Caller c, Row car) {
        Row host = db.one("SELECT * FROM users WHERE id = ?", car.get("host_id"));
        Map<String, Object> owner = Sessions.publicUser(host); owner.put("badges", trust.badges(host));
        List<String> photos = db.all("SELECT name FROM car_photos WHERE car_id = ? ORDER BY sort", car.get("id")).stream().map(p -> c.base() + "/media/" + p.str("name")).toList();
        return J.obj("id", car.get("id"), "make", car.get("make"), "model", car.get("model"), "year", car.get("year"), "type", car.get("type"), "transmission", car.get("transmission"),
            "fuel", car.get("fuel"), "seats", car.get("seats"), "color", car.get("color"), "city", car.get("city"), "area", car.get("area"), "lat", approx(car.get("lat")), "lng", approx(car.get("lng")),
            "priceDay", car.get("price_day"), "deposit", car.get("deposit"), "instantBook", car.flag("instant_book"), "deliveryAvailable", car.flag("delivery_available"), "deliveryFee", car.get("delivery_fee"),
            "rating", car.get("rating_avg"), "reviews", car.get("rating_count"), "trips", car.get("trips_count"), "photos", photos, "status", car.get("status"), "host", owner);
    }
    public Map<String, Object> full(Caller c, Row car) {
        Map<String, Object> out = card(c, car);
        List<Map<String, Object>> extras = J.list(car.str("extras"));
        extras.forEach(x -> { x.put("per", Pricing.EXTRAS.get(x.get("key")).get("per")); x.put("label", Pricing.extraLabel(x.get("key"))); });
        out.putAll(J.obj("mileageLimit", car.get("mileage_limit"), "fuelPolicy", car.get("fuel_policy"), "cancelPolicy", car.get("cancel_policy"), "cancelPolicyText", Pricing.CANCEL.get(car.str("cancel_policy")),
            "features", J.any(car.str("features")), "description", car.get("description"), "rules", car.get("rules"), "insurancePlans", Pricing.INSURANCE,
            "weekendPrice", car.get("weekend_price"), "discountWeek", car.get("discount_week"), "discountMonth", car.get("discount_month"), "minDays", car.get("min_days"), "maxDays", car.get("max_days"),
            "noticeHours", car.get("notice_hours"), "bufferHours", car.get("buffer_hours"), "extraKmPrice", car.get("extra_km_price"), "extras", extras));
        return out;
    }

    public static class Query {
        public String city, type, transmission, start, end, hostId, excludeHost, sort, plan = "standard";
        public Integer seats; public Double minPrice, maxPrice, totalBudget;
        public boolean instant, delivery; public int limit = 50;
    }
    public List<Row> search(Query q) {
        StringBuilder sql = new StringBuilder("SELECT * FROM cars WHERE status = 'active' AND deleted_at IS NULL"); List<Object> p = new ArrayList<>();
        Object[][] filters = {{"city = ?", q.city}, {"type = ?", q.type}, {"transmission = ?", q.transmission}, {"seats >= ?", q.seats}, {"price_day <= ?", q.maxPrice}, {"price_day >= ?", q.minPrice},
            {"host_id = ?", q.hostId}, {"host_id <> ?", q.excludeHost}, {"instant_book = ?", q.instant ? 1 : null}, {"delivery_available = ?", q.delivery ? 1 : null}};
        for (Object[] f : filters) if (f[1] != null) { sql.append(" AND ").append(f[0]); p.add(f[1]); }
        sql.append(" ORDER BY ").append(switch (q.sort == null ? "" : q.sort) {
            case "price_asc" -> "price_day"; case "price_desc" -> "price_day DESC"; case "newest" -> "year DESC"; case "rating" -> "rating_avg DESC, rating_count DESC"; default -> "rating_avg DESC, trips_count DESC";
        }).append(" LIMIT 200");
        return db.all(sql.toString(), p.toArray()).stream()
            .filter(c -> q.start == null || q.end == null || (ruleProblem(c, q.start, q.end) == null && available(c, q.start, q.end, null)
                && (q.totalBudget == null || pricing.quote(c, Pricing.Options.basic(q.start, q.end, q.plan)).total() <= q.totalBudget)))
            .limit(q.limit).toList();
    }

    public Row promo(String code, Caller c) {
        if (code == null || code.isBlank()) return null;
        Row p = db.one("SELECT * FROM promos WHERE code = ? AND active = 1", code.trim().toUpperCase());
        if (p == null || (p.has("expires_at") && p.str("expires_at").compareTo(Time.now()) < 0)) throw new ApiException(400, "This promo code is not valid", "BAD_PROMO");
        if (c.user() != null) {
            String live = " AND status NOT IN ('cancelled','expired','declined')";
            if (db.exists("SELECT 1 x FROM bookings WHERE guest_id = ? AND promo_code = ?" + live, c.id(), p.get("code"))) throw new ApiException(400, "You already used this code", "PROMO_USED");
            if (p.flag("first_trip_only") && db.exists("SELECT 1 x FROM bookings WHERE guest_id = ?" + live, c.id())) throw new ApiException(400, "This code is for the first trip only", "PROMO_FIRST_TRIP");
        }
        return p;
    }
    /** Trip choices shared by the quote and the booking. */
    public Pricing.Options options(Body b, Caller c, String start, String end) {
        return new Pricing.Options(start, end, b.oneOf("insurancePlan", PLANS, "standard"), b.bool("delivery", false), b.keys("extras", Pricing.EXTRAS.keySet(), 10), promo(b.optStr("promoCode", 30), c),
            b.bool("useCredit", false) && c.user() != null ? c.user().num("credit") : 0);
    }
}
