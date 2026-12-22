package jo.mishwar.service;

import java.time.Duration;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Db;
import jo.mishwar.core.Row;
import jo.mishwar.core.Time;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/** Money movements for trips. Callers hold the trip's row lock, and every movement has a key that can run only once. */
@Component
public record Payments(Db db, ObjectProvider<Gateway> gateways) {
    private Gateway gateway() {
        Gateway g = gateways.getIfAvailable();
        if (g == null) throw new ApiException(503, "Payment gateway not configured", "NO_GATEWAY");
        return g;
    }
    private boolean done(String key) { return db.exists("SELECT 1 x FROM payments WHERE idempotency_key = ?", key); }
    private void record(Row b, String kind, double amount, String status, String ref, String key) {
        db.insert("payments", "id", Db.id(), "booking_id", b.get("id"), "kind", kind, "amount", amount, "status", status, "provider", gateway().name(), "provider_ref", ref, "idempotency_key", key, "created_at", Time.now());
    }

    public void chargeTrip(Row b, String key) {
        if (done(key + ":charge")) return;
        record(b, "charge", b.num("total"), "succeeded", gateway().charge(b.num("total"), key + ":charge"), key + ":charge");
        record(b, "deposit_hold", b.num("deposit"), "held", gateway().hold(b.num("deposit"), key + ":hold"), key + ":hold");
    }
    /** One-off charge on the card already used for the trip (extension, extra kilometres and so on). */
    public void chargeExtra(Row b, String kind, double amount, String key) {
        if (amount > 0 && !done(key)) record(b, kind, amount, "succeeded", gateway().charge(amount, key), key);
    }
    public void refund(Row b, double amount, String key) {
        if (amount <= 0 || done(key)) return;
        Row charge = db.one("SELECT * FROM payments WHERE booking_id = ? AND kind = 'charge' AND status = 'succeeded'", b.get("id"));
        if (charge != null) record(b, "refund", amount, "succeeded", gateway().refund(charge.str("provider_ref"), amount, key), key);
    }
    public void releaseDeposit(Row b, double capture) {
        Row hold = db.one("SELECT * FROM payments WHERE booking_id = ? AND kind = 'deposit_hold' AND status = 'held' FOR UPDATE", b.get("id"));
        if (hold == null) return;
        double take = Math.min(capture, hold.num("amount"));
        if (take > 0) {
            gateway().capture(hold.str("provider_ref"), take);
            record(b, "deposit_capture", take, "succeeded", hold.str("provider_ref"), b.str("id") + ":capture");
        }
        gateway().release(hold.str("provider_ref"));
        db.run("UPDATE payments SET status = 'released' WHERE id = ?", hold.get("id"));
    }

    /** Owner earnings: scheduled now, sent when due and a payout method exists. */
    public void schedulePayout(Row b, String kind, double amount, int delayDays) {
        if (amount <= 0 || db.exists("SELECT 1 x FROM payouts WHERE booking_id = ? AND kind = ?", b.get("id"), kind)) return;
        db.insert("payouts", "id", Db.id(), "host_id", b.get("host_id"), "booking_id", b.get("id"), "kind", kind, "amount", amount, "due_at", Time.in(Duration.ofDays(delayDays)), "created_at", Time.now());
    }
    public void schedulePayout(Row b, String kind, double amount) { schedulePayout(b, kind, amount, 3); }

    public void sendDuePayouts() {
        if (gateways.getIfAvailable() == null) return;
        for (Row p : db.all("SELECT p.id FROM payouts p JOIN users u ON u.id = p.host_id WHERE p.status = 'scheduled' AND p.due_at <= ? AND u.payout_enc IS NOT NULL", Time.now()))
            db.run("UPDATE payouts SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'scheduled'", Time.now(), p.get("id"));
    }
}
