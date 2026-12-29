import { Router } from 'express';
import { z } from 'zod';
import { one, all, run, id, tx } from '../db.js';
import { config } from '../config.js';
import { HttpError, requireAuth, selfUser, publicUser } from '../security/auth.js';
import { audit } from '../security/audit.js';
import { upload, storePrivate, purgePrivate } from '../services/files.js';
import { ageYears, badges, userRating, publishDueReviews } from '../services/trust.js';

const r = Router();

r.get('/me', requireAuth, (req, res) => {
  res.json({
    user: selfUser(req.user),
    badges: badges(req.user.id),
    asHost: userRating(req.user.id, 'guest_to_host'),
    asGuest: userRating(req.user.id, 'host_to_guest'),
    unread: one('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL', req.user.id).n,
  });
});

r.patch('/me', requireAuth, (req, res) => {
  const b = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    bio: z.string().trim().max(400).optional(),
    phone: z.string().trim().regex(/^\+?\d{9,15}$/).optional(),
    lang: z.enum(['ar', 'en']).optional(),
  }).parse(req.body);
  for (const [k, v] of Object.entries(b)) run(`UPDATE users SET ${k} = ? WHERE id = ?`, v, req.user.id); // keys come from the zod whitelist
  res.json({ user: selfUser(one('SELECT * FROM users WHERE id = ?', req.user.id)) });
});

/**
 * Identity verification. The app explains why each document is needed before opening the camera
 * (App Store 5.1.1). Documents are encrypted per file and deleted after the review decision.
 * Production: forward to a KYC provider (Veriff / Persona / Sumsub) instead of manual review.
 */
r.post('/me/kyc', requireAuth,
  upload.fields([{ name: 'idFront', maxCount: 1 }, { name: 'idBack', maxCount: 1 }, { name: 'license', maxCount: 1 }, { name: 'selfie', maxCount: 1 }]),
  (req, res) => {
    const b = z.object({
      dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      licenseIssued: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      consent: z.literal('true'),
    }).parse(req.body);
    if (req.user.kyc_status === 'verified') throw new HttpError(409, 'Already verified', 'ALREADY_VERIFIED');
    const files = req.files || {};
    for (const k of ['idFront', 'idBack', 'license', 'selfie']) if (!files[k]?.[0]) throw new HttpError(400, `Missing ${k}`, 'MISSING_DOC');
    const age = ageYears(b.dob);
    if (age < config.rules.minAge) throw new HttpError(400, `You must be at least ${config.rules.minAge} years old to drive on Mishwar`, 'UNDERAGE');
    if (ageYears(b.licenseIssued) < config.rules.minLicenseYears) throw new HttpError(400, 'Your licence must be at least 1 year old', 'LICENSE_TOO_NEW');
    const stored = Object.entries({ id_front: files.idFront[0], id_back: files.idBack[0], license: files.license[0], selfie: files.selfie[0] })
      .map(([kind, f]) => ({ kind, ...storePrivate(f) }));
    tx(() => {
      for (const old of all('SELECT file_path FROM kyc_docs WHERE user_id = ? AND car_id IS NULL AND purged_at IS NULL', req.user.id)) purgePrivate(old.file_path);
      run("UPDATE kyc_docs SET purged_at = datetime('now'), file_path = NULL WHERE user_id = ? AND car_id IS NULL", req.user.id);
      for (const s of stored) run('INSERT INTO kyc_docs (id,user_id,kind,file_path,sha256,mime) VALUES (?,?,?,?,?,?)', id(), req.user.id, s.kind, s.name, s.sha256, s.mime);
      run("UPDATE users SET dob = ?, license_issued = ?, kyc_status = 'pending', kyc_note = NULL, kyc_submitted_at = datetime('now') WHERE id = ?", b.dob, b.licenseIssued, req.user.id);
    });
    audit(req, 'kyc.submitted');
    // Demo mode only: auto-approve so the whole flow can be tried without a KYC provider.
    if (config.demo && process.env.DEMO_AUTO_KYC !== 'false') {
      for (const d of all('SELECT file_path FROM kyc_docs WHERE user_id = ? AND car_id IS NULL AND purged_at IS NULL', req.user.id)) purgePrivate(d.file_path);
      run("UPDATE kyc_docs SET file_path = NULL, purged_at = datetime('now') WHERE user_id = ? AND car_id IS NULL", req.user.id);
      run("UPDATE users SET kyc_status = 'verified', kyc_verified_at = datetime('now') WHERE id = ?", req.user.id);
      audit(req, 'kyc.demo_auto_approved');
      return res.json({ kycStatus: 'verified', demo: true });
    }
    res.json({ kycStatus: 'pending' });
  });

r.post('/me/ai-consent', requireAuth, (req, res) => {
  const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
  run('UPDATE users SET ai_consent_at = ? WHERE id = ?', accept ? new Date().toISOString() : null, req.user.id);
  audit(req, accept ? 'ai.consent_given' : 'ai.consent_withdrawn');
  res.json({ aiConsent: accept });
});

r.get('/me/notifications', requireAuth, (req, res) => {
  const items = all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', req.user.id);
  run("UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL", req.user.id);
  res.json({ items: items.map((n) => ({ ...n, data: n.data ? JSON.parse(n.data) : null })) });
});

r.get('/me/favorites', requireAuth, (req, res) => {
  res.json({ ids: all('SELECT car_id FROM favorites WHERE user_id = ?', req.user.id).map((x) => x.car_id) });
});
r.put('/me/favorites/:carId', requireAuth, (req, res) => {
  if (!one('SELECT 1 FROM cars WHERE id = ?', req.params.carId)) throw new HttpError(404, 'Car not found');
  run('INSERT OR IGNORE INTO favorites (user_id, car_id) VALUES (?,?)', req.user.id, req.params.carId);
  res.json({ ok: true });
});
r.delete('/me/favorites/:carId', requireAuth, (req, res) => {
  run('DELETE FROM favorites WHERE user_id = ? AND car_id = ?', req.user.id, req.params.carId);
  res.json({ ok: true });
});

/** Data export (privacy right of access). */
r.get('/me/export', requireAuth, (req, res) => {
  const u = req.user.id;
  audit(req, 'privacy.export');
  res.json({
    profile: selfUser(req.user),
    cars: all('SELECT id, make, model, year, city, price_day, status FROM cars WHERE host_id = ?', u),
    bookings: all('SELECT id, car_id, start_at, end_at, total, status FROM bookings WHERE guest_id = ? OR host_id = ?', u, u),
    reviewsWritten: all('SELECT booking_id, rating, comment, created_at FROM reviews WHERE author_id = ?', u),
    messages: all('SELECT booking_id, body, created_at FROM messages WHERE sender_id = ?', u),
  });
});

/**
 * In-app account deletion (App Store 5.1.1(v)). Personal data is erased/anonymised;
 * financial records are kept (anonymised) as required by law. Blocked while a trip is active.
 */
r.delete('/me', requireAuth, (req, res) => {
  z.object({ confirm: z.literal('DELETE') }).parse(req.body);
  const u = req.user.id;
  if (req.user.payout_enc && one("SELECT 1 FROM payouts WHERE host_id = ? AND status = 'scheduled'", u)) throw new HttpError(409, 'You have earnings on the way. Try again once they are paid.', 'PAYOUT_PENDING');
  const open = one("SELECT COUNT(*) n FROM bookings WHERE (guest_id = ? OR host_id = ?) AND status IN ('confirmed','active')", u, u).n;
  if (open) throw new HttpError(409, 'Finish or cancel your active trips before deleting your account', 'ACTIVE_TRIPS');
  tx(() => {
    for (const d of all('SELECT file_path FROM kyc_docs WHERE user_id = ? AND file_path IS NOT NULL', u)) purgePrivate(d.file_path);
    run("UPDATE kyc_docs SET file_path = NULL, purged_at = datetime('now') WHERE user_id = ?", u);
    run("UPDATE bookings SET status = 'cancelled', cancelled_by = 'system', cancelled_at = datetime('now') WHERE (guest_id = ? OR host_id = ?) AND status IN ('pending','approved')", u, u);
    run("UPDATE cars SET status = 'deleted', deleted_at = datetime('now'), plate_enc = NULL WHERE host_id = ?", u);
    run('DELETE FROM favorites WHERE user_id = ?', u);
    run('DELETE FROM notifications WHERE user_id = ?', u);
    run('DELETE FROM booking_drivers WHERE user_id = ?', u);
    run('DELETE FROM price_alert_hits WHERE alert_id IN (SELECT id FROM price_alerts WHERE user_id = ?)', u);
    run('DELETE FROM price_alerts WHERE user_id = ?', u);
    run("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ?", u);
    run(`UPDATE users SET email = NULL, phone = NULL, name = 'Deleted user', password_hash = NULL, apple_sub = NULL,
         dob = NULL, license_issued = NULL, bio = NULL, payout_enc = NULL, payout_hint = NULL, referral_code = NULL, credit = 0, agent_memory = NULL, totp_secret_enc = NULL, totp_enabled = 0,
         deleted_at = datetime('now') WHERE id = ?`, u);
  });
  audit(req, 'account.deleted');
  res.json({ ok: true });
});

r.get('/:id', (req, res) => {
  publishDueReviews();
  const u = one('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL', req.params.id);
  if (!u) throw new HttpError(404, 'User not found');
  const reviews = all(`SELECT r.id, r.rating, r.comment, r.direction, r.created_at, r.reply, a.name author
    FROM reviews r JOIN users a ON a.id = r.author_id
    WHERE r.target_user_id = ? AND r.published_at IS NOT NULL AND r.hidden = 0 ORDER BY r.created_at DESC LIMIT 30`, u.id);
  res.json({
    user: publicUser(u), badges: badges(u.id),
    asHost: userRating(u.id, 'guest_to_host'), asGuest: userRating(u.id, 'host_to_guest'),
    trips: one("SELECT COUNT(*) n FROM bookings WHERE (guest_id = ? OR host_id = ?) AND status = 'completed'", u.id, u.id).n,
    reviews,
  });
});

export default r;
