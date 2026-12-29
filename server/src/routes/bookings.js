import { Router } from 'express';
import { z } from 'zod';
import { one, all, run, id, tx, notify } from '../db.js';
import { config } from '../config.js';
import { HttpError, requireAuth, requireVerified, publicUser } from '../security/auth.js';
import { audit } from '../security/audit.js';
import { sha256 } from '../security/crypto.js';
import { cleanText } from '../security/moderation.js';
import { upload, storePublic, mediaUrl } from '../services/files.js';
import { quote, refundFor, hostShare, round, EXTRAS, INSURANCE, CANCEL_POLICIES } from '../services/pricing.js';
import { exclusive, chargeBooking, refundBooking, releaseDeposit, schedulePayout, sendDuePayouts } from '../services/payments.js';
import { riskScore, isBlocked, publishDueReviews } from '../services/trust.js';
import { isAvailable, carOut, tripRuleProblem, tripOptions, findPromo } from './cars.js';
import { registerTripExtras, hasUnlimitedKm, changeOut, chargeOut } from './trip-extras.js';
import { registerLive, liveOut, endLive } from './live.js';

const r = Router();
r.use(requireAuth);

const iso = z.string().datetime({ offset: true });
const CONTACT_OK = ['confirmed', 'active', 'completed'];

/** Give back Mishwar credit used on a trip that will not happen. Call once, right after the status changes. */
function returnCredit(b) {
  if (b.credit_used > 0) run('UPDATE users SET credit = credit + ? WHERE id = ?', b.credit_used, b.guest_id);
}

/** Housekeeping: expire stale requests and release deposits once the claim window passes. */
export async function sweep() {
  const stale = all(`SELECT * FROM bookings WHERE (status = 'pending' AND created_at < datetime('now','-24 hours'))
                     OR (status = 'approved' AND datetime(approved_at) < datetime('now','-3 hours'))`);
  for (const b of stale) {
    if (!run("UPDATE bookings SET status = 'expired' WHERE id = ? AND status = ?", b.id, b.status).changes) continue;
    returnCredit(b);
    notify(b.guest_id, 'انتهت صلاحية الطلب / Request expired', 'The request expired before it was confirmed.', { bookingId: b.id });
  }
  run("UPDATE trip_changes SET status = 'expired' WHERE status = 'pending' AND created_at < datetime('now','-24 hours')");
  await sendDuePayouts();
  const due = all(`SELECT b.* FROM bookings b WHERE b.status = 'completed'
                   AND datetime(b.completed_at) < datetime('now','-${config.rules.depositReleaseHours} hours')
                   AND EXISTS (SELECT 1 FROM payments p WHERE p.booking_id = b.id AND p.kind = 'deposit_hold' AND p.status = 'held')
                   AND NOT EXISTS (SELECT 1 FROM claims c WHERE c.booking_id = b.id AND c.status = 'open')`);
  for (const b of due) {
    await releaseDeposit(b);
    notify(b.guest_id, 'تم إرجاع التأمين / Deposit released', `Your ${b.deposit} JOD deposit hold was released.`, { bookingId: b.id });
  }
}

function load(req) {
  const b = one('SELECT * FROM bookings WHERE id = ?', req.params.id);
  if (!b || (b.guest_id !== req.user.id && b.host_id !== req.user.id && req.user.role !== 'admin')) throw new HttpError(404, 'Trip not found');
  return b;
}
const roleIn = (req, b) => (b.guest_id === req.user.id ? 'guest' : b.host_id === req.user.id ? 'host' : 'admin');

function contractText(b, car, guest, host) {
  return [
    'MISHWAR PEER-TO-PEER VEHICLE RENTAL AGREEMENT / عقد تأجير مركبة بين أفراد — مشوار',
    `Booking: ${b.id}`,
    `Owner/المالك: ${host.name}  —  Renter/المستأجر: ${guest.name}`,
    `Vehicle/المركبة: ${car.make} ${car.model} ${car.year} (${car.city})`,
    `Period/المدة: ${b.start_at} → ${b.end_at} (${b.days} day/s)`,
    `Total/المجموع: ${b.total} JOD  ·  Security deposit hold/التأمين المسترد: ${b.deposit} JOD`,
    `Protection plan/الحماية: ${b.insurance_plan} (deductible ${INSURANCE[b.insurance_plan].deductible} JOD)`,
    b.extras !== '[]' ? `Extras/إضافات: ${JSON.parse(b.extras).map((x) => EXTRAS[x.key].en).join(', ')}` : '',
    `Mileage limit/حد الكيلومترات: ${hasUnlimitedKm(b) ? 'unlimited/مفتوح' : `${car.mileage_limit} km/day, then ${car.extra_km_price} JOD/km`} · Fuel/الوقود: ${car.fuel_policy}`,
    `Cancellation/الإلغاء: ${CANCEL_POLICIES[b.cancel_policy].en}`,
    '1. Only the verified renter and verified additional drivers added in the app may drive. 2. No smoking, racing, towing or off-road use. 3. Traffic fines during the trip are the renter\'s responsibility.',
    '4. Both parties record the car with photos at pick-up and return in the app; these photos are the reference for any damage claim.',
    '5. Damage claims must be opened within 48 hours of return. 6. Leaving Jordan with the vehicle is prohibited.',
    car.rules ? `Owner rules/شروط المالك: ${car.rules}` : '',
  ].filter(Boolean).join('\n');
}

function bookingOut(req, b) {
  const car = one('SELECT * FROM cars WHERE id = ?', b.car_id);
  const other = one('SELECT * FROM users WHERE id = ?', roleIn(req, b) === 'guest' ? b.host_id : b.guest_id);
  const inspections = all('SELECT phase, by_user, odometer, fuel_level, notes, photos, created_at, chain_hash FROM inspections WHERE booking_id = ? ORDER BY created_at', b.id)
    .map((i) => ({ ...i, photos: JSON.parse(i.photos).map((p) => ({ url: mediaUrl(req, p.name), sha256: p.sha256 })) }));
  const myReview = one('SELECT rating FROM reviews WHERE booking_id = ? AND author_id = ?', b.id, req.user.id);
  const showContacts = CONTACT_OK.includes(b.status);
  return {
    id: b.id, role: roleIn(req, b), status: b.status, startAt: b.start_at, endAt: b.end_at, days: b.days,
    price: { priceDay: b.price_day, subtotal: b.subtotal, discount: b.discount, serviceFee: b.service_fee, insurancePlan: b.insurance_plan, insuranceFee: b.insurance_fee, deliveryFee: b.delivery_fee, extras: JSON.parse(b.extras).map((x) => ({ ...x, label: { ar: EXTRAS[x.key].ar, en: EXTRAS[x.key].en } })), extrasFee: b.extras_fee, promoCode: b.promo_code, promoDiscount: b.promo_discount, creditUsed: b.credit_used, total: b.total, deposit: b.deposit },
    hostEarns: roleIn(req, b) === 'host' ? hostShare(b).net : undefined,
    pickup: showContacts && car.lat != null ? { lat: car.lat, lng: car.lng } : null, // exact spot, only once confirmed
    deliveryAddress: b.delivery_address, cancelPolicy: b.cancel_policy, refundAmount: b.refund_amount,
    contractSigned: Boolean(b.guest_signed_at && b.host_signed_at), contractHash: b.contract_hash,
    car: carOut(req, car),
    other: { ...publicUser(other), phone: showContacts ? other.phone : null },
    drivers: all('SELECT u.id, u.name, d.status FROM booking_drivers d JOIN users u ON u.id = d.user_id WHERE d.booking_id = ?', b.id),
    changes: all('SELECT * FROM trip_changes WHERE booking_id = ? ORDER BY created_at DESC', b.id).map(changeOut),
    charges: all('SELECT * FROM trip_charges WHERE booking_id = ? ORDER BY created_at', b.id).map(chargeOut),
    inspections, reviewed: Boolean(myReview),
    canReview: b.status === 'completed' && !myReview && new Date(b.end_at) > new Date(Date.now() - config.rules.reviewWindowDays * 864e5),
    risk: roleIn(req, b) === 'host' ? { score: b.risk_score, flags: JSON.parse(b.risk_flags) } : undefined,
    createdAt: b.created_at,
    ...liveOut(req, b),
  };
}

r.get('/', async (req, res) => {
  await sweep();
  const as = z.enum(['guest', 'host']).default('guest').parse(req.query.as);
  const rows = all(`SELECT * FROM bookings WHERE ${as === 'host' ? 'host_id' : 'guest_id'} = ? ORDER BY start_at DESC LIMIT 100`, req.user.id);
  res.json({ items: rows.map((b) => bookingOut(req, b)) });
});

r.get('/:id', (req, res) => res.json({ booking: bookingOut(req, load(req)) }));

r.post('/', requireVerified, (req, res) => {
  const b = z.object({
    carId: z.string().uuid(), start: iso, end: iso,
    ...tripOptions, deliveryAddress: z.string().max(200).optional(),
    message: z.string().max(600).optional(),
  }).parse(req.body);
  const start = new Date(b.start); const end = new Date(b.end);
  if (start < new Date(Date.now() - 5 * 60e3)) throw new HttpError(400, 'Start time is in the past');
  if (end <= start) throw new HttpError(400, 'End must be after start');
  if ((end - start) / 864e5 > 60) throw new HttpError(400, 'Maximum trip length is 60 days');
  const car = one("SELECT * FROM cars WHERE id = ? AND status = 'active'", b.carId);
  if (!car) throw new HttpError(404, 'Car not found');
  if (car.host_id === req.user.id) throw new HttpError(400, 'You cannot book your own car');
  if (isBlocked(req.user.id, car.host_id)) throw new HttpError(403, 'This booking is not possible', 'BLOCKED');
  if (b.delivery && !b.deliveryAddress) throw new HttpError(400, 'Delivery address required');
  const startAt = start.toISOString(); const endAt = end.toISOString();
  const problem = tripRuleProblem(car, startAt, endAt);
  if (problem) throw new HttpError(400, problem, 'TRIP_RULES');
  const promo = findPromo(b.promoCode, req.user);
  const q = quote(car, { startAt, endAt, insurancePlan: b.insurancePlan, delivery: b.delivery, extras: b.extras, promo, credit: b.useCredit ? req.user.credit : 0 });
  const risk = riskScore(req.user, car, q, startAt);
  if (risk.score >= 80) {
    run('INSERT INTO reports (id,reporter_id,target_type,target_id,reason,details) VALUES (?,?,?,?,?,?)', id(), 'system', 'user', req.user.id, 'high_risk_booking', JSON.stringify(risk));
    audit(req, 'booking.blocked_risk', car.id, risk);
    throw new HttpError(403, 'We need to review your account before this trip. Our team will contact you.', 'RISK_REVIEW');
  }
  const instant = car.instant_book && risk.score < 50;
  const bid = id();
  const booking = tx(() => {
    if (!isAvailable(car.id, startAt, endAt)) throw new HttpError(409, 'The car is not available for these dates', 'UNAVAILABLE');
    run(`INSERT INTO bookings (id,car_id,guest_id,host_id,start_at,end_at,days,price_day,subtotal,discount,service_fee,insurance_plan,insurance_fee,
         delivery_fee,total,deposit,delivery_address,status,cancel_policy,risk_score,risk_flags,approved_at,host_signed_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    bid, car.id, req.user.id, car.host_id, startAt, endAt, q.days, q.priceDay, q.subtotal, q.discount, q.serviceFee, q.insurancePlan, q.insuranceFee,
    q.deliveryFee, q.total, q.deposit, b.delivery ? b.deliveryAddress : null, instant ? 'approved' : 'pending', car.cancel_policy,
    risk.score, JSON.stringify(risk.flags), instant ? new Date().toISOString() : null, instant ? new Date().toISOString() : null);
    run('UPDATE bookings SET extras = ?, extras_fee = ?, promo_code = ?, promo_discount = ?, credit_used = ? WHERE id = ?', JSON.stringify(q.extras), q.extrasFee, q.promoCode, q.promoDiscount, q.creditUsed, bid);
    if (q.creditUsed > 0 && !run('UPDATE users SET credit = credit - ? WHERE id = ? AND credit >= ?', q.creditUsed, req.user.id, q.creditUsed).changes) throw new HttpError(409, 'Your credit changed, please try again');
    if (b.message) {
      const m = cleanText(b.message, { allowContacts: false });
      run('INSERT INTO messages (id,booking_id,sender_id,body,flagged) VALUES (?,?,?,?,?)', id(), bid, req.user.id, m.body, m.flagged ? 1 : 0);
    }
    return one('SELECT * FROM bookings WHERE id = ?', bid);
  });
  notify(car.host_id, instant ? 'حجز فوري جديد / New instant booking' : 'طلب حجز جديد / New booking request',
    `${car.make} ${car.model}: ${startAt.slice(0, 10)} → ${endAt.slice(0, 10)}`, { bookingId: bid });
  audit(req, 'booking.created', bid, { instant, risk: risk.score });
  res.status(201).json({ booking: bookingOut(req, booking), next: instant ? 'pay' : 'wait_for_host' });
});

r.post('/:id/respond', (req, res) => {
  const b = load(req);
  if (roleIn(req, b) !== 'host') throw new HttpError(403, 'Only the owner can respond');
  const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
  if (b.status !== 'pending') throw new HttpError(409, 'This request was already handled');
  if (accept) run("UPDATE bookings SET status = 'approved', approved_at = datetime('now'), host_signed_at = datetime('now') WHERE id = ?", b.id);
  else { run("UPDATE bookings SET status = 'declined' WHERE id = ?", b.id); returnCredit(b); }
  notify(b.guest_id, accept ? 'تمت الموافقة ✅ / Approved' : 'تم الرفض / Declined', accept ? 'Pay within 3 hours to confirm your trip.' : 'The owner could not accept this request.', { bookingId: b.id });
  audit(req, accept ? 'booking.approved' : 'booking.declined', b.id);
  res.json({ booking: bookingOut(req, one('SELECT * FROM bookings WHERE id = ?', b.id)) });
});

r.get('/:id/contract', (req, res) => {
  const b = load(req);
  const car = one('SELECT * FROM cars WHERE id = ?', b.car_id);
  // Once signed, always show the exact text that was signed; later changes are listed as amendments.
  const text = b.contract_text || contractText(b, car, one('SELECT * FROM users WHERE id = ?', b.guest_id), one('SELECT * FROM users WHERE id = ?', b.host_id));
  const amendments = all("SELECT * FROM trip_changes WHERE booking_id = ? AND status = 'accepted' ORDER BY decided_at", b.id).map(changeOut);
  res.json({ text, hash: sha256(text), amendments, guestSignedAt: b.guest_signed_at, hostSignedAt: b.host_signed_at });
});

/** Pay = guest signs the contract + card charge + deposit hold, atomically and idempotently. */
r.post('/:id/pay', (req, res) => exclusive(req.params.id, async () => {
  const b = load(req);
  if (roleIn(req, b) !== 'guest') throw new HttpError(403, 'Only the renter pays');
  const body = z.object({ signature: z.string().trim().min(2).max(80), contractHash: z.string().length(64), acceptTerms: z.literal(true) }).parse(req.body);
  const key = z.string().min(8).max(80).parse(req.get('Idempotency-Key'));
  if (b.status === 'confirmed') return res.json({ booking: bookingOut(req, b), replay: true });
  if (b.status !== 'approved') throw new HttpError(409, 'This trip is not waiting for payment');
  const car = one('SELECT * FROM cars WHERE id = ?', b.car_id);
  const text = contractText(b, car, req.user, one('SELECT * FROM users WHERE id = ?', b.host_id));
  if (sha256(text) !== body.contractHash) throw new HttpError(409, 'The contract changed, please review it again', 'CONTRACT_CHANGED');
  if (body.signature.toLowerCase() !== req.user.name.toLowerCase()) throw new HttpError(400, 'Type your full name exactly as on your profile to sign', 'BAD_SIGNATURE');
  await chargeBooking(b, key);
  run("UPDATE bookings SET status = 'confirmed', paid_at = datetime('now'), guest_signed_at = datetime('now'), contract_hash = ?, contract_text = ? WHERE id = ?", body.contractHash, text, b.id);
  notify(b.host_id, 'تم تأكيد الرحلة 🎉 / Trip confirmed', `${car.make} ${car.model} — ${b.start_at.slice(0, 10)}`, { bookingId: b.id });
  audit(req, 'booking.paid', b.id, { total: b.total });
  res.json({ booking: bookingOut(req, one('SELECT * FROM bookings WHERE id = ?', b.id)) });
}));

r.post('/:id/cancel', (req, res) => exclusive(req.params.id, async () => {
  const b = load(req);
  const role = roleIn(req, b);
  const { reason } = z.object({ reason: z.string().max(300).optional() }).parse(req.body || {});
  if (!['pending', 'approved', 'confirmed'].includes(b.status)) throw new HttpError(409, 'This trip cannot be cancelled now');
  const refund = b.status === 'confirmed' ? refundFor(b, role) : 0;
  const refundableBase = Math.max(0, b.total - b.service_fee);
  if (b.status === 'confirmed') {
    await refundBooking(b, refund); await releaseDeposit(b);
    // the owner keeps their share of whatever was not refunded
    if (role === 'guest' && refundableBase > 0) schedulePayout(b, 'cancellation', round(hostShare(b).net * (1 - Math.min(1, refund / refundableBase))));
  }
  run("UPDATE bookings SET status = 'cancelled', cancelled_by = ?, cancel_reason = ?, cancelled_at = datetime('now'), refund_amount = ? WHERE id = ?", role, reason || null, refund, b.id);
  run("UPDATE trip_changes SET status = 'cancelled' WHERE booking_id = ? AND status = 'pending'", b.id);
  endLive(b.id); // a shared link must not outlive a cancelled trip
  if (b.status !== 'confirmed' || refund >= refundableBase) returnCredit(b);
  notify(role === 'guest' ? b.host_id : b.guest_id, 'تم إلغاء الرحلة / Trip cancelled', reason || 'The trip was cancelled.', { bookingId: b.id });
  audit(req, 'booking.cancelled', b.id, { by: role, refund });
  res.json({ booking: bookingOut(req, one('SELECT * FROM bookings WHERE id = ?', b.id)), refund });
}));

/**
 * Pick-up / return inspection. Photos are hashed and chained (each record includes the previous
 * record's hash), so neither side can swap photos later — the evidence for any damage dispute.
 */
r.post('/:id/inspection', upload.array('photos', 12), (req, res) => {
  const b = load(req);
  const role = roleIn(req, b);
  const body = z.object({
    phase: z.enum(['checkin', 'checkout']),
    odometer: z.coerce.number().int().min(0).max(2_000_000),
    fuelLevel: z.coerce.number().int().min(0).max(100),
    notes: z.string().max(600).optional(),
    lat: z.coerce.number().optional(), lng: z.coerce.number().optional(),
  }).parse(req.body);
  if ((req.files?.length || 0) < 4) throw new HttpError(400, 'Take at least 4 photos: front, back, both sides', 'NEED_PHOTOS');
  if (body.phase === 'checkin' && b.status !== 'confirmed' && b.status !== 'active') throw new HttpError(409, 'Trip is not ready for pick-up');
  if (body.phase === 'checkin' && new Date(b.start_at) - Date.now() > 12 * 36e5) throw new HttpError(409, 'Pick-up opens 12 hours before the trip');
  if (body.phase === 'checkout' && b.status !== 'active') throw new HttpError(409, 'Trip has not started');
  if (body.phase === 'checkout') {
    const pickup = one("SELECT odometer FROM inspections WHERE booking_id = ? AND phase = 'checkin' ORDER BY created_at LIMIT 1", b.id);
    if (pickup && body.odometer < pickup.odometer) throw new HttpError(400, 'Odometer is lower than at pick-up');
  }
  const photos = req.files.map((f) => { const s = storePublic(f); return { name: s.name, sha256: s.sha256 }; });
  const prev = one('SELECT chain_hash FROM inspections WHERE booking_id = ? ORDER BY created_at DESC LIMIT 1', b.id)?.chain_hash || b.contract_hash || b.id;
  const createdAt = new Date().toISOString();
  const chain = sha256([prev, body.phase, req.user.id, body.odometer, body.fuelLevel, ...photos.map((p) => p.sha256), createdAt].join('|'));
  run('INSERT INTO inspections (id,booking_id,phase,by_user,odometer,fuel_level,notes,photos,lat,lng,chain_hash,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    id(), b.id, body.phase, req.user.id, body.odometer, body.fuelLevel, body.notes ? cleanText(body.notes).body : null, JSON.stringify(photos), body.lat ?? null, body.lng ?? null, chain, createdAt);
  if (body.phase === 'checkin' && b.status === 'confirmed') {
    run("UPDATE bookings SET status = 'active', started_at = datetime('now') WHERE id = ?", b.id);
    notify(role === 'guest' ? b.host_id : b.guest_id, 'بدأت الرحلة 🚗 / Trip started', 'Pick-up photos were recorded.', { bookingId: b.id });
  }
  if (body.phase === 'checkout') {
    tx(() => {
      if (!run("UPDATE bookings SET status = 'completed', completed_at = datetime('now') WHERE id = ? AND status = 'active'", b.id).changes) throw new HttpError(409, 'Trip already ended');
      run('UPDATE cars SET trips_count = trips_count + 1 WHERE id = ?', b.car_id);
      run('UPDATE users SET points = points + ? WHERE id = ?', Math.floor(b.total), b.guest_id); // loyalty: 1 point per JOD
      schedulePayout(b, 'trip', hostShare(b).net);
      run("UPDATE trip_changes SET status = 'cancelled' WHERE booking_id = ? AND status = 'pending'", b.id);
      endLive(b.id);
      // Referral reward, once, after the invited person's first finished trip
      const g = one('SELECT referred_by, referral_paid FROM users WHERE id = ?', b.guest_id);
      if (g.referred_by && !g.referral_paid) {
        run('UPDATE users SET credit = credit + ? WHERE id = ? AND deleted_at IS NULL', config.rules.referralCredit, g.referred_by);
        run('UPDATE users SET referral_paid = 1 WHERE id = ?', b.guest_id);
        notify(g.referred_by, 'وصلك رصيد 🎁 / Credit earned', `Your friend finished a trip: +${config.rules.referralCredit} JOD.`);
      }
    });
    for (const u of [b.guest_id, b.host_id]) notify(u, 'انتهت الرحلة ⭐ / Trip completed', 'Leave a review — it stays hidden until both of you review.', { bookingId: b.id });
  }
  audit(req, `trip.${body.phase}`, b.id, { chain });
  res.status(201).json({ booking: bookingOut(req, one('SELECT * FROM bookings WHERE id = ?', b.id)), chainHash: chain });
});

// ---------------- Messages ----------------
r.get('/:id/messages', (req, res) => {
  const b = load(req);
  res.json({
    contactsUnlocked: CONTACT_OK.includes(b.status),
    items: all('SELECT id, sender_id, body, created_at FROM messages WHERE booking_id = ? ORDER BY created_at LIMIT 500', b.id)
      .map((m) => ({ ...m, mine: m.sender_id === req.user.id })),
  });
});

r.post('/:id/messages', (req, res) => {
  const b = load(req);
  const { body } = z.object({ body: z.string().trim().min(1).max(1000) }).parse(req.body);
  if (isBlocked(b.guest_id, b.host_id)) throw new HttpError(403, 'Messaging is not available', 'BLOCKED');
  const recent = one("SELECT COUNT(*) n FROM messages WHERE sender_id = ? AND created_at > datetime('now','-1 minute')", req.user.id).n;
  if (recent >= 15) throw new HttpError(429, 'Slow down a little');
  const m = cleanText(body, { allowContacts: CONTACT_OK.includes(b.status) });
  const mid = id();
  run('INSERT INTO messages (id,booking_id,sender_id,body,flagged) VALUES (?,?,?,?,?)', mid, b.id, req.user.id, m.body, m.flagged ? 1 : 0);
  notify(req.user.id === b.guest_id ? b.host_id : b.guest_id, 'رسالة جديدة / New message', m.body.slice(0, 80), { bookingId: b.id });
  res.status(201).json({ message: { id: mid, body: m.body, mine: true, created_at: new Date().toISOString() }, filtered: m.flagged });
});

// ---------------- Reviews (two-way, double-blind) ----------------
r.post('/:id/review', (req, res) => {
  const b = load(req);
  const role = roleIn(req, b);
  if (b.status !== 'completed') throw new HttpError(409, 'You can review after the trip ends');
  if (new Date(b.end_at) < new Date(Date.now() - config.rules.reviewWindowDays * 864e5)) throw new HttpError(409, 'The review window has closed');
  const s = z.number().int().min(1).max(5);
  const body = (role === 'guest'
    ? z.object({ rating: s, scores: z.object({ cleanliness: s, accuracy: s, communication: s, punctuality: s }), comment: z.string().max(1000).optional() })
    : z.object({ rating: s, scores: z.object({ care: s, punctuality: s, communication: s, rules: s }), comment: z.string().max(1000).optional() })
  ).parse(req.body);
  if (one('SELECT 1 FROM reviews WHERE booking_id = ? AND author_id = ?', b.id, req.user.id)) throw new HttpError(409, 'Already reviewed');
  run('INSERT INTO reviews (id,booking_id,author_id,target_user_id,car_id,direction,rating,scores,comment) VALUES (?,?,?,?,?,?,?,?,?)',
    id(), b.id, req.user.id, role === 'guest' ? b.host_id : b.guest_id, role === 'guest' ? b.car_id : null,
    role === 'guest' ? 'guest_to_host' : 'host_to_guest', body.rating, JSON.stringify(body.scores), body.comment ? cleanText(body.comment).body : null);
  publishDueReviews();
  audit(req, 'review.created', b.id);
  res.status(201).json({ ok: true, published: Boolean(one('SELECT published_at FROM reviews WHERE booking_id = ? AND author_id = ?', b.id, req.user.id).published_at) });
});

// ---------------- Damage claims & incidents ----------------
r.post('/:id/claim', (req, res) => {
  const b = load(req);
  if (roleIn(req, b) !== 'host') throw new HttpError(403, 'Only the owner can open a claim');
  if (b.status !== 'completed') throw new HttpError(409, 'Claims are for completed trips');
  if (new Date(b.completed_at.replace(' ', 'T') + 'Z') < new Date(Date.now() - config.rules.depositReleaseHours * 36e5)) throw new HttpError(409, 'The 48-hour claim window has closed');
  const body = z.object({ amount: z.number().positive().max(10000), description: z.string().min(10).max(1500) }).parse(req.body);
  run('INSERT INTO claims (id,booking_id,opened_by,amount,description) VALUES (?,?,?,?,?)', id(), b.id, req.user.id, body.amount, cleanText(body.description).body);
  notify(b.guest_id, 'مطالبة أضرار / Damage claim opened', 'Our team will compare pick-up and return photos.', { bookingId: b.id });
  audit(req, 'claim.opened', b.id, { amount: body.amount });
  res.status(201).json({ ok: true });
});

r.post('/:id/incident', (req, res) => {
  const b = load(req);
  const body = z.object({ kind: z.enum(['sos', 'accident', 'breakdown', 'theft']), lat: z.number().optional(), lng: z.number().optional(), notes: z.string().max(600).optional() }).parse(req.body);
  run('INSERT INTO incidents (id,booking_id,user_id,kind,lat,lng,notes) VALUES (?,?,?,?,?,?,?)', id(), b.id, req.user.id, body.kind, body.lat ?? null, body.lng ?? null, body.notes || null);
  notify(roleIn(req, b) === 'guest' ? b.host_id : b.guest_id, '⚠️ بلاغ أثناء الرحلة / Trip incident', `${body.kind} reported`, { bookingId: b.id });
  audit(req, 'incident.reported', b.id, { kind: body.kind });
  res.status(201).json({
    ok: true,
    emergency: { police: '911', ambulance: '911', civilDefense: '911', roadside: '+962 6 000 0000', mishwarSupport: '+962 6 000 0001' },
  });
});

registerTripExtras(r, { load, roleIn, bookingOut });
registerLive(r, { load, roleIn, bookingOut });

export default r;
