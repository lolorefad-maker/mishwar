package jo.mishwar.service;

import java.util.List;
import java.util.Map;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Time;
import org.springframework.stereotype.Component;

/** Price alerts: "tell me when a 7-seater in Aqaba is under 40 JOD a day". Each car and price is announced once per alert. */
@Component
public record Alerts(Db db) {
    private static final int MAX = 10;

    public static Map<String, Object> out(Row a) { return J.obj("id", a.get("id"), "city", a.get("city"), "type", a.get("type"), "minSeats", a.get("min_seats"), "maxDay", a.get("max_day"), "createdAt", a.get("created_at")); }
    public List<Row> of(String user) { return db.all("SELECT * FROM price_alerts WHERE user_id = ? ORDER BY created_at DESC", user); }

    public Row create(String user, String city, String type, Integer minSeats, Double maxDay) {
        if (city == null && type == null && minSeats == null && maxDay == null) throw ApiException.invalid("city", "Choose at least one thing to watch");
        return db.tx(() -> {
            db.one("SELECT id FROM users WHERE id = ? FOR UPDATE", user); // two requests at once cannot both take the last place
            if (db.count("price_alerts WHERE user_id = ?", user) >= MAX) throw new ApiException(409, "You can keep up to " + MAX + " alerts", "ALERT_LIMIT");
            String id = Db.id();
            db.insert("price_alerts", "id", id, "user_id", user, "city", city, "type", type, "min_seats", minSeats, "max_day", maxDay, "created_at", Time.now());
            return db.one("SELECT * FROM price_alerts WHERE id = ?", id);
        });
    }

    /** Tells everyone whose alert this car now matches: when it goes live, or its owner lowers the price. */
    public void match(String carId) {
        Row c = db.one("SELECT * FROM cars WHERE id = ? AND status = 'active'", carId);
        if (c == null) return;
        for (Row a : db.all("SELECT * FROM price_alerts WHERE user_id <> ? AND (city IS NULL OR city = ?) AND (type IS NULL OR type = ?) AND (min_seats IS NULL OR min_seats <= ?) AND (max_day IS NULL OR max_day >= ?)",
            c.get("host_id"), c.get("city"), c.get("type"), c.get("seats"), c.get("price_day"))) {
            if (db.run("INSERT IGNORE INTO price_alert_hits (alert_id, car_id, price) VALUES (?,?,?)", a.get("id"), carId, c.get("price_day")) == 0) continue;
            db.notify(a.str("user_id"), "لقينالك سيارة 🔔 / Price alert", c.str("make") + " " + c.str("model") + " · " + J.text(c.num("price_day")) + " JOD/day · " + c.str("city"), J.obj("carId", carId));
        }
    }
}
