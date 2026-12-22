import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mishwar-test-'));
process.env.DATA_DIR = dir;
process.env.AGENT_MODE = 'offline';
process.env.AUTH_RATE_LIMIT = '60';

let server; let base;
const { app } = await import('../src/index.js');
const { run, one, db } = await import('../src/db.js');
const { hashPassword, encryptField, decryptField, encryptFile, decryptFile, totpCode, base32 } = await import('../src/security/crypto.js');
const { verifyAuditChain } = await import('../src/security/audit.js');

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);

async function api(method, url, { token, body, form, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(base + url, { method, headers: h, body: payload });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const photos = (n, extra = {}) => {
  const f = new FormData();
  for (let i = 0; i < n; i++) f.append('photos', new Blob([JPEG], { type: 'image/jpeg' }), `p${i}.jpg`);
  for (const [k, v] of Object.entries(extra)) f.append(k, String(v));
  return f;
};
const kycForm = (dob = '1995-01-01', lic = '2015-01-01') => {
  const f = new FormData();
  for (const k of ['idFront', 'idBack', 'license', 'selfie']) f.append(k, new Blob([JPEG], { type: 'image/jpeg' }), `${k}.jpg`);
  f.append('dob', dob); f.append('licenseIssued', lic); f.append('consent', 'true');
  return f;
};
const register = async (email, name = 'Test User') => (await api('POST', '/v1/auth/register', { body: { name, email, password: 'Strong-pass-2026', acceptTerms: true } })).body;

let host; let guest; let carId; let pendingCarId;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  host = await register('host@test.jo', 'Host Person');
  await api('POST', '/v1/users/me/kyc', { token: host.accessToken, form: kycForm() });
  const car = await api('POST', '/v1/cars', { token: host.accessToken, body: { make: 'Toyota', model: 'Corolla', year: 2022, type: 'sedan', transmission: 'automatic', fuel: 'petrol', seats: 5, plate: '12-34567', city: 'Amman', priceDay: 30, deposit: 100 } });
  carId = car.body.car.id;
  const car2 = await api('POST', '/v1/cars', { token: host.accessToken, body: { make: 'BMW', model: 'X5', year: 2023, type: 'luxury', transmission: 'automatic', fuel: 'petrol', seats: 5, plate: '12-99999', city: 'Amman', priceDay: 90, instantBook: false } });
  pendingCarId = car2.body.car.id;
  run("UPDATE cars SET status = 'active'"); // admin approval
});
after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('weak and common passwords are rejected', async () => {
  const r = await api('POST', '/v1/auth/register', { body: { name: 'A B', email: 'weak@test.jo', password: '12345678', acceptTerms: true } });
  assert.equal(r.status, 400);
  const r2 = await api('POST', '/v1/auth/register', { body: { name: 'A B', email: 'weak@test.jo', password: 'Strong-pass-2026' } });
  assert.equal(r2.status, 400, 'terms must be accepted');
});

test('login lockout after 5 wrong passwords, same error for unknown email', async () => {
  await register('lock@test.jo');
  for (let i = 0; i < 5; i++) assert.equal((await api('POST', '/v1/auth/login', { body: { email: 'lock@test.jo', password: 'wrong-wrong-1' } })).status, 401);
  const locked = await api('POST', '/v1/auth/login', { body: { email: 'lock@test.jo', password: 'Strong-pass-2026' } });
  assert.equal(locked.status, 429);
  const unknown = await api('POST', '/v1/auth/login', { body: { email: 'nobody@test.jo', password: 'whatever-123' } });
  assert.equal(unknown.body.code, 'BAD_CREDENTIALS');
});

test('refresh tokens rotate and reuse revokes the whole session family', async () => {
  const s = await register('rot@test.jo');
  const r1 = await api('POST', '/v1/auth/refresh', { body: { refreshToken: s.refreshToken } });
  assert.equal(r1.status, 200);
  const reuse = await api('POST', '/v1/auth/refresh', { body: { refreshToken: s.refreshToken } });
  assert.equal(reuse.body.code, 'SESSION_REUSED');
  const r2 = await api('POST', '/v1/auth/refresh', { body: { refreshToken: r1.body.refreshToken } });
  assert.equal(r2.status, 401, 'the newer token is revoked too');
});

test('two-factor login', async () => {
  const s = await register('mfa@test.jo');
  const setup = await api('POST', '/v1/auth/mfa/setup', { token: s.accessToken });
  await api('POST', '/v1/auth/mfa/enable', { token: s.accessToken, body: { code: totpCode(setup.body.secret) } });
  const l = await api('POST', '/v1/auth/login', { body: { email: 'mfa@test.jo', password: 'Strong-pass-2026' } });
  assert.equal(l.body.mfaRequired, true);
  assert.equal(l.body.accessToken, undefined);
  assert.equal((await api('POST', '/v1/auth/mfa', { body: { mfaToken: l.body.mfaToken, code: '000000' } })).status, 401);
  const ok = await api('POST', '/v1/auth/mfa', { body: { mfaToken: l.body.mfaToken, code: totpCode(setup.body.secret) } });
  assert.ok(ok.body.accessToken);
  // an MFA token must not work as an access token
  assert.equal((await api('GET', '/v1/users/me', { token: l.body.mfaToken })).status, 401);
});

test('booking needs verified ID; under-21 and new licences are refused', async () => {
  guest = await register('guest@test.jo', 'Guest Person');
  const start = new Date(Date.now() + 2 * 864e5).toISOString(); const end = new Date(Date.now() + 4 * 864e5).toISOString();
  const r = await api('POST', '/v1/bookings', { token: guest.accessToken, body: { carId, start, end } });
  assert.equal(r.body.code, 'KYC_REQUIRED');
  assert.equal((await api('POST', '/v1/users/me/kyc', { token: guest.accessToken, form: kycForm('2010-01-01') })).body.code, 'UNDERAGE');
  assert.equal((await api('POST', '/v1/users/me/kyc', { token: guest.accessToken, form: kycForm('1995-01-01', new Date().toISOString().slice(0, 10)) })).body.code, 'LICENSE_TOO_NEW');
  const ok = await api('POST', '/v1/users/me/kyc', { token: guest.accessToken, form: kycForm() });
  assert.equal(ok.body.kycStatus, 'verified');
  // identity images are deleted after the decision, only hashes remain
  assert.equal(fs.readdirSync(path.join(dir, 'private')).length, 0);
});

test('non-image uploads are rejected by content, not by name', async () => {
  const f = new FormData();
  f.append('photos', new Blob([Buffer.from('<?php echo 1; ?>')], { type: 'image/jpeg' }), 'evil.jpg');
  const r = await api('POST', `/v1/cars/${carId}/photos`, { token: host.accessToken, form: f });
  assert.equal(r.status, 415);
});

test('full trip: book, sign + pay idempotently, no double booking, inspections, double-blind reviews', async () => {
  const start = new Date(Date.now() + 3 * 36e5).toISOString(); const end = new Date(Date.now() + 3 * 36e5 + 3 * 864e5).toISOString();
  const b = await api('POST', '/v1/bookings', { token: guest.accessToken, body: { carId, start, end, insurancePlan: 'premium' } });
  assert.equal(b.status, 201);
  const bk = b.body.booking;
  assert.equal(bk.status, 'approved'); // instant book
  assert.equal(bk.price.total, 30 * 3 + 9 + 36);

  const other = await register('other@test.jo', 'Other Person');
  await api('POST', '/v1/users/me/kyc', { token: other.accessToken, form: kycForm() });
  assert.equal((await api('POST', '/v1/bookings', { token: other.accessToken, body: { carId, start, end } })).body.code, 'UNAVAILABLE');
  assert.equal((await api('GET', `/v1/bookings/${bk.id}`, { token: other.accessToken })).status, 404, 'no IDOR');

  const contract = (await api('GET', `/v1/bookings/${bk.id}/contract`, { token: guest.accessToken })).body;
  const badSig = await api('POST', `/v1/bookings/${bk.id}/pay`, { token: guest.accessToken, headers: { 'Idempotency-Key': 'key-12345678' }, body: { signature: 'Someone Else', contractHash: contract.hash, acceptTerms: true } });
  assert.equal(badSig.body.code, 'BAD_SIGNATURE');
  const pay = { token: guest.accessToken, headers: { 'Idempotency-Key': 'key-12345678' }, body: { signature: 'guest person', contractHash: contract.hash, acceptTerms: true } };
  assert.equal((await api('POST', `/v1/bookings/${bk.id}/pay`, pay)).body.booking.status, 'confirmed');
  assert.equal((await api('POST', `/v1/bookings/${bk.id}/pay`, pay)).body.replay, true);
  assert.equal(one("SELECT COUNT(*) n FROM payments WHERE booking_id = ? AND kind = 'charge'", bk.id).n, 1);

  assert.equal((await api('POST', `/v1/bookings/${bk.id}/inspection`, { token: guest.accessToken, form: photos(2, { phase: 'checkin', odometer: 1000, fuelLevel: 80 }) })).body.code, 'NEED_PHOTOS');
  const ci = await api('POST', `/v1/bookings/${bk.id}/inspection`, { token: guest.accessToken, form: photos(4, { phase: 'checkin', odometer: 1000, fuelLevel: 80 }) });
  assert.equal(ci.body.booking.status, 'active');
  assert.equal((await api('POST', `/v1/bookings/${bk.id}/inspection`, { token: guest.accessToken, form: photos(4, { phase: 'checkout', odometer: 900, fuelLevel: 80 }) })).status, 400);
  const co = await api('POST', `/v1/bookings/${bk.id}/inspection`, { token: guest.accessToken, form: photos(4, { phase: 'checkout', odometer: 1300, fuelLevel: 80 }) });
  assert.equal(co.body.booking.status, 'completed');
  assert.notEqual(co.body.chainHash, ci.body.chainHash);

  const r1 = await api('POST', `/v1/bookings/${bk.id}/review`, { token: guest.accessToken, body: { rating: 5, scores: { cleanliness: 5, accuracy: 5, communication: 5, punctuality: 5 }, comment: 'Great car' } });
  assert.equal(r1.body.published, false, 'hidden until the other side reviews');
  const r2 = await api('POST', `/v1/bookings/${bk.id}/review`, { token: host.accessToken, body: { rating: 5, scores: { care: 5, punctuality: 5, communication: 5, rules: 5 } } });
  assert.equal(r2.body.published, true);
  const car = await api('GET', `/v1/cars/${carId}`);
  assert.equal(car.body.car.rating, 5);
  const me = await api('GET', '/v1/users/me', { token: guest.accessToken });
  assert.ok(me.body.user.points >= 135, 'loyalty points');
});

test('contact details are hidden in chat before a trip is confirmed', async () => {
  const start = new Date(Date.now() + 10 * 864e5).toISOString(); const end = new Date(Date.now() + 11 * 864e5).toISOString();
  const b = await api('POST', '/v1/bookings', { token: guest.accessToken, body: { carId: pendingCarId, start, end } });
  assert.equal(b.body.booking.status, 'pending'); // luxury car: owner approval
  const m = await api('POST', `/v1/bookings/${b.body.booking.id}/messages`, { token: guest.accessToken, body: { body: 'call me 0791234567 or wa.me/962791234567' } });
  assert.equal(m.body.filtered, true);
  assert.ok(!m.body.message.body.includes('0791234567'));
});

test('report and block', async () => {
  assert.equal((await api('POST', '/v1/safety/reports', { token: guest.accessToken, body: { targetType: 'user', targetId: host.user.id, reason: 'spam' } })).status, 201);
  assert.equal((await api('PUT', `/v1/safety/blocks/${host.user.id}`, { token: guest.accessToken })).status, 200);
  const start = new Date(Date.now() + 20 * 864e5).toISOString(); const end = new Date(Date.now() + 21 * 864e5).toISOString();
  assert.equal((await api('POST', '/v1/bookings', { token: guest.accessToken, body: { carId, start, end } })).body.code, 'BLOCKED');
  await api('DELETE', `/v1/safety/blocks/${host.user.id}`, { token: guest.accessToken });
});

test('assistant needs consent, then answers with real cars within budget', async () => {
  assert.equal((await api('POST', '/v1/agent/chat', { token: guest.accessToken, body: { messages: [{ role: 'user', content: 'hi' }] } })).body.code, 'AI_CONSENT_REQUIRED');
  await api('POST', '/v1/users/me/ai-consent', { token: guest.accessToken, body: { accept: true } });
  const r = await api('POST', '/v1/agent/chat', { token: guest.accessToken, body: { messages: [{ role: 'user', content: 'بدي سيارة بعمان لمدة 2 يوم وميزانيتي 100 دينار' }] } });
  assert.equal(r.status, 200);
  assert.ok(r.body.reply.length > 10);
  for (const c of r.body.cars) assert.equal(c.city, 'Amman');
  const p = await api('POST', '/v1/agent/chat', { token: guest.accessToken, body: { messages: [{ role: 'user', content: 'شو سياسة الإلغاء؟' }] } });
  assert.match(p.body.reply, /استرداد/);
});

test('admin endpoints are closed to normal users', async () => {
  assert.equal((await api('GET', '/v1/admin/overview', { token: guest.accessToken })).status, 403);
});

test('field and file encryption round-trip; audit chain detects tampering', () => {
  const enc = encryptField('12-34567');
  assert.notEqual(enc, '12-34567');
  assert.equal(decryptField(enc), '12-34567');
  assert.ok(!one('SELECT plate_enc FROM cars WHERE id = ?', carId).plate_enc.includes('34567'));
  assert.deepEqual(decryptFile(encryptFile(JPEG)), JPEG);
  assert.equal(verifyAuditChain().ok, true);
  run("UPDATE audit_log SET action = 'tampered' WHERE seq = 2");
  assert.equal(verifyAuditChain().ok, false);
  assert.ok(base32(Buffer.from('x')) && hashPassword('a-strong-pw-1').startsWith('scrypt$'));
});

test('account deletion erases personal data and blocks sign-in', async () => {
  const s = await register('bye@test.jo', 'Bye Person');
  assert.equal((await api('DELETE', '/v1/users/me', { token: s.accessToken, body: { confirm: 'DELETE' } })).status, 200);
  assert.equal((await api('POST', '/v1/auth/login', { body: { email: 'bye@test.jo', password: 'Strong-pass-2026' } })).status, 401);
  const row = one('SELECT email, name, password_hash FROM users WHERE id = ?', s.user.id);
  assert.deepEqual({ ...row }, { email: null, name: 'Deleted user', password_hash: null });
});

test('credential endpoints are rate limited', async () => {
  let last;
  for (let i = 0; i < 65; i++) last = await api('POST', '/v1/auth/login', { body: { email: 'nobody@test.jo', password: 'x' } });
  assert.equal(last.status, 429);
  assert.equal(last.body.code, 'RATE_LIMITED');
});

