import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mishwar-live-'));
process.env.DATA_DIR = dir;
process.env.AGENT_MODE = 'offline';
process.env.AUTH_RATE_LIMIT = '60';

let server; let base;
const { app } = await import('../src/index.js');
const { run, one, all, db } = await import('../src/db.js');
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

let host; let guest; let other; let carId;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  host = await register('host@live.jo', 'Host Person');
  guest = await register('guest@live.jo', 'Guest Person');
  other = await register('other@live.jo', 'Other Person');
  for (const u of [host, guest, other]) await api('POST', '/v1/users/me/kyc', { token: u.accessToken, form: kycForm() });
  carId = (await api('POST', '/v1/cars', { token: host.accessToken, body: { make: 'Kia', model: 'Sportage', year: 2023, type: 'suv', transmission: 'automatic', fuel: 'petrol', seats: 5, plate: '22-11111', city: 'Amman', priceDay: 40, deposit: 100 } })).body.car.id;
  run("UPDATE cars SET status = 'active', lat = 31.95, lng = 35.91");
});
after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

/** Book, sign and pay a trip starting in 3 hours; returns the booking. */
async function paidTrip(days = 2) {
  const start = new Date(Date.now() + 3 * 36e5 + Math.random() * 1e3).toISOString();
  run("UPDATE bookings SET status = 'completed' WHERE status IN ('confirmed','active')"); // keep the car free for the next test
  const bk = (await api('POST', '/v1/bookings', { token: guest.accessToken, body: { carId, start, end: new Date(Date.parse(start) + days * 864e5).toISOString() } })).body.booking;
  const contract = (await api('GET', `/v1/bookings/${bk.id}/contract`, { token: guest.accessToken })).body;
  const paid = await api('POST', `/v1/bookings/${bk.id}/pay`, { token: guest.accessToken, headers: { 'Idempotency-Key': `k-${bk.id}` }, body: { signature: 'guest person', contractHash: contract.hash, acceptTerms: true } });
  assert.equal(paid.body.booking.status, 'confirmed');
  return bk;
}
const checkin = (bk) => api('POST', `/v1/bookings/${bk.id}/inspection`, { token: guest.accessToken, form: photos(4, { phase: 'checkin', odometer: 1000, fuelLevel: 80 }) });
const checkout = (bk) => api('POST', `/v1/bookings/${bk.id}/inspection`, { token: guest.accessToken, form: photos(4, { phase: 'checkout', odometer: 1240, fuelLevel: 60 }) });

test('Mishwar Key: only the renter, only during the trip, near the car, every press chained', async () => {
  const bk = await paidTrip();
  const key = (token, body) => api('POST', `/v1/bookings/${bk.id}/key`, { token, body });
  assert.equal((await key(guest.accessToken, { action: 'unlock' })).body.code, 'NO_KEY');
  assert.equal((await api('PUT', `/v1/cars/${carId}/key`, { token: guest.accessToken, body: { enabled: true } })).status, 404, 'only the owner turns it on');
  assert.equal((await api('PUT', `/v1/cars/${carId}/key`, { token: host.accessToken, body: { enabled: true } })).body.car.mishwarKey, true);
  assert.equal((await key(guest.accessToken, { action: 'unlock' })).body.code, 'KEY_NOT_ACTIVE', 'not before pick-up photos');
  await checkin(bk);
  assert.equal((await key(host.accessToken, { action: 'unlock' })).body.code, 'NOT_RENTER');
  assert.equal((await key(other.accessToken, { action: 'unlock' })).status, 404);
  assert.equal((await key(guest.accessToken, { action: 'unlock', lat: 29.53, lng: 35.0 })).body.code, 'TOO_FAR', 'Aqaba is not next to the car');
  const u = await key(guest.accessToken, { action: 'unlock', lat: 31.9505, lng: 35.9102 });
  assert.equal(u.status, 200); assert.equal(u.body.locked, false);
  const l = await key(guest.accessToken, { action: 'lock' });
  assert.equal(l.body.locked, true);
  const ev = all('SELECT * FROM key_events WHERE booking_id = ? ORDER BY created_at, rowid', bk.id);
  assert.equal(ev.length, 2); assert.equal(ev[1].prev_hash, ev[0].hash, 'hash chain');
  assert.equal(l.body.booking.key.events.length, 2);
  assert.equal((await api('PUT', `/v1/cars/${carId}/key`, { token: host.accessToken, body: { enabled: false } })).status, 409, 'cannot pull the key mid-trip');
  await checkout(bk);
  assert.equal((await key(guest.accessToken, { action: 'unlock' })).body.code, 'KEY_NOT_ACTIVE', 'dead after return');
});

test('live trip sharing: renter only, no personal data on the link, ends with the trip', async () => {
  const bk = await paidTrip();
  assert.equal((await api('POST', `/v1/bookings/${bk.id}/share`, { token: host.accessToken })).status, 403);
  await checkin(bk);
  assert.equal((await api('POST', `/v1/bookings/${bk.id}/location`, { token: guest.accessToken, body: { lat: 31.9, lng: 35.9 } })).body.kept, false, 'nothing kept before sharing');
  const sh = await api('POST', `/v1/bookings/${bk.id}/share`, { token: guest.accessToken });
  assert.ok(sh.body.token.length >= 30); assert.ok(sh.body.booking.sharing);
  assert.equal(one('SELECT count(*) n FROM trip_shares WHERE token_hash = ?', sh.body.token).n, 0, 'only a hash is stored');
  assert.equal((await api('POST', `/v1/bookings/${bk.id}/location`, { token: guest.accessToken, body: { lat: 31.8, lng: 35.85, speed: 22 } })).body.kept, true);
  const pub = await api('GET', `/v1/share/${sh.body.token}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.body.renter, 'Guest'); assert.equal(pub.body.last.lat, 31.8);
  const raw = JSON.stringify(pub.body);
  for (const secret of ['guest@live.jo', '22-11111', 'Person']) assert.ok(!raw.includes(secret), `no ${secret} on the public link`);
  assert.equal((await api('GET', '/v1/share/not-a-real-token-at-all-123')).status, 404);
  const page = await fetch(`${base}/t/${sh.body.token}`);
  const html = await page.text();
  assert.equal(page.status, 200); assert.match(html, /رحلة Guest/); assert.match(html, /31\.80000,35\.85000/);
  assert.ok(!html.includes('<script'), 'no scripts on the public page');
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  await checkout(bk);
  assert.equal((await api('GET', `/v1/share/${sh.body.token}`)).status, 404, 'link dies when the trip ends');
  assert.equal((await fetch(`${base}/t/${sh.body.token}`)).status, 404);
  assert.equal(one('SELECT count(*) n FROM trip_locations WHERE booking_id = ?', bk.id).n, 0, 'places are forgotten');
});

test('damage check: after return only, offline gives the numbers, limited per day', async () => {
  const bk = await paidTrip();
  await checkin(bk);
  assert.equal((await api('POST', `/v1/bookings/${bk.id}/damage-check`, { token: guest.accessToken })).status, 409);
  await checkout(bk);
  const d = await api('POST', `/v1/bookings/${bk.id}/damage-check`, { token: host.accessToken });
  assert.equal(d.status, 200);
  assert.equal(d.body.booking.damageCheck.verdict, 'manual');
  assert.equal(d.body.booking.damageCheck.km, 240); assert.equal(d.body.booking.damageCheck.fuel, -20);
  assert.equal((await api('POST', `/v1/bookings/${bk.id}/damage-check`, { token: other.accessToken })).status, 404);
  await api('POST', `/v1/bookings/${bk.id}/damage-check`, { token: guest.accessToken });
  await api('POST', `/v1/bookings/${bk.id}/damage-check`, { token: guest.accessToken });
  assert.equal((await api('POST', `/v1/bookings/${bk.id}/damage-check`, { token: guest.accessToken })).body.code, 'CHECK_LIMIT');
});

test('price alerts: told once when a matching car gets cheaper, never about your own car', async () => {
  assert.equal((await api('POST', '/v1/alerts', { token: guest.accessToken, body: {} })).status, 400);
  const a = await api('POST', '/v1/alerts', { token: guest.accessToken, body: { city: 'Amman', type: 'suv', maxDay: 35 } });
  assert.equal(a.status, 201);
  await api('POST', '/v1/alerts', { token: host.accessToken, body: { city: 'Amman', maxDay: 35 } });
  const count = (u) => one("SELECT count(*) n FROM notifications WHERE user_id = (SELECT id FROM users WHERE email = ?) AND title LIKE '%Price alert%'", u).n;
  await api('PATCH', `/v1/cars/${carId}`, { token: host.accessToken, body: { priceDay: 38 } });
  assert.equal(count('guest@live.jo'), 0, 'still above the limit');
  await api('PATCH', `/v1/cars/${carId}`, { token: host.accessToken, body: { priceDay: 33 } });
  assert.equal(count('guest@live.jo'), 1);
  assert.equal(count('host@live.jo'), 0, 'not about your own car');
  run('UPDATE cars SET price_day = 40 WHERE id = ?', carId);
  await api('PATCH', `/v1/cars/${carId}`, { token: host.accessToken, body: { priceDay: 33 } });
  assert.equal(count('guest@live.jo'), 1, 'same car and price only once');
  assert.equal((await api('DELETE', `/v1/alerts/${a.body.alert.id}`, { token: other.accessToken })).status, 404);
  assert.equal((await api('DELETE', `/v1/alerts/${a.body.alert.id}`, { token: guest.accessToken })).status, 200);
  for (let i = 0; i < 10; i++) await api('POST', '/v1/alerts', { token: other.accessToken, body: { maxDay: 10 + i } });
  assert.equal((await api('POST', '/v1/alerts', { token: other.accessToken, body: { maxDay: 99 } })).body.code, 'ALERT_LIMIT');
});

test('assistant plans a road trip, offers a ready booking, compares, remembers and forgets', async () => {
  await api('POST', '/v1/users/me/ai-consent', { token: guest.accessToken, body: { accept: true } });
  await api('POST', '/v1/users/me/ai-consent', { token: host.accessToken, body: { accept: true } });
  run("UPDATE bookings SET status = 'completed' WHERE status IN ('confirmed','active','approved','pending')");
  const chat = (token, content) => api('POST', '/v1/agent/chat', { token, body: { messages: [{ role: 'user', content }] } });
  const t = await chat(guest.accessToken, 'رحلة للبترا يومين');
  assert.equal(t.status, 200);
  assert.ok(t.body.plan.km > 300, 'round trip distance');
  assert.equal(t.body.offers.length, 1);
  assert.ok(t.body.offers[0].total > 0 && t.body.offers[0].car.id === carId);
  assert.equal((await chat(host.accessToken, 'رحلة للبترا يومين')).body.offers.length, 0, 'never offers your own car');
  const m = await chat(guest.accessToken, 'تذكر احنا 6 أشخاص');
  assert.equal(m.body.remembered, true);
  assert.equal((await api('GET', '/v1/agent/status', { token: guest.accessToken })).body.memory.family_size, 6);
  assert.equal((await api('DELETE', '/v1/agent/memory', { token: guest.accessToken })).body.memory.family_size, undefined);
  assert.equal(one("SELECT agent_memory FROM users WHERE email = 'guest@live.jo'").agent_memory, null);
});
