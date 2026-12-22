import crypto from 'node:crypto';
import { one, all, run, id } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../security/auth.js';

/**
 * Payment gateway adapter. Car rental is a real-world service, so App Store rules (3.1.5a)
 * require an ordinary card gateway — never In-App Purchase.
 *
 * Production: implement the same interface with HyperPay / PayTabs / Network International
 * (cards never touch our server: the app opens the gateway's hosted checkout / SDK and we
 * only receive a token + signed webhook). Card numbers are never stored here — PCI scope stays
 * with the gateway.
 */
const simulatedGateway = {
  name: 'simulated',
  async charge(amount) { return { ok: true, ref: `sim_ch_${crypto.randomBytes(6).toString('hex')}`, amount }; },
  async hold(amount) { return { ok: true, ref: `sim_hold_${crypto.randomBytes(6).toString('hex')}`, amount }; },
  async release(ref) { return { ok: true, ref }; },
  async capture(ref, amount) { return { ok: true, ref, amount }; },
  async refund(ref, amount) { return { ok: true, ref: `sim_rf_${crypto.randomBytes(6).toString('hex')}`, amount }; },
};

export const gateway = config.demo ? simulatedGateway : null;

function record(bookingId, kind, amount, status, ref, key) {
  run('INSERT INTO payments (id,booking_id,kind,amount,status,provider,provider_ref,idempotency_key) VALUES (?,?,?,?,?,?,?,?)',
    id(), bookingId, kind, amount, status, gateway.name, ref, key);
}

const busy = new Set();
/** One money action per trip at a time: a second tap while the gateway is answering cannot charge or refund again. */
export async function exclusive(bookingId, fn) {
  if (busy.has(bookingId)) throw new HttpError(409, 'Another payment for this trip is in progress. Try again in a moment.', 'BUSY');
  busy.add(bookingId);
  try { return await fn(); } finally { busy.delete(bookingId); }
}

/** Idempotent: the same key can never charge twice (double-tap / retry safe). */
export async function chargeBooking(booking, idempotencyKey) {
  if (!gateway) throw new HttpError(503, 'Payment gateway not configured', 'NO_GATEWAY');
  const prior = one('SELECT * FROM payments WHERE idempotency_key = ?', `${idempotencyKey}:charge`);
  if (prior) return { replay: true };
  const c = await gateway.charge(booking.total);
  if (!c.ok) throw new HttpError(402, 'Payment declined', 'PAYMENT_DECLINED');
  record(booking.id, 'charge', booking.total, 'succeeded', c.ref, `${idempotencyKey}:charge`);
  const h = await gateway.hold(booking.deposit);
  record(booking.id, 'deposit_hold', booking.deposit, 'held', h.ref, `${idempotencyKey}:hold`);
  return { replay: false };
}

/** One-off charge on the card already used for the trip (extension, extra kilometres…). */
export async function chargeExtra(booking, kind, amount, key) {
  if (!gateway) throw new HttpError(503, 'Payment gateway not configured', 'NO_GATEWAY');
  if (amount <= 0 || one('SELECT 1 FROM payments WHERE idempotency_key = ?', key)) return;
  const c = await gateway.charge(amount);
  if (!c.ok) throw new HttpError(402, 'Payment declined', 'PAYMENT_DECLINED');
  record(booking.id, kind, amount, 'succeeded', c.ref, key);
}

export async function refundBooking(booking, amount, key = `${booking.id}:refund`) {
  if (amount <= 0 || one('SELECT 1 FROM payments WHERE idempotency_key = ?', key)) return;
  const charge = one("SELECT * FROM payments WHERE booking_id = ? AND kind = 'charge' AND status = 'succeeded'", booking.id);
  if (!charge) return;
  const r = await gateway.refund(charge.provider_ref, amount);
  record(booking.id, 'refund', amount, 'succeeded', r.ref, key);
}

/** Owner earnings: scheduled now, sent by the sweep when due and a payout method exists. */
export function schedulePayout(booking, kind, amount, delayDays = 3) {
  if (amount <= 0) return;
  run('INSERT OR IGNORE INTO payouts (id,host_id,booking_id,kind,amount,due_at) VALUES (?,?,?,?,?,?)',
    id(), booking.host_id, booking.id, kind, amount, new Date(Date.now() + delayDays * 864e5).toISOString());
}

export async function sendDuePayouts() {
  if (!gateway) return;
  const due = all(`SELECT p.id FROM payouts p JOIN users u ON u.id = p.host_id
                   WHERE p.status = 'scheduled' AND p.due_at <= ? AND u.payout_enc IS NOT NULL`, new Date().toISOString());
  for (const p of due) run("UPDATE payouts SET status = 'paid', paid_at = datetime('now') WHERE id = ? AND status = 'scheduled'", p.id);
}

export async function releaseDeposit(booking, capture = 0) {
  const hold = one("SELECT * FROM payments WHERE booking_id = ? AND kind = 'deposit_hold' AND status = 'held'", booking.id);
  if (!hold) return;
  if (capture > 0) {
    await gateway.capture(hold.provider_ref, Math.min(capture, hold.amount));
    record(booking.id, 'deposit_capture', Math.min(capture, hold.amount), 'succeeded', hold.provider_ref, `${booking.id}:capture`);
  }
  await gateway.release(hold.provider_ref);
  run("UPDATE payments SET status = 'released' WHERE id = ?", hold.id);
}
