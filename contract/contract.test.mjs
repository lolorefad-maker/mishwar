// Black-box contract tests: the same file checks the Node server and the Java server.
//   BASE_URL=http://localhost:4700 node --test contract/contract.test.mjs
// The target must be freshly seeded and running with AUTH_RATE_LIMIT=200 and the assistant offline.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

const base = process.env.BASE_URL || 'http://localhost:4700';
const PW = 'Mishwar@2026';
const run = Date.now().toString(36);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
const H = 36e5; const D = 864e5;
const at = (ms) => new Date(Date.now() + ms).toISOString();

async function api(method, url, { token, body, form, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  let payload = form;
  if (body !== undefined) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(base + url, { method, headers: h, body: payload });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, body: json };
}
const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.body)); return r.body; };
const photos = (n, extra = {}) => {
  const f = new FormData();
  for (let i = 0; i < n; i++) f.append('photos', new Blob([JPEG], { type: 'image/jpeg' }), `p${i}.jpg`);
  for (const [k, v] of Object.entries(extra)) f.append(k, String(v));
  return f;
};
const kycForm = (dob = '1990-01-01', lic = '2012-01-01') => {
  const f = new FormData();
  for (const k of ['idFront', 'idBack', 'license', 'selfie']) f.append(k, new Blob([JPEG], { type: 'image/jpeg' }), `${k}.jpg`);
  f.append('dob', dob); f.append('licenseIssued', lic); f.append('consent', 'true');
  return f;
};
const login = async (email) => ok(await api('POST', '/v1/auth/login', { body: { email, password: PW } })).accessToken;
const join = async (tag, name, extra = {}) => {
  const email = `${tag}.${run}@test.jo`;
  const s = ok(await api('POST', '/v1/auth/register', { body: { name, email, password: 'Strong-pass-2026', acceptTerms: true, ...extra } }), 201);
  return { token: s.accessToken, refresh: s.refreshToken, id: s.user.id, email, name };
};
const verify = async (u) => ok(await api('POST', '/v1/users/me/kyc', { token: u.token, form: kycForm() }));

let admin; let host; let guest;
async function newCar(extra = {}) {
  const c = ok(await api('POST', '/v1/cars', { token: host.token, body: {
    make: 'Toyota', model: 'Corolla', year: 2023, type: 'sedan', transmission: 'automatic', fuel: 'petrol', seats: 5, plate: '12-34567',
    city: 'Amman', lat: 31.95432, lng: 35.88765, priceDay: 30, deposit: 100, extraKmPrice: 0.2,
    extras: [{ key: 'child_seat', price: 5 }, { key: 'camping_kit', price: 4 }], ...extra } }), 201).car;
  ok(await api('POST', `/v1/admin/cars/${c.id}/decision`, { token: admin, body: { approve: true } }));
  return c.id;
}
async function confirmed(carId, start, end, extra = {}, who = guest) {
  const b = ok(await api('POST', '/v1/bookings', { token: who.token, body: { carId, start, end, insurancePlan: 'basic', ...extra } }), 201).booking;
  const c = ok(await api('GET', `/v1/bookings/${b.id}/contract`, { token: who.token }));
  return ok(await api('POST', `/v1/bookings/${b.id}/pay`, { token: who.token, headers: { 'Idempotency-Key': `key-${b.id}` }, body: { signature: who.name, contractHash: c.hash, acceptTerms: true } })).booking;
}
async function finishTrip(id, who, { km = 100, fuelOut = 80, fuelBack = 80 } = {}) {
  ok(await api('POST', `/v1/bookings/${id}/inspection`, { token: who.token, form: photos(4, { phase: 'checkin', odometer: 1000, fuelLevel: fuelOut }) }), 201);
  return ok(await api('POST', `/v1/bookings/${id}/inspection`, { token: who.token, form: photos(4, { phase: 'checkout', odometer: 1000 + km, fuelLevel: fuelBack }) }), 201).booking;
}

before(async () => {
  admin = await login('admin@mishwar.jo');
  host = await join('host', 'Host Person'); await verify(host);
  guest = await join('guest', 'Guest Person'); await verify(guest);
});

test('health, search, car page and approximate location', async () => {
  assert.equal(ok(await api('GET', '/health')).service, 'mishwar');
  const list = ok(await api('GET', `/v1/cars?${new URLSearchParams({ start: at(3 * D), end: at(5 * D), city: 'Amman', sort: 'price_asc' })}`)).items;
  assert.ok(list.length >= 3);
  assert.ok(list.every((c) => c.city === 'Amman' && c.quote.total > 0));
  assert.ok(list.every((c, i) => !i || c.priceDay >= list[i - 1].priceDay), 'sorted by price');
  const id = await newCar();
  const car = ok(await api('GET', `/v1/cars/${id}`)).car;
  assert.equal(car.lat, 31.95); assert.equal(car.lng, 35.89);
  assert.equal(car.extras[0].label.en, 'Child seat');
  assert.ok(!JSON.stringify(car).includes('34567'), 'plate is never public');
  assert.equal((await api('GET', '/v1/cars/00000000-0000-4000-8000-000000000000')).status, 404);
});

test('sessions: rotation, reuse detection, two-factor cannot be replaced silently', async () => {
  const u = await join('sess', 'Session Person');
  const r1 = ok(await api('POST', '/v1/auth/refresh', { body: { refreshToken: u.refresh } }));
  assert.equal((await api('POST', '/v1/auth/refresh', { body: { refreshToken: u.refresh } })).body.code, 'SESSION_REUSED');
  assert.equal((await api('POST', '/v1/auth/refresh', { body: { refreshToken: r1.refreshToken } })).status, 401);
  assert.equal((await api('GET', '/v1/users/me', { token: `${u.token}x` })).status, 401);
  assert.equal((await api('GET', '/v1/users/me')).body.code, 'AUTH_REQUIRED');
  for (let i = 0; i < 5; i++) assert.equal((await api('POST', '/v1/auth/login', { body: { email: u.email, password: 'wrong-pass-1' } })).body.code, 'BAD_CREDENTIALS');
  assert.equal((await api('POST', '/v1/auth/login', { body: { email: u.email, password: 'Strong-pass-2026' } })).body.code, 'LOCKED');

  const { createHmac } = await import('node:crypto');
  const m = await join('mfa', 'Mfa Person');
  const { secret } = ok(await api('POST', '/v1/auth/mfa/setup', { token: m.token }));
  const code = () => {
    let bits = ''; for (const ch of secret) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch).toString(2).padStart(5, '0');
    const key = Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2)));
    const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
    const h = createHmac('sha1', key).update(c).digest(); const o = h[19] & 15;
    return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
  };
  ok(await api('POST', '/v1/auth/mfa/enable', { token: m.token, body: { code: code() } }));
  assert.equal((await api('POST', '/v1/auth/mfa/setup', { token: m.token })).body.code, 'MFA_ALREADY_ON');
  const l = ok(await api('POST', '/v1/auth/login', { body: { email: m.email, password: 'Strong-pass-2026' } }));
  assert.equal(l.mfaRequired, true); assert.equal(l.accessToken, undefined);
  assert.equal((await api('GET', '/v1/users/me', { token: l.mfaToken })).status, 401);
  assert.ok(ok(await api('POST', '/v1/auth/mfa', { body: { mfaToken: l.mfaToken, code: code() } })).accessToken);
});

test('verification rules and image checks', async () => {
  const u = await join('kyc', 'Kyc Person');
  const id = await newCar();
  assert.equal((await api('POST', '/v1/bookings', { token: u.token, body: { carId: id, start: at(2 * D), end: at(3 * D) } })).body.code, 'KYC_REQUIRED');
  assert.equal((await api('POST', '/v1/users/me/kyc', { token: u.token, form: kycForm('2012-01-01') })).body.code, 'UNDERAGE');
  assert.equal((await api('POST', '/v1/users/me/kyc', { token: u.token, form: kycForm('1990-01-01', at(0).slice(0, 10)) })).body.code, 'LICENSE_TOO_NEW');
  const f = new FormData(); f.append('photos', new Blob([Buffer.from('<?php echo 1; ?>aaaaaaaaaa')], { type: 'image/jpeg' }), 'evil.jpg');
  assert.equal((await api('POST', `/v1/cars/${id}/photos`, { token: host.token, form: f })).status, 415);
  assert.equal((await api('POST', `/v1/cars/${id}/photos`, { token: u.token, form: photos(1) })).status, 404, 'not their car');
  const car = ok(await api('POST', `/v1/cars/${id}/photos`, { token: host.token, form: photos(2) })).car;
  assert.equal(car.photos.length, 2);
  assert.equal((await fetch(car.photos[0])).status, 200);
});

test('owner calendar: weekend price, special dates, blocks and trip rules', async () => {
  const id = await newCar({ weekendPrice: 50, minDays: 2, bufferHours: 3 });
  // next Thursday 10:00 UTC, at least 5 days away: Thu 30, Fri 50, Sat 50, Sun 30
  const d = new Date(Date.now() + 5 * D); d.setUTCHours(10, 0, 0, 0); while (d.getUTCDay() !== 4) d.setUTCDate(d.getUTCDate() + 1);
  const start = d.toISOString(); const end = new Date(d.getTime() + 4 * D).toISOString();
  const q = async (body, token) => ok(await api('POST', `/v1/cars/${id}/quote`, { token, body: { insurancePlan: 'basic', ...body } }));
  const one = await q({ start, end });
  assert.equal(one.quote.subtotal, 160); assert.equal(one.quote.serviceFee, 16); assert.equal(one.quote.total, 176);
  assert.equal(one.available, true);

  const thu = start.slice(0, 10);
  ok(await api('PUT', `/v1/cars/${id}/prices`, { token: host.token, body: { dates: [thu], price: 80 } }));
  assert.equal((await q({ start, end })).quote.subtotal, 210);
  ok(await api('PUT', `/v1/cars/${id}/prices`, { token: host.token, body: { dates: [thu], price: null } }));
  assert.equal((await q({ start, end })).quote.subtotal, 160);

  const short = await q({ start, end: new Date(d.getTime() + D).toISOString() });
  assert.equal(short.available, false); assert.match(short.problem, /at least 2/);
  assert.equal((await api('POST', '/v1/bookings', { token: guest.token, body: { carId: id, start, end: new Date(d.getTime() + D).toISOString() } })).body.code, 'TRIP_RULES');

  // block a day that starts two hours after the trip: only trips need the cleaning buffer
  ok(await api('POST', `/v1/cars/${id}/blocks`, { token: host.token, body: { start: at(40 * D), end: at(42 * D) } }), 201);
  assert.equal((await q({ start: at(39 * D), end: at(41 * D) })).available, false);
  const cal = ok(await api('GET', `/v1/cars/${id}/calendar`, { token: host.token }));
  assert.equal(cal.blocks.length, 1);
  ok(await api('DELETE', `/v1/cars/${id}/blocks/${cal.blocks[0].id}`, { token: host.token }));
  assert.equal((await q({ start: at(39 * D), end: at(41 * D) })).available, true);
  assert.equal((await api('GET', `/v1/cars/${id}/calendar`, { token: guest.token })).status, 404);

  await confirmed(id, start, end);
  const back = d.getTime() + 4 * D;
  assert.equal((await q({ start: new Date(back + 2 * H).toISOString(), end: new Date(back + 3 * D).toISOString() })).available, false, 'inside the buffer');
  assert.equal((await q({ start: new Date(back + 4 * H).toISOString(), end: new Date(back + 3 * D).toISOString() })).available, true);

  const patched = ok(await api('PATCH', `/v1/cars/${id}`, { token: host.token, body: { priceDay: 33 } })).car;
  assert.equal(patched.priceDay, 33); assert.equal(patched.minDays, 2, 'other settings are untouched'); assert.equal(patched.weekendPrice, 50);
});

test('extras, promo code, referral credit and points', async () => {
  const id = await newCar();
  const ref = ok(await api('GET', '/v1/users/me/referral', { token: guest.token }));
  const friend = await join('friend', 'Friend Person', { referralCode: ref.code }); await verify(friend);
  assert.equal(ok(await api('GET', '/v1/users/me', { token: friend.token })).user.credit, 5);
  const start = at(3 * H); const end = at(3 * H + 2 * D);
  // flat price days: pin both dates so the weekday does not matter
  const dates = [0, 1, 2].map((i) => new Date(Date.now() + 3 * H + i * D + 3 * H).toISOString().slice(0, 10));
  ok(await api('PUT', `/v1/cars/${id}/prices`, { token: host.token, body: { dates, price: 30 } }));
  const opts = { start, end, insurancePlan: 'basic', extras: ['child_seat', 'camping_kit'], promoCode: 'ahlan20', useCredit: true };
  const q = ok(await api('POST', `/v1/cars/${id}/quote`, { token: friend.token, body: opts })).quote;
  // 60 rent + 6 fee + 5 seat + 8 camping - 12 promo - 5 credit
  assert.equal(q.extrasFee, 13); assert.equal(q.promoDiscount, 12); assert.equal(q.creditUsed, 5); assert.equal(q.total, 62);
  assert.equal((await api('POST', `/v1/cars/${id}/quote`, { token: friend.token, body: { ...opts, promoCode: 'NOPE' } })).body.code, 'BAD_PROMO');

  const b = ok(await api('POST', '/v1/bookings', { token: friend.token, body: { carId: id, ...opts } }), 201).booking;
  assert.equal(b.price.total, 62);
  assert.equal(ok(await api('GET', '/v1/users/me', { token: friend.token })).user.credit, 0);
  ok(await api('POST', `/v1/bookings/${b.id}/cancel`, { token: friend.token, body: {} }));
  assert.equal(ok(await api('GET', '/v1/users/me', { token: friend.token })).user.credit, 5, 'credit comes back when nothing was paid');

  const t = await confirmed(id, start, end, { extras: ['child_seat'], promoCode: 'AHLAN20', useCredit: true }, friend);
  assert.equal((await api('POST', `/v1/cars/${id}/quote`, { token: friend.token, body: opts })).body.code, 'PROMO_USED');
  await finishTrip(t.id, friend);
  assert.equal(ok(await api('GET', '/v1/users/me/referral', { token: guest.token })).credit, 5, 'inviter is rewarded once the friend finishes a trip');
  const sara = await login('guest@mishwar.jo');
  const before = ok(await api('GET', '/v1/users/me', { token: sara })).user;
  const after = ok(await api('POST', '/v1/users/me/points/redeem', { token: sara, body: { points: 200 } })).user;
  assert.equal(after.points, before.points - 200); assert.equal(after.credit, before.credit + 10);
  assert.equal((await api('POST', '/v1/users/me/points/redeem', { token: sara, body: { points: 100000 } })).body.code, 'NOT_ENOUGH_POINTS');
});

test('extend, change and refuse trip changes', async () => {
  const id = await newCar({ weekendPrice: null });
  const start = at(10 * D); const end = at(12 * D);
  const b = await confirmed(id, start, end);
  assert.equal(b.price.total, 66); assert.equal(b.pickup.lat, 31.95432, 'exact spot after confirmation');
  const longer = at(14 * D);
  const p = ok(await api('POST', `/v1/bookings/${b.id}/changes/preview`, { token: guest.token, body: { end: longer } }));
  assert.equal(p.diff, 66); assert.equal(p.newTotal, 132);
  assert.equal((await api('POST', `/v1/bookings/${b.id}/changes`, { token: host.token, body: { end: longer } })).status, 403);
  const c = ok(await api('POST', `/v1/bookings/${b.id}/changes`, { token: guest.token, body: { end: longer } }), 201).booking.changes[0];
  assert.equal((await api('POST', `/v1/bookings/${b.id}/changes`, { token: guest.token, body: { end: longer } })).body.code, 'CHANGE_PENDING');
  const done = ok(await api('POST', `/v1/bookings/${b.id}/changes/${c.id}/respond`, { token: host.token, body: { accept: true } })).booking;
  assert.equal(done.days, 4); assert.equal(done.price.total, 132); assert.equal(done.changes[0].status, 'accepted');
  assert.equal(done.changes[0].amendmentHash.length, 64);
  const contract = ok(await api('GET', `/v1/bookings/${b.id}/contract`, { token: guest.token }));
  assert.equal(contract.hash, b.contractHash, 'the signed text never changes'); assert.equal(contract.amendments.length, 1);
  assert.equal((await api('POST', `/v1/bookings/${b.id}/changes/${c.id}/respond`, { token: host.token, body: { accept: true } })).status, 404);

  const shorter = ok(await api('POST', `/v1/bookings/${b.id}/changes`, { token: guest.token, body: { end } }), 201).booking.changes.find((x) => x.status === 'pending');
  assert.equal(shorter.diff, -66);
  assert.equal(ok(await api('POST', `/v1/bookings/${b.id}/changes/${shorter.id}/respond`, { token: host.token, body: { accept: false } })).booking.days, 4);

  const other = await join('clash', 'Clash Person'); await verify(other);
  await confirmed(id, at(15 * D), at(16 * D), {}, other);
  assert.equal((await api('POST', `/v1/bookings/${b.id}/changes`, { token: guest.token, body: { end: at(15 * D + 5 * H) } })).body.code, 'UNAVAILABLE');
});

test('two payments at the same moment charge once', async () => {
  const id = await newCar();
  const b = ok(await api('POST', '/v1/bookings', { token: guest.token, body: { carId: id, start: at(50 * D), end: at(51 * D), insurancePlan: 'basic' } }), 201).booking;
  const c = ok(await api('GET', `/v1/bookings/${b.id}/contract`, { token: guest.token }));
  const pay = (key) => api('POST', `/v1/bookings/${b.id}/pay`, { token: guest.token, headers: { 'Idempotency-Key': key }, body: { signature: guest.name, contractHash: c.hash, acceptTerms: true } });
  const all = await Promise.all(['a', 'b', 'c', 'd'].map((k) => pay(`${k}-${b.id}`)));
  assert.equal(all.filter((r) => r.status === 200 && !r.body.replay).length, 1, 'only one request pays');
  assert.ok(all.every((r) => r.status === 200 || r.status === 409));
});

test('two renters cannot take the same dates', async () => {
  const id = await newCar();
  const all = await Promise.all(Array.from({ length: 6 }, () => api('POST', '/v1/bookings', { token: guest.token, body: { carId: id, start: at(60 * D), end: at(61 * D) } })));
  assert.deepEqual(all.map((r) => r.status).sort(), [201, 409, 409, 409, 409, 409]);
});

test('additional drivers must be verified and accept', async () => {
  const id = await newCar();
  const b = await confirmed(id, at(20 * D), at(21 * D));
  const d = await join('driver', 'Second Driver');
  assert.equal((await api('POST', `/v1/bookings/${b.id}/drivers`, { token: guest.token, body: { email: d.email } })).body.code, 'DRIVER_NOT_FOUND');
  await verify(d);
  assert.equal(ok(await api('POST', `/v1/bookings/${b.id}/drivers`, { token: guest.token, body: { email: d.email } }), 201).booking.drivers[0].status, 'invited');
  assert.equal((await api('GET', `/v1/bookings/${b.id}`, { token: d.token })).status, 404, 'a driver cannot read the trip');
  ok(await api('POST', `/v1/bookings/${b.id}/drivers/respond`, { token: d.token, body: { accept: true } }));
  assert.equal(ok(await api('GET', `/v1/bookings/${b.id}`, { token: host.token })).booking.drivers[0].status, 'accepted');
});

test('after-trip charges, disputes, payouts and review replies', async () => {
  const id = await newCar({ mileageLimit: 100 });
  const u = await join('trip', 'Trip Person'); await verify(u);
  const b = await confirmed(id, at(4 * H), at(4 * H + D), {}, u);
  await finishTrip(b.id, u, { km: 250, fuelOut: 90, fuelBack: 50 });
  const ch = ok(await api('GET', `/v1/bookings/${b.id}/charges`, { token: host.token }));
  assert.deepEqual(ch.suggestions.map((x) => [x.kind, x.amount]), [['extra_km', 30], ['fuel', 20]]);
  assert.equal((await api('POST', `/v1/bookings/${b.id}/charges`, { token: u.token, body: { kind: 'fuel', amount: 5, note: 'nope' } })).status, 403);
  ok(await api('POST', `/v1/bookings/${b.id}/charges`, { token: host.token, body: ch.suggestions[0] }), 201);
  const two = ok(await api('POST', `/v1/bookings/${b.id}/charges`, { token: host.token, body: ch.suggestions[1] }), 201).booking.charges;
  const km = two.find((x) => x.kind === 'extra_km'); const fuel = two.find((x) => x.kind === 'fuel');
  assert.equal(ok(await api('POST', `/v1/bookings/${b.id}/charges/${km.id}/pay`, { token: u.token, body: {} })).booking.charges.find((x) => x.id === km.id).status, 'paid');
  assert.equal((await api('POST', `/v1/bookings/${b.id}/charges/${km.id}/pay`, { token: u.token, body: {} })).status, 404, 'cannot pay twice');
  ok(await api('POST', `/v1/bookings/${b.id}/charges/${fuel.id}/dispute`, { token: u.token, body: { reason: 'Tank was not full' } }));
  assert.ok(ok(await api('GET', '/v1/admin/charges', { token: admin })).items.some((x) => x.id === fuel.id));
  ok(await api('POST', `/v1/admin/charges/${fuel.id}/resolve`, { token: admin, body: { amount: 10 } }));
  assert.equal(ok(await api('GET', `/v1/bookings/${b.id}`, { token: u.token })).booking.charges.find((x) => x.id === fuel.id).amount, 10);

  assert.equal((await api('PUT', '/v1/users/me/payout-method', { token: host.token, body: { type: 'iban', value: 'JO94CBJO0010000000000131000303' } })).status, 400, 'bad checksum');
  assert.equal(ok(await api('PUT', '/v1/users/me/payout-method', { token: host.token, body: { type: 'iban', value: 'JO94 CBJO 0010 0000 0000 0131 0003 02' } })).method, 'IBAN ••0302');
  const p = ok(await api('GET', '/v1/users/me/payouts', { token: host.token }));
  const mine = p.items.filter((x) => x.bookingId === b.id);
  assert.deepEqual(mine.map((x) => x.amount).sort((x, y) => x - y), [10, 25.5, 30]); // 30 rent minus 15%
  assert.ok(!JSON.stringify(p).includes('CBJO'), 'full IBAN is never returned');

  ok(await api('POST', `/v1/bookings/${b.id}/review`, { token: u.token, body: { rating: 4, scores: { cleanliness: 4, accuracy: 4, communication: 5, punctuality: 5 }, comment: 'Good' } }), 201);
  assert.equal(ok(await api('GET', `/v1/cars/${id}`)).reviews.length, 0, 'hidden until both review');
  ok(await api('POST', `/v1/bookings/${b.id}/review`, { token: host.token, body: { rating: 5, scores: { care: 5, punctuality: 5, communication: 5, rules: 5 } } }), 201);
  const rv = ok(await api('GET', `/v1/cars/${id}`)).reviews[0];
  assert.equal(rv.rating, 4);
  assert.equal((await api('POST', `/v1/bookings/reviews/${rv.id}/reply`, { token: u.token, body: { reply: 'not mine' } })).status, 404);
  ok(await api('POST', `/v1/bookings/reviews/${rv.id}/reply`, { token: host.token, body: { reply: 'Thank you!' } }), 201);
  assert.equal(ok(await api('GET', `/v1/cars/${id}`)).reviews[0].reply, 'Thank you!');

  const st = ok(await api('GET', '/v1/cars/mine/stats', { token: host.token }));
  assert.equal(st.months.length, 6); assert.ok(st.cars.find((c) => c.id === id).net > 0);
});

test('safety: contact masking, reports, blocks, incidents and access control', async () => {
  const id = await newCar({ instantBook: false });
  const b = ok(await api('POST', '/v1/bookings', { token: guest.token, body: { carId: id, start: at(25 * D), end: at(26 * D) } }), 201).booking;
  assert.equal(b.status, 'pending'); assert.equal(b.other.phone, null); assert.equal(b.pickup, null);
  const m = ok(await api('POST', `/v1/bookings/${b.id}/messages`, { token: guest.token, body: { body: 'call me ٠٧٩١٢٣٤٥٦٧ or a@b.com' } }), 201);
  assert.equal(m.filtered, true); assert.ok(!/0791234567|a@b\.com/.test(m.message.body));
  assert.equal(ok(await api('GET', `/v1/bookings/${b.id}/messages`, { token: host.token })).items.length, 1);
  const x = await join('nosy', 'Nosy Person');
  for (const path of ['', '/contract', '/messages', '/charges']) assert.equal((await api('GET', `/v1/bookings/${b.id}${path}`, { token: x.token })).status, 404);
  assert.equal((await api('GET', '/v1/admin/overview', { token: guest.token })).status, 403);
  assert.equal(ok(await api('POST', `/v1/bookings/${b.id}/respond`, { token: host.token, body: { accept: false } })).booking.status, 'declined');
  ok(await api('POST', '/v1/safety/reports', { token: guest.token, body: { targetType: 'car', targetId: id, reason: 'fake_listing' } }), 201);
  ok(await api('PUT', `/v1/safety/blocks/${host.id}`, { token: guest.token }));
  assert.equal((await api('POST', '/v1/bookings', { token: guest.token, body: { carId: id, start: at(25 * D), end: at(26 * D) } })).body.code, 'BLOCKED');
  ok(await api('DELETE', `/v1/safety/blocks/${host.id}`, { token: guest.token }));
  const t = await confirmed(await newCar(), at(30 * D), at(31 * D));
  assert.equal(ok(await api('POST', `/v1/bookings/${t.id}/incident`, { token: guest.token, body: { kind: 'breakdown' } }), 201).emergency.police, '911');
});

test('assistant asks for consent and stays within budget', async () => {
  const say = (content) => api('POST', '/v1/agent/chat', { token: guest.token, body: { messages: [{ role: 'user', content }] } });
  assert.equal((await say('hi')).body.code, 'AI_CONSENT_REQUIRED');
  ok(await api('POST', '/v1/users/me/ai-consent', { token: guest.token, body: { accept: true } }));
  const r = ok(await say('معي 100 دينار ل 2 أيام بعمان'));
  assert.ok(r.cars.length && r.cars.every((c) => c.city === 'Amman'));
  assert.match(ok(await say('شو سياسة الإلغاء؟')).reply, /استرداد/);
});

test('favourites, account deletion and an intact audit chain', async () => {
  const u = await join('bye', 'Bye Person');
  const id = await newCar();
  ok(await api('PUT', `/v1/users/me/favorites/${id}`, { token: u.token }));
  assert.equal(ok(await api('GET', '/v1/users/me/favorites/cars', { token: u.token })).items[0].id, id);
  assert.equal(ok(await api('GET', '/v1/users/me/export', { token: u.token })).profile.email, u.email);
  assert.equal((await api('DELETE', '/v1/users/me', { token: u.token, body: {} })).status, 400);
  ok(await api('DELETE', '/v1/users/me', { token: u.token, body: { confirm: 'DELETE' } }));
  assert.equal((await api('GET', '/v1/users/me', { token: u.token })).status, 401);
  assert.equal((await api('POST', '/v1/auth/login', { body: { email: u.email, password: 'Strong-pass-2026' } })).status, 401);
  assert.equal(ok(await api('GET', '/v1/admin/overview', { token: admin })).auditChain.ok, true);
});
