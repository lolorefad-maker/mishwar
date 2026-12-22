import { Router } from 'express';
import { z } from 'zod';
import { one, all, run, id } from '../db.js';
import { HttpError, requireAuth, optionalAuth, requireVerified, publicUser } from '../security/auth.js';
import { audit } from '../security/audit.js';
import { encryptField } from '../security/crypto.js';
import { cleanText, hasProfanity } from '../security/moderation.js';
import { upload, storePublic, storePrivate, mediaUrl } from '../services/files.js';
import { quote, tripDays, suggestPrice, hostShare, round, EXTRAS, HOST_COMMISSION, INSURANCE, CANCEL_POLICIES } from '../services/pricing.js';
import { badges, publishDueReviews } from '../services/trust.js';
import { matchAlerts } from './alerts.js';

const r = Router();

export const CITIES = ['Amman', 'Irbid', 'Zarqa', 'Aqaba', 'Salt', 'Madaba', 'Jerash', 'Karak', 'Mafraq', 'Dead Sea'];
export const TYPES = ['economy', 'sedan', 'suv', 'luxury', 'van', 'pickup', 'electric', 'sports'];
export const ACTIVE = "('pending','approved','confirmed','active')";

export function isAvailable(carId, startAt, endAt, ignoreBooking = null) {
  const buffer = (one('SELECT buffer_hours h FROM cars WHERE id = ?', carId)?.h || 0) * 36e5; // cleaning time between trips
  const from = new Date(new Date(startAt).getTime() - buffer).toISOString(); const to = new Date(new Date(endAt).getTime() + buffer).toISOString();
  const clash = one(`SELECT 1 FROM bookings WHERE car_id = ? AND status IN ${ACTIVE} AND start_at < ? AND end_at > ? AND id IS NOT ?`, carId, to, from, ignoreBooking);
  const blocked = one('SELECT 1 FROM car_blocks WHERE car_id = ? AND start_at < ? AND end_at > ?', carId, endAt, startAt);
  return !clash && !blocked;
}

/** The owner's own trip rules. Returns a message when the dates break one, else null. */
export function tripRuleProblem(car, startAt, endAt) {
  const days = tripDays(startAt, endAt);
  if (days < car.min_days) return `This car needs at least ${car.min_days} day(s)`;
  if (days > car.max_days) return `This car can be booked for up to ${car.max_days} days`;
  if (new Date(startAt) - Date.now() < car.notice_hours * 36e5 - 5 * 60e3) return `The owner needs ${car.notice_hours} hour(s) notice`;
  return null;
}

// Strangers see an approximate spot (about 1 km); the exact one unlocks with a confirmed trip.
const approx = (n) => (n == null ? null : Math.round(n * 100) / 100);

export function carOut(req, c, { full = false } = {}) {
  const photos = all('SELECT name FROM car_photos WHERE car_id = ? ORDER BY sort', c.id).map((p) => mediaUrl(req, p.name));
  const host = one('SELECT * FROM users WHERE id = ?', c.host_id);
  const out = {
    id: c.id, make: c.make, model: c.model, year: c.year, type: c.type, transmission: c.transmission,
    fuel: c.fuel, seats: c.seats, color: c.color, city: c.city, area: c.area,
    lat: approx(c.lat), lng: approx(c.lng), priceDay: c.price_day, deposit: c.deposit, instantBook: Boolean(c.instant_book),
    deliveryAvailable: Boolean(c.delivery_available), deliveryFee: c.delivery_fee,
    rating: c.rating_avg, reviews: c.rating_count, trips: c.trips_count, photos, status: c.status,
    host: { ...publicUser(host), badges: badges(c.host_id) },
  };
  if (!full) return out;
  return {
    ...out, mileageLimit: c.mileage_limit, fuelPolicy: c.fuel_policy,
    cancelPolicy: c.cancel_policy, cancelPolicyText: CANCEL_POLICIES[c.cancel_policy],
    features: JSON.parse(c.features), description: c.description, rules: c.rules, mishwarKey: Boolean(c.key_enabled),
    insurancePlans: INSURANCE,
    weekendPrice: c.weekend_price, discountWeek: c.discount_week, discountMonth: c.discount_month,
    minDays: c.min_days, maxDays: c.max_days, noticeHours: c.notice_hours, bufferHours: c.buffer_hours, extraKmPrice: c.extra_km_price,
    extras: JSON.parse(c.extras).map((x) => ({ ...x, per: EXTRAS[x.key].per, label: { ar: EXTRAS[x.key].ar, en: EXTRAS[x.key].en } })),
  };
}

const iso = z.string().datetime({ offset: true });

r.get('/meta', (_req, res) => res.json({ cities: CITIES, types: TYPES, insurance: INSURANCE, cancelPolicies: CANCEL_POLICIES, extras: EXTRAS }));

export function searchCars(q) {
  const where = ["c.status = 'active'", 'c.deleted_at IS NULL'];
  const p = [];
  if (q.city) { where.push('c.city = ?'); p.push(q.city); }
  if (q.type) { where.push('c.type = ?'); p.push(q.type); }
  if (q.transmission) { where.push('c.transmission = ?'); p.push(q.transmission); }
  if (q.seats) { where.push('c.seats >= ?'); p.push(q.seats); }
  if (q.maxPrice) { where.push('c.price_day <= ?'); p.push(q.maxPrice); }
  if (q.minPrice) { where.push('c.price_day >= ?'); p.push(q.minPrice); }
  if (q.instant) where.push('c.instant_book = 1');
  if (q.delivery) where.push('c.delivery_available = 1');
  if (q.hostId) { where.push('c.host_id = ?'); p.push(q.hostId); }
  if (q.excludeHost) { where.push('c.host_id <> ?'); p.push(q.excludeHost); }
  const order = { price_asc: 'c.price_day ASC', price_desc: 'c.price_day DESC', rating: 'c.rating_avg DESC, c.rating_count DESC', newest: 'c.year DESC' }[q.sort] || 'c.rating_avg DESC, c.trips_count DESC';
  let rows = all(`SELECT c.* FROM cars c WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 200`, ...p);
  if (q.start && q.end) rows = rows.filter((c) => !tripRuleProblem(c, q.start, q.end) && isAvailable(c.id, q.start, q.end));
  if (q.totalBudget && q.start && q.end) rows = rows.filter((c) => quote(c, { startAt: q.start, endAt: q.end, insurancePlan: q.insurance || 'standard' }).total <= q.totalBudget);
  return rows.slice(0, q.limit || 50);
}

r.get('/', optionalAuth, (req, res) => {
  publishDueReviews();
  const q = z.object({
    city: z.enum(CITIES).optional(), type: z.enum(TYPES).optional(),
    transmission: z.enum(['automatic', 'manual']).optional(),
    seats: z.coerce.number().int().min(2).max(9).optional(),
    minPrice: z.coerce.number().min(0).optional(), maxPrice: z.coerce.number().min(0).optional(),
    start: iso.optional(), end: iso.optional(),
    instant: z.stringbool().optional(), delivery: z.stringbool().optional(), hostId: z.string().uuid().optional(),
    sort: z.enum(['recommended', 'price_asc', 'price_desc', 'rating', 'newest']).optional(),
  }).parse(req.query);
  if (q.start && q.end && q.end <= q.start) throw new HttpError(400, 'End must be after start');
  const rows = searchCars({ ...q, excludeHost: req.user?.id });
  res.json({ items: rows.map((c) => ({ ...carOut(req, c), quote: q.start && q.end ? quote(c, { startAt: q.start, endAt: q.end }) : null })) });
});

r.get('/mine', requireAuth, (req, res) => {
  const rows = all("SELECT * FROM cars WHERE host_id = ? AND deleted_at IS NULL ORDER BY created_at DESC", req.user.id);
  const sum = (statuses) => {
    const bs = all(`SELECT subtotal, discount, delivery_fee, extras_fee FROM bookings WHERE host_id = ? AND status IN (${statuses})`, req.user.id).map(hostShare);
    return { n: bs.length, gross: round(bs.reduce((t, x) => t + x.gross, 0)), net: round(bs.reduce((t, x) => t + x.net, 0)) };
  };
  const done = sum("'completed'"); const next = sum("'confirmed','active'");
  res.json({
    items: rows.map((c) => carOut(req, c, { full: true })),
    earnings: { completedTrips: done.n, gross: done.gross, net: done.net, upcoming: next.net, commissionRate: HOST_COMMISSION },
  });
});

/** Owner performance: last six months of earnings, occupancy and results per car. */
r.get('/mine/stats', requireAuth, (req, res) => {
  const trips = all("SELECT * FROM bookings WHERE host_id = ? AND status IN ('completed','active')", req.user.id);
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)).toISOString().slice(0, 7));
  const from = Date.now() - 90 * 864e5;
  const bookedDays = (list) => list.reduce((t, b) => t + Math.max(0, Math.min(Date.now(), Date.parse(b.end_at)) - Math.max(from, Date.parse(b.start_at))) / 864e5, 0);
  const cars = all('SELECT id, make, model, rating_avg, created_at FROM cars WHERE host_id = ? AND deleted_at IS NULL', req.user.id);
  const requests = one("SELECT COUNT(*) n, SUM(status IN ('declined','expired')) missed FROM bookings WHERE host_id = ?", req.user.id);
  res.json({
    months: months.map((m) => ({ month: m, net: round(trips.filter((b) => b.end_at.startsWith(m)).reduce((t, b) => t + hostShare(b).net, 0)) })),
    occupancy90: cars.length ? Math.min(1, round(bookedDays(trips) / (cars.length * 90))) : 0,
    acceptance: requests.n ? round(1 - (requests.missed || 0) / requests.n) : 1,
    cars: cars.map((c) => {
      const mine = trips.filter((b) => b.car_id === c.id);
      return { id: c.id, name: `${c.make} ${c.model}`, trips: mine.length, rating: c.rating_avg, net: round(mine.reduce((t, b) => t + hostShare(b).net, 0)), occupancy90: Math.min(1, round(bookedDays(mine) / 90)) };
    }),
  });
});

r.get('/price-suggestion', requireAuth, (req, res) => {
  const q = z.object({ type: z.enum(TYPES), year: z.coerce.number().int(), city: z.enum(CITIES), make: z.string().max(40).optional() }).parse(req.query);
  res.json(suggestPrice(q));
});

r.get('/:id', optionalAuth, (req, res) => {
  publishDueReviews();
  const c = one('SELECT * FROM cars WHERE id = ? AND deleted_at IS NULL', req.params.id);
  if (!c || (c.status !== 'active' && c.host_id !== req.user?.id && req.user?.role !== 'admin')) throw new HttpError(404, 'Car not found');
  const reviews = all(`SELECT r.id, r.rating, r.scores, r.comment, r.created_at, r.reply, r.replied_at, u.name author FROM reviews r JOIN users u ON u.id = r.author_id
    WHERE r.car_id = ? AND r.published_at IS NOT NULL AND r.hidden = 0 ORDER BY r.created_at DESC LIMIT 20`, c.id)
    .map((x) => ({ ...x, scores: JSON.parse(x.scores) }));
  const busy = all(`SELECT start_at, end_at FROM bookings WHERE car_id = ? AND status IN ${ACTIVE} AND end_at > ?
    UNION ALL SELECT start_at, end_at FROM car_blocks WHERE car_id = ? AND end_at > ?`, c.id, new Date().toISOString(), c.id, new Date().toISOString());
  const fav = req.user ? Boolean(one('SELECT 1 FROM favorites WHERE user_id = ? AND car_id = ?', req.user.id, c.id)) : false;
  res.json({ car: carOut(req, c, { full: true }), reviews, busy, favorite: fav });
});

export function findPromo(code, user) {
  if (!code) return null;
  const p = one('SELECT * FROM promos WHERE code = ? AND active = 1', code.trim().toUpperCase());
  if (!p || (p.expires_at && p.expires_at < new Date().toISOString())) throw new HttpError(400, 'This promo code is not valid', 'BAD_PROMO');
  if (user) {
    const live = "status NOT IN ('cancelled','expired','declined')";
    if (one(`SELECT 1 FROM bookings WHERE guest_id = ? AND promo_code = ? AND ${live}`, user.id, p.code)) throw new HttpError(400, 'You already used this code', 'PROMO_USED');
    if (p.first_trip_only && one(`SELECT 1 FROM bookings WHERE guest_id = ? AND ${live}`, user.id)) throw new HttpError(400, 'This code is for the first trip only', 'PROMO_FIRST_TRIP');
  }
  return p;
}

const extraKeys = z.array(z.enum(Object.keys(EXTRAS))).max(10).default([]);
export const tripOptions = {
  insurancePlan: z.enum(['basic', 'standard', 'premium']).default('standard'), delivery: z.boolean().default(false),
  extras: extraKeys, promoCode: z.string().max(30).optional(), useCredit: z.boolean().default(false),
};

r.post('/:id/quote', optionalAuth, (req, res) => {
  const b = z.object({ start: iso, end: iso, ...tripOptions }).parse(req.body);
  const startAt = new Date(b.start).toISOString(); const endAt = new Date(b.end).toISOString();
  if (endAt <= startAt) throw new HttpError(400, 'End must be after start');
  if (Date.parse(endAt) - Date.parse(startAt) > 60 * 864e5) throw new HttpError(400, 'Maximum trip length is 60 days');
  const c = one("SELECT * FROM cars WHERE id = ? AND status = 'active'", req.params.id);
  if (!c) throw new HttpError(404, 'Car not found');
  const promo = findPromo(b.promoCode, req.user);
  const problem = tripRuleProblem(c, startAt, endAt);
  res.json({
    quote: quote(c, { startAt, endAt, insurancePlan: b.insurancePlan, delivery: b.delivery, extras: b.extras, promo, credit: b.useCredit && req.user ? req.user.credit : 0 }),
    available: !problem && isAvailable(c.id, startAt, endAt), problem,
  });
});

// ---------------- Host side ----------------
const carBody = z.object({
  make: z.string().trim().min(2).max(30), model: z.string().trim().min(1).max(40),
  year: z.number().int().min(new Date().getFullYear() - 15).max(new Date().getFullYear() + 1),
  type: z.enum(TYPES), transmission: z.enum(['automatic', 'manual']),
  fuel: z.enum(['petrol', 'diesel', 'hybrid', 'electric']), seats: z.number().int().min(2).max(9),
  color: z.string().max(20).optional(), plate: z.string().trim().min(3).max(15),
  city: z.enum(CITIES), area: z.string().max(60).optional(),
  lat: z.number().min(29).max(33.5).optional(), lng: z.number().min(34.8).max(39.5).optional(),
  priceDay: z.number().min(10).max(1000), deposit: z.number().min(0).max(2000).default(100),
  deliveryAvailable: z.boolean().default(false), deliveryFee: z.number().min(0).max(100).default(0),
  instantBook: z.boolean().default(true), mileageLimit: z.number().int().min(50).max(1000).default(250),
  fuelPolicy: z.enum(['same_level', 'full_to_full', 'prepaid']).default('same_level'),
  cancelPolicy: z.enum(['flexible', 'moderate', 'strict']).default('moderate'),
  features: z.array(z.string().max(30)).max(30).default([]),
  description: z.string().max(1500).optional(), rules: z.string().max(800).optional(),
  weekendPrice: z.number().min(10).max(1500).nullable().optional(),
  discountWeek: z.number().min(0).max(0.5).default(0.1), discountMonth: z.number().min(0).max(0.6).default(0.25),
  minDays: z.number().int().min(1).max(30).default(1), maxDays: z.number().int().min(1).max(60).default(60),
  noticeHours: z.number().int().min(0).max(168).default(1), bufferHours: z.number().int().min(0).max(48).default(0),
  extraKmPrice: z.number().min(0).max(2).default(0.15),
  extras: z.array(z.object({ key: z.enum(Object.keys(EXTRAS)), price: z.number().min(0).max(100) })).max(8).default([]),
});
const COLUMNS = {
  priceDay: 'price_day', deliveryAvailable: 'delivery_available', deliveryFee: 'delivery_fee', instantBook: 'instant_book', mileageLimit: 'mileage_limit',
  fuelPolicy: 'fuel_policy', cancelPolicy: 'cancel_policy', weekendPrice: 'weekend_price', discountWeek: 'discount_week', discountMonth: 'discount_month',
  minDays: 'min_days', maxDays: 'max_days', noticeHours: 'notice_hours', bufferHours: 'buffer_hours', extraKmPrice: 'extra_km_price',
};
function saveFields(carId, fields) {
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    const val = typeof v === 'boolean' ? (v ? 1 : 0) : Array.isArray(v) ? JSON.stringify(v) : (k === 'description' || k === 'rules') ? cleanText(v).body : v;
    run(`UPDATE cars SET ${COLUMNS[k] || k} = ? WHERE id = ?`, val, carId); // column names come from the zod whitelist
  }
}
const HOST_RULES = ['weekendPrice', 'discountWeek', 'discountMonth', 'minDays', 'maxDays', 'noticeHours', 'bufferHours', 'extraKmPrice', 'extras'];

r.post('/', requireAuth, requireVerified, (req, res) => {
  const b = carBody.parse(req.body);
  if (hasProfanity(`${b.description || ''} ${b.rules || ''}`)) throw new HttpError(400, 'Please remove offensive words from the listing', 'PROFANITY');
  const cid = id();
  run(`INSERT INTO cars (id,host_id,make,model,year,type,transmission,fuel,seats,color,plate_enc,city,area,lat,lng,price_day,deposit,
       delivery_available,delivery_fee,instant_book,mileage_limit,fuel_policy,cancel_policy,features,description,rules,status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'pending')`,
  cid, req.user.id, b.make, b.model, b.year, b.type, b.transmission, b.fuel, b.seats, b.color || null, encryptField(b.plate.toUpperCase()),
  b.city, b.area || null, b.lat ?? null, b.lng ?? null, b.priceDay, b.deposit, b.deliveryAvailable ? 1 : 0, b.deliveryFee,
  b.instantBook ? 1 : 0, b.mileageLimit, b.fuelPolicy, b.cancelPolicy, JSON.stringify(b.features),
  cleanText(b.description || '').body || null, cleanText(b.rules || '').body || null);
  saveFields(cid, Object.fromEntries(HOST_RULES.map((k) => [k, b[k]])));
  audit(req, 'car.created', cid);
  res.status(201).json({ car: carOut(req, one('SELECT * FROM cars WHERE id = ?', cid), { full: true }), next: 'Upload photos, registration and insurance. A reviewer approves the listing.' });
});

function ownCar(req) {
  const c = one('SELECT * FROM cars WHERE id = ? AND deleted_at IS NULL', req.params.id);
  if (!c || c.host_id !== req.user.id) throw new HttpError(404, 'Car not found'); // 404, not 403: don't confirm it exists
  return c;
}

r.patch('/:id', requireAuth, (req, res) => {
  const c = ownCar(req);
  const b = carBody.partial().omit({ plate: true }).extend({ status: z.enum(['active', 'paused']).optional() }).parse(req.body);
  for (const k of Object.keys(b)) if (!(k in req.body)) delete b[k]; // defaults are for new listings only
  if (b.status === 'active' && !['active', 'paused'].includes(c.status)) throw new HttpError(409, 'Listing is still under review', 'UNDER_REVIEW');
  if ((b.minDays ?? c.min_days) > (b.maxDays ?? c.max_days)) throw new HttpError(400, 'Minimum days cannot exceed maximum days');
  saveFields(c.id, b);
  if (b.priceDay != null && b.priceDay < c.price_day) matchAlerts(c.id);
  audit(req, 'car.updated', c.id, { fields: Object.keys(b) });
  res.json({ car: carOut(req, one('SELECT * FROM cars WHERE id = ?', c.id), { full: true }) });
});

/** Owner turns Mishwar Key on once a lock box is fitted (simulated in demo mode). */
r.put('/:id/key', requireAuth, (req, res) => {
  const c = ownCar(req);
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  if (!enabled && one("SELECT 1 x FROM bookings WHERE car_id = ? AND status = 'active'", c.id)) throw new HttpError(409, 'A trip is live on this car. Turn the key off after it ends.');
  run('UPDATE cars SET key_enabled = ?, key_locked = 1 WHERE id = ?', enabled ? 1 : 0, c.id);
  audit(req, enabled ? 'car.key_on' : 'car.key_off', c.id);
  res.json({ car: carOut(req, one('SELECT * FROM cars WHERE id = ?', c.id), { full: true }) });
});

r.post('/:id/photos', requireAuth, upload.array('photos', 10), (req, res) => {
  const c = ownCar(req);
  const existing = one('SELECT COUNT(*) n FROM car_photos WHERE car_id = ?', c.id).n;
  if (existing + (req.files?.length || 0) > 15) throw new HttpError(400, 'Maximum 15 photos');
  (req.files || []).forEach((f, i) => run('INSERT INTO car_photos (id,car_id,name,sort) VALUES (?,?,?,?)', id(), c.id, storePublic(f).name, existing + i));
  res.json({ car: carOut(req, c, { full: true }) });
});

r.post('/:id/documents', requireAuth, upload.fields([{ name: 'registration', maxCount: 1 }, { name: 'insurance', maxCount: 1 }]), (req, res) => {
  const c = ownCar(req);
  for (const [field, kind] of [['registration', 'car_registration'], ['insurance', 'car_insurance']]) {
    const f = req.files?.[field]?.[0];
    if (f) { const s = storePrivate(f); run('INSERT INTO kyc_docs (id,user_id,car_id,kind,file_path,sha256,mime) VALUES (?,?,?,?,?,?,?)', id(), req.user.id, c.id, kind, s.name, s.sha256, s.mime); }
  }
  audit(req, 'car.documents_uploaded', c.id);
  res.json({ ok: true });
});

r.post('/:id/blocks', requireAuth, (req, res) => {
  const c = ownCar(req);
  const b = z.object({ start: iso, end: iso }).parse(req.body);
  b.start = new Date(b.start).toISOString(); b.end = new Date(b.end).toISOString();
  if (b.end <= b.start) throw new HttpError(400, 'End must be after start');
  if (!isAvailable(c.id, b.start, b.end)) throw new HttpError(409, 'There is a booking in these dates');
  run('INSERT INTO car_blocks (id,car_id,start_at,end_at) VALUES (?,?,?,?)', id(), c.id, b.start, b.end);
  res.status(201).json({ ok: true });
});

/** Owner calendar: trips, blocked dates and special prices for the next months. */
r.get('/:id/calendar', requireAuth, (req, res) => {
  const c = ownCar(req);
  const now = new Date().toISOString();
  res.json({
    priceDay: c.price_day, weekendPrice: c.weekend_price,
    trips: all(`SELECT b.id, b.start_at startAt, b.end_at endAt, b.status, u.name guest FROM bookings b JOIN users u ON u.id = b.guest_id WHERE b.car_id = ? AND b.status IN ${ACTIVE} AND b.end_at > ? ORDER BY b.start_at`, c.id, now),
    blocks: all('SELECT id, start_at startAt, end_at endAt FROM car_blocks WHERE car_id = ? AND end_at > ? ORDER BY start_at', c.id, now),
    prices: all('SELECT date, price FROM car_prices WHERE car_id = ? AND date >= ? ORDER BY date', c.id, now.slice(0, 10)),
  });
});

r.put('/:id/prices', requireAuth, (req, res) => {
  const c = ownCar(req);
  const b = z.object({ dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(92), price: z.number().min(10).max(1500).nullable() }).parse(req.body);
  for (const d of b.dates) {
    if (b.price == null) run('DELETE FROM car_prices WHERE car_id = ? AND date = ?', c.id, d);
    else run('INSERT INTO car_prices (car_id,date,price) VALUES (?,?,?) ON CONFLICT(car_id,date) DO UPDATE SET price = excluded.price', c.id, d, b.price);
  }
  audit(req, 'car.prices_updated', c.id, { days: b.dates.length, price: b.price });
  res.json({ ok: true });
});

r.delete('/:id/blocks/:blockId', requireAuth, (req, res) => {
  const c = ownCar(req);
  run('DELETE FROM car_blocks WHERE id = ? AND car_id = ?', req.params.blockId, c.id);
  res.json({ ok: true });
});

r.delete('/:id', requireAuth, (req, res) => {
  const c = ownCar(req);
  if (one(`SELECT 1 FROM bookings WHERE car_id = ? AND status IN ${ACTIVE}`, c.id)) throw new HttpError(409, 'This car has upcoming trips', 'ACTIVE_TRIPS');
  run("UPDATE cars SET status = 'deleted', deleted_at = datetime('now') WHERE id = ?", c.id);
  audit(req, 'car.deleted', c.id);
  res.json({ ok: true });
});

export default r;
