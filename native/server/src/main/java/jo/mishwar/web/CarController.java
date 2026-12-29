package jo.mishwar.web;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneOffset;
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
import jo.mishwar.security.Moderation;
import jo.mishwar.service.Alerts;
import jo.mishwar.service.Cars;
import jo.mishwar.service.Files;
import jo.mishwar.service.Pricing;
import jo.mishwar.service.Trust;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;
import tools.jackson.databind.JsonNode;

/** Search and car pages for renters; listing, calendar and pricing for owners. */
@RestController
@RequestMapping("/v1/cars")
public record CarController(Db db, Crypto crypto, Audit audit, Files files, Pricing pricing, Trust trust, Cars cars, Alerts alerts) {
    @GetMapping("/meta") Map<String, Object> meta() { return J.obj("cities", Cars.CITIES, "types", Cars.TYPES, "insurance", Pricing.INSURANCE, "cancelPolicies", Pricing.CANCEL, "extras", Pricing.EXTRAS); }

    @GetMapping
    Map<String, Object> search(@Open Caller c, @RequestParam Map<String, String> params) {
        trust.publishDueReviews();
        Body b = Body.form(params); Cars.Query q = new Cars.Query();
        q.city = b.oneOf("city", Cars.CITIES, null); q.type = b.oneOf("type", Cars.TYPES, null); q.transmission = b.oneOf("transmission", List.of("automatic", "manual"), null);
        q.seats = b.has("seats") ? b.integer("seats", 2, 9) : null; q.minPrice = b.optNum("minPrice", 0, 1e6); q.maxPrice = b.optNum("maxPrice", 0, 1e6);
        q.start = b.optInstant("start"); q.end = b.optInstant("end"); q.instant = b.bool("instant", false); q.delivery = b.bool("delivery", false); q.hostId = b.optStr("hostId", 40);
        q.sort = b.oneOf("sort", List.of("recommended", "price_asc", "price_desc", "rating", "newest"), null); q.excludeHost = c.id();
        boolean dated = q.start != null && q.end != null;
        if (dated) Cars.checkRange(q.start, q.end);
        return J.obj("items", cars.search(q).stream().map(car -> {
            Map<String, Object> out = cars.card(c, car);
            out.put("quote", dated ? pricing.quote(car, Pricing.Options.basic(q.start, q.end, "standard")) : null);
            return out;
        }).toList());
    }

    @GetMapping("/mine")
    Map<String, Object> mine(Caller c) {
        List<Row> done = db.all("SELECT * FROM bookings WHERE host_id = ? AND status = 'completed'", c.id()); List<Row> next = db.all("SELECT * FROM bookings WHERE host_id = ? AND status IN ('confirmed','active')", c.id());
        return J.obj("items", db.all("SELECT * FROM cars WHERE host_id = ? AND deleted_at IS NULL ORDER BY created_at DESC", c.id()).stream().map(x -> cars.full(c, x)).toList(),
            "earnings", J.obj("completedTrips", done.size(), "gross", Pricing.round(done.stream().mapToDouble(Pricing::gross).sum()), "net", net(done), "upcoming", net(next), "commissionRate", Settings.HOST_COMMISSION));
    }
    private static double net(List<Row> trips) { return Pricing.round(trips.stream().mapToDouble(Pricing::net).sum()); }

    private static double occupancy(List<Row> trips, int carCount) {
        long now = System.currentTimeMillis(), from = now - 90L * 86_400_000;
        double days = trips.stream().mapToDouble(b -> Math.max(0, Math.min(now, Time.ms(b.str("end_at"))) - Math.max(from, Time.ms(b.str("start_at")))) / 864e5).sum();
        return carCount == 0 ? 0 : Math.min(1, Pricing.round(days / (carCount * 90)));
    }
    /** Owner performance: six months of earnings, occupancy and results for each car. */
    @GetMapping("/mine/stats")
    Map<String, Object> stats(Caller c) {
        List<Row> trips = db.all("SELECT * FROM bookings WHERE host_id = ? AND status IN ('completed','active')", c.id());
        List<Row> own = db.all("SELECT id, make, model, rating_avg FROM cars WHERE host_id = ? AND deleted_at IS NULL", c.id());
        Row asked = db.one("SELECT COUNT(*) n, COUNT(CASE WHEN status IN ('declined','expired') THEN 1 END) missed FROM bookings WHERE host_id = ?", c.id());
        List<Map<String, Object>> months = new ArrayList<>();
        for (int i = 5; i >= 0; i--) { String m = YearMonth.now(ZoneOffset.UTC).minusMonths(i).toString(); months.add(J.obj("month", m, "net", net(trips.stream().filter(b -> b.str("end_at").startsWith(m)).toList()))); }
        return J.obj("months", months, "occupancy90", occupancy(trips, own.size()), "acceptance", asked.integer("n") == 0 ? 1 : Pricing.round(1 - asked.num("missed") / asked.num("n")),
            "cars", own.stream().map(x -> {
                List<Row> t = trips.stream().filter(b -> b.is("car_id", x.str("id"))).toList();
                return J.obj("id", x.get("id"), "name", x.str("make") + " " + x.str("model"), "trips", t.size(), "rating", x.get("rating_avg"), "net", net(t), "occupancy90", occupancy(t, 1));
            }).toList());
    }
    @GetMapping("/price-suggestion")
    Map<String, Object> suggest(Caller c, @RequestParam Map<String, String> params) {
        Body b = Body.form(params);
        return Pricing.suggest(b.oneOf("type", Cars.TYPES), b.integer("year", 1980, 2100), b.oneOf("city", Cars.CITIES), b.optStr("make", 40));
    }

    @GetMapping("/{id}")
    Map<String, Object> page(@Open Caller c, @PathVariable String id) {
        trust.publishDueReviews();
        Row car = db.one("SELECT * FROM cars WHERE id = ? AND deleted_at IS NULL", id);
        if (car == null || (!car.is("status", "active") && !car.is("host_id", String.valueOf(c.id())) && !c.admin())) throw ApiException.notFound("Car");
        List<Row> reviews = db.all("SELECT r.id, r.rating, r.scores, r.comment, r.created_at, r.reply, r.replied_at, u.name author FROM reviews r JOIN users u ON u.id = r.author_id "
            + "WHERE r.car_id = ? AND r.published_at IS NOT NULL AND r.hidden = 0 ORDER BY r.created_at DESC LIMIT 20", id);
        reviews.forEach(r -> r.put("scores", J.any(r.str("scores"))));
        String now = Time.now();
        return J.obj("car", cars.full(c, car), "reviews", reviews,
            "busy", db.all("SELECT start_at, end_at FROM bookings WHERE car_id = ? AND status IN " + Cars.ACTIVE + " AND end_at > ? UNION ALL SELECT start_at, end_at FROM car_blocks WHERE car_id = ? AND end_at > ?", id, now, id, now),
            "favorite", c.user() != null && db.exists("SELECT 1 x FROM favorites WHERE user_id = ? AND car_id = ?", c.id(), id));
    }

    @PostMapping("/{id}/quote")
    Map<String, Object> quote(@Open Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); String start = b.instant("start"), end = b.instant("end");
        Cars.checkRange(start, end);
        Row car = cars.active(id); String problem = Cars.ruleProblem(car, start, end);
        return J.obj("quote", pricing.quote(car, cars.options(b, c, start, end)), "available", problem == null && cars.available(car, start, end, null), "problem", problem);
    }

    // ---------------- Owner side ----------------
    /** Checked listing fields as database columns. With partial, only the fields that were sent. */
    private static Map<String, Object> fields(Body b, boolean partial) {
        Map<String, Object> f = new LinkedHashMap<>(); int year = LocalDate.now().getYear();
        String[] names = {"make", "model", "year", "type", "transmission", "fuel", "seats", "color", "city", "area", "lat", "lng", "priceDay", "deposit", "deliveryAvailable", "deliveryFee", "instantBook", "mileageLimit", "fuelPolicy",
            "cancelPolicy", "features", "description", "rules", "weekendPrice", "discountWeek", "discountMonth", "minDays", "maxDays", "noticeHours", "bufferHours", "extraKmPrice", "extras"};
        for (String k : names) {
            if (partial && !b.sent(k)) continue;
            Object v = switch (k) {
                case "make" -> b.str(k, 2, 30); case "model" -> b.str(k, 1, 40); case "year" -> b.integer(k, year - 15, year + 1);
                case "type" -> b.oneOf(k, Cars.TYPES); case "transmission" -> b.oneOf(k, List.of("automatic", "manual")); case "fuel" -> b.oneOf(k, List.of("petrol", "diesel", "hybrid", "electric"));
                case "seats" -> b.integer(k, 2, 9); case "color" -> b.optStr(k, 20); case "city" -> b.oneOf(k, Cars.CITIES); case "area" -> b.optStr(k, 60);
                case "lat" -> b.optNum(k, 29, 33.5); case "lng" -> b.optNum(k, 34.8, 39.5);
                case "priceDay" -> b.num(k, 10, 1000); case "deposit" -> b.num(k, 0, 2000, 100); case "deliveryAvailable" -> b.bool(k, false) ? 1 : 0; case "deliveryFee" -> b.num(k, 0, 100, 0);
                case "instantBook" -> b.bool(k, true) ? 1 : 0; case "mileageLimit" -> b.integer(k, 50, 1000, 250);
                case "fuelPolicy" -> b.oneOf(k, List.of("same_level", "full_to_full", "prepaid"), "same_level"); case "cancelPolicy" -> b.oneOf(k, Pricing.CANCEL.keySet(), "moderate");
                case "features" -> J.write(b.strings(k, 0, 30, 30)); case "description" -> Moderation.text(b.optStr(k, 1500)); case "rules" -> Moderation.text(b.optStr(k, 800));
                case "weekendPrice" -> b.optNum(k, 10, 1500); case "discountWeek" -> b.num(k, 0, 0.5, 0.1); case "discountMonth" -> b.num(k, 0, 0.6, 0.25);
                case "minDays" -> b.integer(k, 1, 30, 1); case "maxDays" -> b.integer(k, 1, 60, 60); case "noticeHours" -> b.integer(k, 0, 168, 1); case "bufferHours" -> b.integer(k, 0, 48, 0);
                case "extraKmPrice" -> b.num(k, 0, 2, 0.15);
                default -> J.write(b.items(k, 0, Pricing.EXTRAS.size()).stream().map(x -> { Body e = Body.of(x); return J.obj("key", e.oneOf("key", Pricing.EXTRAS.keySet()), "price", e.num("price", 0, 100)); }).toList());
            };
            f.put(k.replaceAll("([A-Z])", "_$1").toLowerCase(), v);
        }
        return f;
    }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> create(Caller c, @RequestBody(required = false) JsonNode json) {
        c.requireVerified();
        Body b = Body.of(json); Map<String, Object> f = fields(b, false); String plate = b.str("plate", 3, 15);
        if (Moderation.profanity(b.optStr("description", 1500)) || Moderation.profanity(b.optStr("rules", 800))) throw new ApiException(400, "Please remove offensive words from the listing", "PROFANITY");
        if ((int) f.get("min_days") > (int) f.get("max_days")) throw new ApiException(400, "Minimum days cannot exceed maximum days");
        String id = Db.id(); List<Object> kv = new ArrayList<>(List.of("id", id, "host_id", c.id(), "plate_enc", crypto.encrypt(plate.toUpperCase()), "status", "pending", "created_at", Time.now()));
        f.forEach((k, v) -> { kv.add(k); kv.add(v); });
        db.insert("cars", kv.toArray());
        audit.log(c, "car.created", id);
        return J.obj("car", cars.full(c, own(c, id)), "next", "Upload photos, registration and insurance. A reviewer approves the listing.");
    }

    private Row own(Caller c, String id) {
        Row car = db.one("SELECT * FROM cars WHERE id = ? AND host_id = ? AND deleted_at IS NULL", id, c.id());
        if (car == null) throw ApiException.notFound("Car"); // 404, not 403: don't confirm it exists
        return car;
    }

    @PatchMapping("/{id}")
    Map<String, Object> update(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Row car = own(c, id); Body b = Body.of(json); Map<String, Object> f = fields(b, true);
        if (b.has("status")) {
            String s = b.oneOf("status", List.of("active", "paused"));
            if (!List.of("active", "paused").contains(car.str("status"))) throw new ApiException(409, "Listing is still under review", "UNDER_REVIEW");
            f.put("status", s);
        }
        if ((int) f.getOrDefault("min_days", car.integer("min_days")) > (int) f.getOrDefault("max_days", car.integer("max_days"))) throw new ApiException(400, "Minimum days cannot exceed maximum days");
        db.tx(() -> { f.forEach((k, v) -> db.run("UPDATE cars SET " + k + " = ? WHERE id = ?", v, id)); return null; }); // k comes from the fixed list above
        if (f.get("price_day") instanceof Double now && now < car.num("price_day")) alerts.match(id);
        audit.log(c, "car.updated", id, J.obj("fields", f.keySet()));
        return J.obj("car", cars.full(c, own(c, id)));
    }

    @PostMapping("/{id}/photos")
    Map<String, Object> photos(Caller c, @PathVariable String id, @RequestParam(name = "photos", defaultValue = "") List<MultipartFile> photos) {
        Row car = own(c, id); int have = db.count("car_photos WHERE car_id = ?", id);
        if (photos.size() > 10 || have + photos.size() > 15) throw new ApiException(400, "Maximum 15 photos");
        for (Files.Stored s : files.savePublic(photos)) db.insert("car_photos", "id", Db.id(), "car_id", id, "name", s.name(), "sort", have++);
        return J.obj("car", cars.full(c, car));
    }
    @PostMapping("/{id}/documents")
    Map<String, Object> documents(Caller c, @PathVariable String id, MultipartHttpServletRequest req) {
        own(c, id);
        Map.of("registration", "car_registration", "insurance", "car_insurance").forEach((field, kind) -> {
            MultipartFile f = req.getFile(field);
            if (f == null) return;
            Files.Stored s = files.savePrivate(f);
            db.insert("kyc_docs", "id", Db.id(), "user_id", c.id(), "car_id", id, "kind", kind, "file_path", s.name(), "sha256", s.sha256(), "mime", s.mime(), "created_at", Time.now());
        });
        audit.log(c, "car.documents_uploaded", id);
        return J.obj("ok", true);
    }

    @GetMapping("/{id}/calendar")
    Map<String, Object> calendar(Caller c, @PathVariable String id) {
        Row car = own(c, id); String now = Time.now();
        return J.obj("priceDay", car.get("price_day"), "weekendPrice", car.get("weekend_price"),
            "trips", db.all("SELECT b.*, u.name guest FROM bookings b JOIN users u ON u.id = b.guest_id WHERE b.car_id = ? AND b.status IN " + Cars.ACTIVE + " AND b.end_at > ? ORDER BY b.start_at", id, now).stream()
                .map(b -> J.obj("id", b.get("id"), "startAt", b.get("start_at"), "endAt", b.get("end_at"), "status", b.get("status"), "guest", b.get("guest"))).toList(),
            "blocks", db.all("SELECT * FROM car_blocks WHERE car_id = ? AND end_at > ? ORDER BY start_at", id, now).stream().map(b -> J.obj("id", b.get("id"), "startAt", b.get("start_at"), "endAt", b.get("end_at"))).toList(),
            "prices", db.all("SELECT date, price FROM car_prices WHERE car_id = ? AND date >= ? ORDER BY date", id, now.substring(0, 10)));
    }
    @PostMapping("/{id}/blocks") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> block(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); String start = b.instant("start"), end = b.instant("end"); own(c, id);
        if (end.compareTo(start) <= 0) throw new ApiException(400, "End must be after start");
        return db.tx(() -> {
            Row car = db.one("SELECT * FROM cars WHERE id = ? FOR UPDATE", id);
            if (!cars.available(car, start, end, null)) throw new ApiException(409, "There is a booking in these dates");
            db.insert("car_blocks", "id", Db.id(), "car_id", id, "start_at", start, "end_at", end);
            return J.obj("ok", true);
        });
    }
    @DeleteMapping("/{id}/blocks/{blockId}") Map<String, Object> unblock(Caller c, @PathVariable String id, @PathVariable String blockId) { own(c, id); db.run("DELETE FROM car_blocks WHERE id = ? AND car_id = ?", blockId, id); return J.obj("ok", true); }
    @PutMapping("/{id}/prices")
    Map<String, Object> prices(Caller c, @PathVariable String id, @RequestBody(required = false) JsonNode json) {
        own(c, id); Body b = Body.of(json); List<String> dates = b.dates("dates", 92);
        if (!b.sent("price")) throw ApiException.invalid("price", "Required");
        Double price = b.optNum("price", 10, 1500);
        db.tx(() -> {
            for (String d : dates) { db.run("DELETE FROM car_prices WHERE car_id = ? AND date = ?", id, d); if (price != null) db.insert("car_prices", "car_id", id, "date", d, "price", price); }
            return null;
        });
        audit.log(c, "car.prices_updated", id, J.obj("days", dates.size(), "price", price));
        return J.obj("ok", true);
    }
    @DeleteMapping("/{id}")
    Map<String, Object> delete(Caller c, @PathVariable String id) {
        own(c, id);
        db.tx(() -> {
            db.one("SELECT id FROM cars WHERE id = ? FOR UPDATE", id);
            if (db.exists("SELECT 1 x FROM bookings WHERE car_id = ? AND status IN " + Cars.ACTIVE, id)) throw new ApiException(409, "This car has upcoming trips", "ACTIVE_TRIPS");
            return db.run("UPDATE cars SET status = 'deleted', deleted_at = ? WHERE id = ?", Time.now(), id);
        });
        audit.log(c, "car.deleted", id);
        return J.obj("ok", true);
    }
}
