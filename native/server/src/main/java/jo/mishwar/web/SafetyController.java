package jo.mishwar.web;

import java.util.List;
import java.util.Map;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Time;
import jo.mishwar.security.Audit;
import jo.mishwar.service.Trust;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/** Report and block: required for any app with content from users (App Store 1.2). */
@RestController
@RequestMapping("/v1/safety")
public record SafetyController(Db db, Audit audit, Trust trust) {
    @PostMapping("/reports")
    ResponseEntity<Map<String, Object>> report(Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); String type = b.oneOf("targetType", List.of("user", "car", "review", "message")), id = b.str("targetId", 1, 64), details = b.optStr("details", 1000);
        String reason = b.oneOf("reason", List.of("fraud", "harassment", "offensive", "fake_listing", "unsafe_car", "discrimination", "spam", "other"));
        if (db.exists("SELECT 1 x FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'", c.id(), type, id)) return ResponseEntity.ok(J.obj("ok", true, "duplicate", true));
        db.insert("reports", "id", Db.id(), "reporter_id", c.id(), "target_type", type, "target_id", id, "reason", reason, "details", details, "created_at", Time.now());
        // Three different people reporting the same thing hides it until a moderator decides.
        if (db.one("SELECT COUNT(DISTINCT reporter_id) n FROM reports WHERE target_type = ? AND target_id = ? AND status = 'open'", type, id).integer("n") >= 3) {
            if (type.equals("review")) hide(id, 1);
            if (type.equals("car")) db.run("UPDATE cars SET status = 'paused' WHERE id = ? AND status = 'active'", id);
        }
        audit.log(c, "report.created", type + ":" + id, J.obj("reason", reason));
        return ResponseEntity.status(201).body(J.obj("ok", true));
    }
    private void hide(String reviewId, int hidden) {
        db.run("UPDATE reviews SET hidden = ? WHERE id = ?", hidden, reviewId);
        Row r = db.one("SELECT car_id FROM reviews WHERE id = ?", reviewId);
        if (r != null && r.has("car_id")) trust.refreshRating(r.str("car_id"));
    }

    @GetMapping("/blocks") Map<String, Object> blocks(Caller c) { return J.obj("items", db.all("SELECT b.blocked_id id, u.name FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ?", c.id())); }
    @PutMapping("/blocks/{userId}")
    Map<String, Object> block(Caller c, @PathVariable String userId) {
        if (userId.equals(c.id())) throw new ApiException(400, "You cannot block yourself");
        if (!db.exists("SELECT 1 x FROM users WHERE id = ?", userId)) throw ApiException.notFound("User");
        db.run("INSERT IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?,?,?)", c.id(), userId, Time.now());
        audit.log(c, "user.blocked", userId);
        return J.obj("ok", true);
    }
    @DeleteMapping("/blocks/{userId}") Map<String, Object> unblock(Caller c, @PathVariable String userId) { db.run("DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?", c.id(), userId); return J.obj("ok", true); }
}
