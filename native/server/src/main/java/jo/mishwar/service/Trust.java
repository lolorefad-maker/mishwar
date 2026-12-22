package jo.mishwar.service;

import java.time.Duration;
import java.time.LocalDate;
import java.time.Period;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import org.springframework.stereotype.Component;

/** Ratings, badges, blocks and the booking risk score. */
@Component
public record Trust(Db db) {
    public static int years(String date) { return date == null ? 0 : Period.between(LocalDate.parse(date), LocalDate.now(Time.JORDAN)).getYears(); }

    /** Double-blind reviews: one appears when both sides have reviewed, or when the review window closes. */
    public void publishDueReviews() {
        List<Row> due = db.all("SELECT r.id, r.car_id, r.booking_id FROM reviews r JOIN bookings b ON b.id = r.booking_id WHERE r.published_at IS NULL "
            + "AND (b.end_at < ? OR EXISTS (SELECT 1 FROM reviews o WHERE o.booking_id = r.booking_id AND o.author_id <> r.author_id))", Time.ago(Duration.ofDays(Settings.REVIEW_WINDOW_DAYS)));
        for (Row r : due) {
            db.run("UPDATE reviews SET published_at = ? WHERE id = ? AND published_at IS NULL", Time.now(), r.get("id"));
            if (r.has("car_id")) refreshRating(r.str("car_id"));
        }
    }
    public void refreshRating(String carId) {
        Row a = db.one("SELECT AVG(rating) a, COUNT(*) n FROM reviews WHERE car_id = ? AND published_at IS NOT NULL AND hidden = 0", carId);
        db.run("UPDATE cars SET rating_avg = ?, rating_count = ? WHERE id = ?", Pricing.round(a.num("a")), a.get("n"), carId);
    }
    public Map<String, Object> rating(String userId, String direction) {
        Row r = db.one("SELECT AVG(rating) a, COUNT(*) n FROM reviews WHERE target_user_id = ? AND direction = ? AND published_at IS NOT NULL AND hidden = 0", userId, direction);
        return J.obj("avg", Pricing.round(r.num("a")), "count", r.integer("n"));
    }

    public List<String> badges(Row user) {
        String id = user.str("id"); List<String> out = new ArrayList<>();
        if (user.is("kyc_status", "verified")) out.add("verified");
        Row t = db.one("SELECT COUNT(CASE WHEN status = 'completed' THEN 1 END) done, COUNT(CASE WHEN cancelled_by = 'host' THEN 1 END) cancelled FROM bookings WHERE host_id = ?", id);
        if (t.integer("done") >= 5 && J.num(rating(id, "guest_to_host").get("avg")) >= 4.8 && t.num("cancelled") / t.num("done") < 0.02) out.add("superhost");
        Map<String, Object> guest = rating(id, "host_to_guest");
        if (J.num(guest.get("count")) >= 3 && J.num(guest.get("avg")) >= 4.8) out.add("top_guest");
        List<Row> replies = db.all("SELECT MIN(CASE WHEN m.sender_id = b.guest_id THEN m.created_at END) q, MIN(CASE WHEN m.sender_id = b.host_id THEN m.created_at END) a "
            + "FROM bookings b JOIN messages m ON m.booking_id = b.id WHERE b.host_id = ? GROUP BY b.id", id).stream().filter(r -> r.has("q") && r.has("a")).toList();
        if (replies.size() >= 3 && replies.stream().mapToDouble(r -> Math.max(0, Time.ms(r.str("a")) - Time.ms(r.str("q")))).average().orElse(0) <= 30 * 60e3) out.add("fast_responder");
        return out;
    }

    public record Risk(int score, List<String> flags) {}

    /** High scores turn instant booking into a request; very high ones are blocked and sent to the safety team. */
    public Risk risk(Row guest, Row car, double total, String start) {
        List<String> flags = new ArrayList<>(); int s = 0; String id = guest.str("id");
        if (System.currentTimeMillis() - Time.ms(guest.str("created_at")) < 2 * 864e5) { s += 20; flags.add("new_account"); }
        if (db.count("bookings WHERE guest_id = ? AND status = 'completed'", id) == 0) { s += 10; flags.add("first_trip"); }
        if (years(guest.str("dob")) < 25) { s += 15; flags.add("young_driver"); }
        if (total > 600) { s += 15; flags.add("high_value"); }
        if (car.is("type", "luxury") || car.is("type", "sports")) { s += 10; flags.add("premium_car"); }
        if (Time.ms(start) - System.currentTimeMillis() < 3 * 36e5) { s += 10; flags.add("last_minute"); }
        if (db.count("bookings WHERE guest_id = ? AND cancelled_by = 'guest' AND created_at > ?", id, Time.ago(Duration.ofDays(30))) >= 3) { s += 20; flags.add("many_cancellations"); }
        int reports = db.count("reports WHERE target_type = 'user' AND target_id = ? AND status <> 'dismissed'", id);
        if (reports > 0) { s += 15 * reports; flags.add("reported"); }
        Map<String, Object> r = rating(id, "host_to_guest");
        if (J.num(r.get("count")) >= 2 && J.num(r.get("avg")) < 3.5) { s += 20; flags.add("low_rating"); }
        return new Risk(Math.min(100, s), flags);
    }
    public boolean blocked(String a, String b) { return db.exists("SELECT 1 x FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)", a, b, b, a); }
}
