import { SignJWT, jwtVerify } from 'jose';
import { config } from '../config.js';
import { one, run, id } from '../db.js';
import { randomToken, sha256 } from './crypto.js';
import { audit } from './audit.js';

export class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

export async function signAccess(user, extra = {}) {
  return new SignJWT({ role: user.role, ...extra })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setIssuer('mishwar')
    .setAudience('mishwar-app')
    .setExpirationTime(extra.purpose === 'mfa' ? '5m' : config.accessTtl)
    .sign(config.jwtSecret);
}

export async function verifyAccess(token) {
  const { payload } = await jwtVerify(token, config.jwtSecret, { issuer: 'mishwar', audience: 'mishwar-app', algorithms: ['HS256'] });
  return payload;
}

/** Issue an opaque refresh token. Only its hash is stored; a family ties rotated tokens together. */
export function issueRefresh(userId, device, family = id()) {
  const token = randomToken();
  const expires = new Date(Date.now() + config.refreshTtlDays * 864e5).toISOString();
  run('INSERT INTO refresh_tokens (id,user_id,family,token_hash,device,expires_at) VALUES (?,?,?,?,?,?)',
    id(), userId, family, sha256(token), device?.slice(0, 120) || null, expires);
  return token;
}

/**
 * Rotate a refresh token. Presenting an already-used token means it was stolen:
 * the whole family is revoked and the user must sign in again (reuse detection).
 */
export function rotateRefresh(req, token) {
  const row = one('SELECT * FROM refresh_tokens WHERE token_hash = ?', sha256(token));
  if (!row) throw new HttpError(401, 'Invalid session', 'SESSION_INVALID');
  if (row.revoked_at) {
    run("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE family = ? AND revoked_at IS NULL", row.family);
    audit({ ...req, user: { id: row.user_id } }, 'auth.refresh_reuse_detected', row.family);
    throw new HttpError(401, 'Session ended for your safety. Please sign in again.', 'SESSION_REUSED');
  }
  if (row.expires_at < new Date().toISOString()) throw new HttpError(401, 'Session expired', 'SESSION_EXPIRED');
  run("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE id = ?", row.id);
  const user = one('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL', row.user_id);
  if (!user) throw new HttpError(401, 'Invalid session', 'SESSION_INVALID');
  return { user, refresh: issueRefresh(user.id, row.device, row.family) };
}

export async function requireAuth(req, _res, next) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return next(new HttpError(401, 'Sign in required', 'AUTH_REQUIRED'));
  try {
    const p = await verifyAccess(h.slice(7));
    if (p.purpose) throw new Error('wrong token purpose');
    const user = one('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL', p.sub);
    if (!user) throw new Error('no user');
    req.user = user;
    next();
  } catch {
    next(new HttpError(401, 'Session expired', 'TOKEN_INVALID'));
  }
}

export async function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next();
  return requireAuth(req, res, (err) => next(err?.status === 401 ? undefined : err));
}

export const requireAdmin = (req, _res, next) =>
  req.user?.role === 'admin' ? next() : next(new HttpError(403, 'Admins only', 'FORBIDDEN'));

export const requireVerified = (req, _res, next) =>
  req.user?.kyc_status === 'verified' ? next() : next(new HttpError(403, 'Verify your ID and driving licence first', 'KYC_REQUIRED'));

export function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, name: u.name, bio: u.bio, verified: u.kyc_status === 'verified',
    memberSince: u.created_at?.slice(0, 10),
  };
}

export function selfUser(u) {
  return {
    ...publicUser(u), email: u.email, phone: u.phone, role: u.role, lang: u.lang,
    kycStatus: u.kyc_status, kycNote: u.kyc_note, dob: u.dob, licenseIssued: u.license_issued,
    mfaEnabled: Boolean(u.totp_enabled), points: u.points, credit: u.credit, payoutMethod: u.payout_hint, aiConsent: Boolean(u.ai_consent_at),
    hasPassword: Boolean(u.password_hash), apple: Boolean(u.apple_sub),
  };
}
