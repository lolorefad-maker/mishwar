package jo.mishwar.security;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Time;
import org.springframework.stereotype.Component;

/** Tamper-evident log: every entry stores the hash of the previous one, so editing or deleting a row breaks the chain. */
@Component
public record Audit(Db db) {
    private static String join(Object... parts) { return Arrays.stream(parts).map(p -> Objects.toString(p, "")).collect(Collectors.joining("|")); }

    /** Call it last in a transaction: it holds the log's lock until commit. */
    public void log(Caller c, String action, String target, Map<String, Object> meta) {
        db.tx(() -> {
            String prev = db.one("SELECT hash FROM audit_head WHERE id = 1 FOR UPDATE").str("hash");
            String at = Time.now(); String m = J.write(meta);
            String hash = Crypto.sha256(join(prev, c.id(), action, target, c.ip(), m, at));
            db.insert("audit_log", "user_id", c.id(), "action", action, "target", target, "ip", c.ip(), "meta", m, "created_at", at, "prev_hash", prev, "hash", hash);
            db.run("UPDATE audit_head SET hash = ? WHERE id = 1", hash);
            return null;
        });
    }
    public void log(Caller c, String action, String target) { log(c, action, target, null); }
    public void log(Caller c, String action) { log(c, action, null, null); }

    public Map<String, Object> verify() {
        return db.tx(() -> {
            String head = db.one("SELECT hash FROM audit_head WHERE id = 1 FOR UPDATE").str("hash"); // no new entries while we read
            String prev = "GENESIS";
            List<Row> rows = db.all("SELECT * FROM audit_log ORDER BY seq");
            for (Row r : rows) {
                String h = Crypto.sha256(join(prev, r.get("user_id"), r.get("action"), r.get("target"), r.get("ip"), r.get("meta"), r.get("created_at")));
                if (!r.is("prev_hash", prev) || !r.is("hash", h)) return J.obj("ok", false, "brokenAt", r.get("seq"), "entries", rows.size());
                prev = h;
            }
            return J.obj("ok", head.equals(prev), "entries", rows.size()); // the head also catches entries deleted from the end
        });
    }
}
