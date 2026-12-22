import { Router } from 'express';
import { z } from 'zod';
import { one, all, run, notify } from '../db.js';
import { config } from '../config.js';
import { HttpError, requireAuth, requireAdmin } from '../security/auth.js';
import { audit, verifyAuditChain } from '../security/audit.js';
import { readPrivate, purgePrivate } from '../services/files.js';
import { releaseDeposit, refundBooking, chargeExtra, schedulePayout } from '../services/payments.js';
import { ageYears } from '../services/trust.js';
import { matchAlerts } from './alerts.js';

const r = Router();
r.use(requireAuth, requireAdmin);

r.get('/overview', (_req, res) => {
  res.json({
    users: one('SELECT COUNT(*) n FROM users WHERE deleted_at IS NULL').n,
    kycPending: one("SELECT COUNT(*) n FROM users WHERE kyc_status = 'pending'").n,
    carsPending: one("SELECT COUNT(*) n FROM cars WHERE status = 'pending'").n,
    reportsOpen: one("SELECT COUNT(*) n FROM reports WHERE status = 'open'").n,
    claimsOpen: one("SELECT COUNT(*) n FROM claims WHERE status = 'open'").n,
    activeTrips: one("SELECT COUNT(*) n FROM bookings WHERE status = 'active'").n,
    gmv: one("SELECT COALESCE(SUM(total),0) s FROM bookings WHERE status IN ('confirmed','active','completed')").s,
    auditChain: verifyAuditChain(),
  });
});

r.get('/kyc', (_req, res) => {
  const users = all("SELECT id, name, email, dob, license_issued, kyc_submitted_at FROM users WHERE kyc_status = 'pending' ORDER BY kyc_submitted_at");
  res.json({ items: users.map((u) => ({ ...u, age: ageYears(u.dob), docs: all('SELECT id, kind FROM kyc_docs WHERE user_id = ? AND car_id IS NULL AND purged_at IS NULL', u.id) })) });
});

/** Every view of an identity document is audit-logged. */
r.get('/kyc/doc/:docId', (req, res) => {
  const d = one('SELECT * FROM kyc_docs WHERE id = ? AND purged_at IS NULL', req.params.docId);
  if (!d) throw new HttpError(404, 'Document not found or already deleted');
  audit(req, 'kyc.document_viewed', d.id, { owner: d.user_id, kind: d.kind });
  res.set('Cache-Control', 'no-store').type(d.mime).send(readPrivate(d.file_path));
});

r.post('/kyc/:userId/decision', (req, res) => {
  const b = z.object({ approve: z.boolean(), note: z.string().max(300).optional() }).parse(req.body);
  const u = one("SELECT * FROM users WHERE id = ? AND kyc_status = 'pending'", req.params.userId);
  if (!u) throw new HttpError(404, 'No pending verification');
  run("UPDATE users SET kyc_status = ?, kyc_note = ?, kyc_verified_at = CASE WHEN ? THEN datetime('now') END WHERE id = ?",
    b.approve ? 'verified' : 'rejected', b.note || null, b.approve ? 1 : 0, u.id);
  // Data minimisation: delete the images, keep only their hashes as proof of what was checked
  for (const d of all('SELECT file_path FROM kyc_docs WHERE user_id = ? AND car_id IS NULL AND purged_at IS NULL', u.id)) purgePrivate(d.file_path);
  run("UPDATE kyc_docs SET file_path = NULL, purged_at = datetime('now') WHERE user_id = ? AND car_id IS NULL", u.id);
  notify(u.id, b.approve ? 'تم توثيق حسابك ✅ / You are verified' : 'التوثيق لم يكتمل / Verification failed', b.approve ? 'You can now book and list cars.' : (b.note || 'Please upload clearer photos.'));
  audit(req, b.approve ? 'kyc.approved' : 'kyc.rejected', u.id);
  res.json({ ok: true });
});

r.get('/cars/pending', (_req, res) => {
  res.json({ items: all("SELECT c.id, c.make, c.model, c.year, c.city, c.price_day, u.name host FROM cars c JOIN users u ON u.id = c.host_id WHERE c.status = 'pending'") });
});
r.post('/cars/:id/decision', (req, res) => {
  const { approve } = z.object({ approve: z.boolean() }).parse(req.body);
  const c = one("SELECT * FROM cars WHERE id = ? AND status = 'pending'", req.params.id);
  if (!c) throw new HttpError(404, 'No pending car');
  run('UPDATE cars SET status = ? WHERE id = ?', approve ? 'active' : 'rejected', c.id);
  if (approve) matchAlerts(c.id);
  notify(c.host_id, approve ? 'سيارتك منشورة 🚗 / Your car is live' : 'لم تُقبل السيارة / Listing rejected', `${c.make} ${c.model}`);
  audit(req, approve ? 'car.approved' : 'car.rejected', c.id);
  res.json({ ok: true });
});

r.get('/reports', (_req, res) => res.json({ items: all("SELECT * FROM reports WHERE status = 'open' ORDER BY created_at") }));
r.post('/reports/:id/resolve', (req, res) => {
  const b = z.object({ action: z.enum(['dismiss', 'hide_content', 'suspend_user']), note: z.string().max(300).optional() }).parse(req.body);
  const rep = one('SELECT * FROM reports WHERE id = ?', req.params.id);
  if (!rep) throw new HttpError(404, 'Report not found');
  if (b.action === 'hide_content' && rep.target_type === 'review') run('UPDATE reviews SET hidden = 1 WHERE id = ?', rep.target_id);
  if (b.action === 'hide_content' && rep.target_type === 'car') run("UPDATE cars SET status = 'paused' WHERE id = ?", rep.target_id);
  if (b.action === 'suspend_user' && rep.target_type === 'user') {
    run("UPDATE users SET locked_until = '9999-12-31' WHERE id = ?", rep.target_id);
    run("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ?", rep.target_id);
  }
  if (b.action === 'dismiss' && rep.target_type === 'review') run('UPDATE reviews SET hidden = 0 WHERE id = ?', rep.target_id);
  run("UPDATE reports SET status = ?, resolution = ? WHERE target_type = ? AND target_id = ? AND status = 'open'",
    b.action === 'dismiss' ? 'dismissed' : 'actioned', b.note || b.action, rep.target_type, rep.target_id);
  audit(req, 'report.resolved', rep.id, b);
  res.json({ ok: true });
});

r.get('/claims', (_req, res) => res.json({ items: all("SELECT * FROM claims WHERE status = 'open'") }));
r.post('/claims/:id/resolve', async (req, res) => {
  const b = z.object({ awardFromDeposit: z.number().min(0) }).parse(req.body);
  const c = one("SELECT * FROM claims WHERE id = ? AND status = 'open'", req.params.id);
  if (!c) throw new HttpError(404, 'Claim not found');
  const booking = one('SELECT * FROM bookings WHERE id = ?', c.booking_id);
  await releaseDeposit(booking, b.awardFromDeposit);
  schedulePayout(booking, 'claim', Math.min(b.awardFromDeposit, booking.deposit));
  run("UPDATE claims SET status = 'resolved', resolution = ? WHERE id = ?", `awarded ${b.awardFromDeposit}`, c.id);
  audit(req, 'claim.resolved', c.id, b);
  res.json({ ok: true });
});

// Disputed after-trip charges: a reviewer decides the fair amount (0 dismisses it)
r.get('/charges', (_req, res) => res.json({ items: all(`SELECT t.id, t.booking_id bookingId, t.kind, t.amount, t.note, t.dispute_reason disputeReason, g.name guest, h.name host
  FROM trip_charges t JOIN bookings b ON b.id = t.booking_id JOIN users g ON g.id = b.guest_id JOIN users h ON h.id = b.host_id WHERE t.status = 'disputed'`) }));
r.post('/charges/:id/resolve', async (req, res) => {
  const { amount } = z.object({ amount: z.number().min(0) }).parse(req.body);
  const c = one("SELECT * FROM trip_charges WHERE id = ? AND status = 'disputed'", req.params.id);
  if (!c) throw new HttpError(404, 'Charge not found');
  if (amount > c.amount) throw new HttpError(400, 'Cannot award more than was requested');
  const booking = one('SELECT * FROM bookings WHERE id = ?', c.booking_id);
  if (amount > 0) { await chargeExtra(booking, `charge_${c.kind}`, amount, `${c.id}:charge`); schedulePayout(booking, `charge:${c.id}`, amount); }
  run("UPDATE trip_charges SET status = ?, amount = ?, decided_at = datetime('now') WHERE id = ?", amount > 0 ? 'paid' : 'cancelled', amount || c.amount, c.id);
  for (const u of [booking.guest_id, booking.host_id]) notify(u, 'قرار بخصوص الرسوم / Charge decision', amount > 0 ? `${amount} JOD approved.` : 'The charge was dismissed.', { bookingId: booking.id });
  audit(req, 'charge.resolved', c.id, { amount });
  res.json({ ok: true });
});

r.post('/promos', (req, res) => {
  const b = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/), percent: z.number().min(1).max(50), maxDiscount: z.number().min(1).max(100), firstTripOnly: z.boolean().default(false), expiresAt: z.string().datetime().optional() }).parse(req.body);
  run(`INSERT INTO promos (code,percent,max_discount,first_trip_only,expires_at) VALUES (?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET
       percent = excluded.percent, max_discount = excluded.max_discount, first_trip_only = excluded.first_trip_only, expires_at = excluded.expires_at, active = 1`,
  b.code, b.percent, b.maxDiscount, b.firstTripOnly ? 1 : 0, b.expiresAt || null);
  audit(req, 'promo.saved', b.code, b);
  res.status(201).json({ ok: true });
});

r.post('/bookings/:id/refund', async (req, res) => {
  const { amount } = z.object({ amount: z.number().positive() }).parse(req.body);
  const bk = one('SELECT * FROM bookings WHERE id = ?', req.params.id);
  if (!bk) throw new HttpError(404, 'Booking not found');
  await refundBooking(bk, Math.min(amount, bk.total), `${bk.id}:admin_refund:${Date.now()}`);
  audit(req, 'booking.refund_admin', bk.id, { amount });
  res.json({ ok: true });
});

r.get('/audit', (_req, res) => res.json({ chain: verifyAuditChain(), items: all('SELECT seq, user_id, action, target, created_at FROM audit_log ORDER BY seq DESC LIMIT 200') }));

// Demo helper so the app can be tried end-to-end without a KYC provider
r.post('/demo/verify-all', (req, res) => {
  if (!config.demo) throw new HttpError(404, 'Not found');
  const n = run("UPDATE users SET kyc_status = 'verified', kyc_verified_at = datetime('now') WHERE kyc_status = 'pending'").changes;
  audit(req, 'kyc.demo_verify_all', null, { n });
  res.json({ verified: n });
});

export default r;
