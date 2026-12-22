import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { one, all, run, notify } from '../db.js';
import { config } from '../config.js';
import { HttpError, requireAuth, selfUser } from '../security/auth.js';
import { audit } from '../security/audit.js';
import { encryptField } from '../security/crypto.js';
import { carOut } from './cars.js';

/** Favourites list, referrals, loyalty points and owner payouts. Mounted under /v1/users/me. */
const r = Router();
r.use(requireAuth);

r.get('/favorites/cars', (req, res) => {
  const rows = all("SELECT c.* FROM favorites f JOIN cars c ON c.id = f.car_id WHERE f.user_id = ? AND c.status = 'active'", req.user.id);
  res.json({ items: rows.map((c) => carOut(req, c)) });
});

/** Invite friends: a short code, created on first use. */
r.get('/referral', (req, res) => {
  let code = req.user.referral_code;
  if (!code) {
    code = crypto.randomBytes(4).toString('hex').toUpperCase();
    run('UPDATE users SET referral_code = ? WHERE id = ?', code, req.user.id);
  }
  const s = one('SELECT COUNT(*) joined, COALESCE(SUM(referral_paid),0) rewarded FROM users WHERE referred_by = ?', req.user.id);
  res.json({ code, reward: config.rules.referralCredit, joined: s.joined, rewarded: s.rewarded, credit: req.user.credit });
});

r.post('/points/redeem', (req, res) => {
  const { points } = z.object({ points: z.number().int().min(100).multipleOf(config.rules.pointsPerJod) }).parse(req.body);
  const jod = points / config.rules.pointsPerJod;
  if (!run('UPDATE users SET points = points - ?, credit = credit + ? WHERE id = ? AND points >= ?', points, jod, req.user.id, points).changes) throw new HttpError(400, 'Not enough points', 'NOT_ENOUGH_POINTS');
  audit(req, 'points.redeemed', null, { points, jod });
  res.json({ user: selfUser(one('SELECT * FROM users WHERE id = ?', req.user.id)) });
});

// ---------------- Owner payouts ----------------
r.get('/payouts', (req, res) => {
  const items = all('SELECT id, booking_id bookingId, kind, amount, status, due_at dueAt, paid_at paidAt FROM payouts WHERE host_id = ? ORDER BY due_at DESC LIMIT 100', req.user.id);
  const total = (st) => one('SELECT COALESCE(ROUND(SUM(amount), 2), 0) s FROM payouts WHERE host_id = ? AND status = ?', req.user.id, st).s;
  res.json({ method: req.user.payout_hint, scheduled: total('scheduled'), paid: total('paid'), items: items.map((p) => ({ ...p, kind: p.kind.split(':')[0] })) });
});

export function validIban(v) {
  if (!/^JO\d{2}[A-Z]{4}\d{4}[A-Z0-9]{18}$/.test(v)) return false;
  const digits = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55);
  let m = 0;
  for (const d of digits) m = (m * 10 + Number(d)) % 97;
  return m === 1;
}

/** Where earnings go: a Jordanian IBAN or a CliQ alias. Encrypted; only the last characters are ever shown. */
r.put('/payout-method', (req, res) => {
  const b = z.discriminatedUnion('type', [
    z.object({ type: z.literal('iban'), value: z.string().transform((v) => v.replace(/\s/g, '').toUpperCase()).refine(validIban, 'This IBAN is not valid') }),
    z.object({ type: z.literal('cliq'), value: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{2,9}$/, 'A CliQ alias is 3-10 letters or digits') }),
  ]).parse(req.body);
  const hint = `${b.type === 'iban' ? 'IBAN' : 'CliQ'} ••${b.value.slice(b.type === 'iban' ? -4 : -2)}`;
  run('UPDATE users SET payout_enc = ?, payout_hint = ? WHERE id = ?', encryptField(JSON.stringify(b)), hint, req.user.id);
  audit(req, 'payout.method_changed', null, { hint });
  // Tell the owner every time: a changed payout account is the first sign of a stolen account.
  notify(req.user.id, 'تغيّرت طريقة استلام أرباحك / Payout method changed', `${hint}. If this wasn't you, sign out of all devices and change your password.`);
  res.json({ method: hint });
});

export default r;
