import crypto from 'node:crypto';
import { config } from '../config.js';

// ---------- Passwords: scrypt (memory-hard), per-user salt, constant-time compare ----------
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw.normalize('NFKC'), salt, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export function verifyPassword(pw, stored) {
  if (!stored) {
    // burn the same time so attackers can't tell "no such user" from "wrong password"
    crypto.scryptSync('x', 'y', 64, SCRYPT);
    return false;
  }
  const [, n, salt, key] = stored.split('$');
  const got = crypto.scryptSync(pw.normalize('NFKC'), Buffer.from(salt, 'base64'), 64, { ...SCRYPT, N: Number(n) });
  const want = Buffer.from(key, 'base64');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

const COMMON = new Set(['12345678', '123456789', 'password', 'password1', 'qwerty123', '11111111', 'iloveyou', '00000000', 'abcd1234', 'aa123456', '123123123', 'jordan123', 'amman123']);

export function passwordProblem(pw, email = '') {
  if (pw.length < 10) return 'Password must be at least 10 characters';
  if (pw.length > 128) return 'Password is too long';
  if (!/[a-zA-Z؀-ۿ]/.test(pw) || !/\d/.test(pw)) return 'Use letters and numbers';
  if (COMMON.has(pw.toLowerCase())) return 'This password is too common';
  if (email && pw.toLowerCase().includes(email.split('@')[0].toLowerCase())) return 'Password must not contain your email';
  return null;
}

// ---------- Tokens ----------
export const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString('base64url');
export const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

// ---------- Field encryption (AES-256-GCM) for small secrets: plate numbers, TOTP secrets ----------
export function encryptField(plain) {
  if (plain == null) return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', config.masterKey, iv);
  const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return `v1.${iv.toString('base64')}.${c.getAuthTag().toString('base64')}.${ct.toString('base64')}`;
}

export function decryptField(enc) {
  if (!enc) return null;
  const [, iv, tag, ct] = enc.split('.');
  const d = crypto.createDecipheriv('aes-256-gcm', config.masterKey, Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8');
}

// ---------- File encryption: envelope encryption, a fresh data key per file wrapped by the master key ----------
export function encryptFile(buf) {
  const dataKey = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', dataKey, iv);
  const ct = Buffer.concat([c.update(buf), c.final()]);
  const wrapped = encryptField(dataKey.toString('base64'));
  const header = Buffer.from(JSON.stringify({ v: 1, k: wrapped, iv: iv.toString('base64'), t: c.getAuthTag().toString('base64') }));
  const len = Buffer.alloc(4);
  len.writeUInt32BE(header.length);
  return Buffer.concat([len, header, ct]);
}

export function decryptFile(blob) {
  const hl = blob.readUInt32BE(0);
  const h = JSON.parse(blob.subarray(4, 4 + hl).toString());
  const key = Buffer.from(decryptField(h.k), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(h.iv, 'base64'));
  d.setAuthTag(Buffer.from(h.t, 'base64'));
  return Buffer.concat([d.update(blob.subarray(4 + hl)), d.final()]);
}

// ---------- TOTP (RFC 6238) for two-factor authentication ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) {
    val = (val << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function unbase32(s) {
  let bits = 0, val = 0; const out = [];
  for (const ch of s.replace(/=+$/, '').toUpperCase()) {
    val = (val << 5) | B32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
export function totpCode(secret, t = Date.now(), step = 30) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / step)));
  const h = crypto.createHmac('sha1', unbase32(secret)).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
export function totpVerify(secret, code) {
  if (!/^\d{6}$/.test(String(code))) return false;
  return [-1, 0, 1].some((w) => {
    const a = Buffer.from(totpCode(secret, Date.now() + w * 30_000));
    return crypto.timingSafeEqual(a, Buffer.from(String(code)));
  });
}

// ---------- Image sniffing: trust bytes, never the client's mime type ----------
export function sniffImage(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 4, 8) === 'ftyp' && /heic|heix|mif1|hevc/.test(buf.toString('ascii', 8, 12))) return 'image/heic';
  return null;
}
