import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import crypto from 'node:crypto';
import { one, run, id } from '../db.js';
import { config } from '../config.js';
import {
  hashPassword, verifyPassword, passwordProblem, encryptField, decryptField, base32, totpVerify,
} from '../security/crypto.js';
import {
  HttpError, signAccess, verifyAccess, issueRefresh, rotateRefresh, requireAuth, selfUser,
} from '../security/auth.js';
import { audit } from '../security/audit.js';

const r = Router();

// Strict limits on credential endpoints (brute force / credential stuffing)
const authLimiter = rateLimit({ windowMs: 15 * 60e3, limit: Number(process.env.AUTH_RATE_LIMIT || 20), standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many attempts. Wait a few minutes.', code: 'RATE_LIMITED' } });
r.use(['/login', '/register', '/mfa', '/apple'], authLimiter);

const email = z.string().trim().toLowerCase().email().max(160);

async function session(req, user) {
  return {
    accessToken: await signAccess(user),
    refreshToken: issueRefresh(user.id, req.get('user-agent')),
    user: selfUser(user),
  };
}

r.post('/register', async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(2).max(80),
    email,
    phone: z.string().trim().regex(/^\+?\d{9,15}$/).optional(),
    password: z.string(),
    lang: z.enum(['ar', 'en']).default('ar'),
    acceptTerms: z.literal(true),
    referralCode: z.string().trim().toUpperCase().max(12).optional(),
  }).parse(req.body);
  const problem = passwordProblem(body.password, body.email);
  if (problem) throw new HttpError(400, problem, 'WEAK_PASSWORD');
  if (one('SELECT 1 FROM users WHERE email = ?', body.email)) throw new HttpError(409, 'An account with this email already exists', 'EMAIL_TAKEN');
  const uid = id();
  run('INSERT INTO users (id,email,phone,name,password_hash,lang) VALUES (?,?,?,?,?,?)',
    uid, body.email, body.phone || null, body.name, hashPassword(body.password), body.lang);
  const inviter = body.referralCode && one('SELECT id FROM users WHERE referral_code = ? AND deleted_at IS NULL', body.referralCode);
  if (inviter) run('UPDATE users SET referred_by = ?, credit = ? WHERE id = ?', inviter.id, config.rules.referralCredit, uid);
  const user = one('SELECT * FROM users WHERE id = ?', uid);
  audit({ ...req, user }, 'auth.register');
  res.status(201).json(await session(req, user));
});

r.post('/login', async (req, res) => {
  const body = z.object({ email, password: z.string().max(128) }).parse(req.body);
  const user = one('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL', body.email);
  if (user?.locked_until && user.locked_until > new Date().toISOString()) {
    throw new HttpError(429, 'Too many attempts. Try again in a few minutes.', 'LOCKED');
  }
  const ok = verifyPassword(body.password, user?.password_hash);
  if (!ok) {
    if (user) {
      const fails = user.failed_logins + 1;
      const lock = fails >= 5 ? new Date(Date.now() + 15 * 60e3).toISOString() : null;
      run('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?', lock ? 0 : fails, lock, user.id);
      audit({ ...req, user }, lock ? 'auth.locked' : 'auth.login_failed');
    }
    throw new HttpError(401, 'Wrong email or password', 'BAD_CREDENTIALS');
  }
  run('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?', user.id);
  if (user.totp_enabled) {
    return res.json({ mfaRequired: true, mfaToken: await signAccess(user, { purpose: 'mfa' }) });
  }
  audit({ ...req, user }, 'auth.login');
  res.json(await session(req, user));
});

r.post('/mfa', async (req, res) => {
  const body = z.object({ mfaToken: z.string(), code: z.string() }).parse(req.body);
  let p;
  try { p = await verifyAccess(body.mfaToken); } catch { throw new HttpError(401, 'Code expired, sign in again', 'MFA_EXPIRED'); }
  if (p.purpose !== 'mfa') throw new HttpError(401, 'Invalid token', 'MFA_INVALID');
  const user = one('SELECT * FROM users WHERE id = ?', p.sub);
  if (!user || !totpVerify(decryptField(user.totp_secret_enc), body.code)) {
    audit({ ...req, user }, 'auth.mfa_failed');
    throw new HttpError(401, 'Wrong code', 'MFA_BAD_CODE');
  }
  audit({ ...req, user }, 'auth.login', null, { mfa: true });
  res.json(await session(req, user));
});

// Sign in with Apple (required by App Store guideline 4.8 when other social logins exist)
const appleKeys = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));
r.post('/apple', async (req, res) => {
  const body = z.object({ identityToken: z.string(), nonce: z.string().optional(), fullName: z.string().max(80).optional() }).parse(req.body);
  let p;
  try {
    ({ payload: p } = await jwtVerify(body.identityToken, appleKeys, { issuer: 'https://appleid.apple.com', audience: config.appleBundleId }));
  } catch { throw new HttpError(401, 'Apple sign-in failed', 'APPLE_INVALID'); }
  if (body.nonce && p.nonce !== crypto.createHash('sha256').update(body.nonce).digest('hex')) throw new HttpError(401, 'Apple sign-in failed', 'APPLE_NONCE');
  let user = one('SELECT * FROM users WHERE apple_sub = ? AND deleted_at IS NULL', p.sub);
  if (!user) {
    const uid = id();
    // Apple may hide the real email (private relay) — that's fine, we never require it.
    run('INSERT INTO users (id,email,name,apple_sub) VALUES (?,?,?,?)', uid, p.email || null, body.fullName || 'Mishwar user', p.sub);
    user = one('SELECT * FROM users WHERE id = ?', uid);
    audit({ ...req, user }, 'auth.register', null, { apple: true });
  }
  audit({ ...req, user }, 'auth.login', null, { apple: true });
  res.json(await session(req, user));
});

r.post('/refresh', async (req, res) => {
  const { refreshToken } = z.object({ refreshToken: z.string().min(20) }).parse(req.body);
  const { user, refresh } = rotateRefresh(req, refreshToken);
  res.json({ accessToken: await signAccess(user), refreshToken: refresh, user: selfUser(user) });
});

r.post('/logout', requireAuth, (req, res) => {
  const { refreshToken, all } = z.object({ refreshToken: z.string().optional(), all: z.boolean().optional() }).parse(req.body || {});
  if (all) run("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL", req.user.id);
  else if (refreshToken) {
    run("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE token_hash = ? AND user_id = ?",
      crypto.createHash('sha256').update(refreshToken).digest('hex'), req.user.id);
  }
  audit(req, all ? 'auth.logout_all' : 'auth.logout');
  res.json({ ok: true });
});

r.get('/sessions', requireAuth, (req, res) => {
  const rows = one("SELECT COUNT(*) n FROM refresh_tokens WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?", req.user.id, new Date().toISOString());
  res.json({ activeSessions: rows.n });
});

// ---- Two-factor authentication (TOTP: Google Authenticator, 1Password, iCloud Keychain) ----
r.post('/mfa/setup', requireAuth, (req, res) => {
  // A stolen access token must not be able to replace (and so switch off) an active second factor.
  if (req.user.totp_enabled) throw new HttpError(409, 'Two-factor is already on. Turn it off with a code first.', 'MFA_ALREADY_ON');
  const secret = base32(crypto.randomBytes(20));
  run('UPDATE users SET totp_secret_enc = ?, totp_enabled = 0 WHERE id = ?', encryptField(secret), req.user.id);
  const label = encodeURIComponent(`Mishwar:${req.user.email || req.user.name}`);
  res.json({ secret, otpauth: `otpauth://totp/${label}?secret=${secret}&issuer=Mishwar` });
});

r.post('/mfa/enable', requireAuth, (req, res) => {
  const { code } = z.object({ code: z.string() }).parse(req.body);
  const secret = decryptField(req.user.totp_secret_enc);
  if (!secret || !totpVerify(secret, code)) throw new HttpError(400, 'Wrong code', 'MFA_BAD_CODE');
  run('UPDATE users SET totp_enabled = 1 WHERE id = ?', req.user.id);
  audit(req, 'auth.mfa_enabled');
  res.json({ ok: true });
});

r.post('/mfa/disable', requireAuth, (req, res) => {
  const { code } = z.object({ code: z.string() }).parse(req.body);
  if (!req.user.totp_enabled || !totpVerify(decryptField(req.user.totp_secret_enc), code)) throw new HttpError(400, 'Wrong code', 'MFA_BAD_CODE');
  run('UPDATE users SET totp_enabled = 0, totp_secret_enc = NULL WHERE id = ?', req.user.id);
  audit(req, 'auth.mfa_disabled');
  res.json({ ok: true });
});

r.post('/password', requireAuth, (req, res) => {
  const body = z.object({ current: z.string().optional(), next: z.string() }).parse(req.body);
  if (req.user.password_hash && !verifyPassword(body.current || '', req.user.password_hash)) throw new HttpError(400, 'Current password is wrong', 'BAD_CREDENTIALS');
  const problem = passwordProblem(body.next, req.user.email || '');
  if (problem) throw new HttpError(400, problem, 'WEAK_PASSWORD');
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(body.next), req.user.id);
  run("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL", req.user.id);
  audit(req, 'auth.password_changed');
  res.json({ ok: true, signedOutEverywhere: true });
});

export default r;
