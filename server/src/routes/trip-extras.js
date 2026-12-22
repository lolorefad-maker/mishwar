import { z } from 'zod';
import { one, all, run, id, tx, notify } from '../db.js';
import { HttpError } from '../security/auth.js';
import { audit } from '../security/audit.js';
import { sha256 } from '../security/crypto.js';
import { cleanText } from '../security/moderation.js';
import { quote, round, localDate } from '../services/pricing.js';
import { exclusive, chargeExtra, refundBooking, schedulePayout } from '../services/payments.js';
import { isAvailable } from './cars.js';

const iso = z.string().datetime({ offset: true });

export const hasUnlimitedKm = (b) => JSON.parse(b.extras).some((x) => x.key === 'unlimited_km');
export const changeOut = (c) => ({ id: c.id, byUser: c.by_user, newStart: c.new_start, newEnd: c.new_end, newTotal: c.new_total, diff: c.diff, status: c.status, amendmentHash: c.amendment_hash });
export const chargeOut = (c) => ({ id: c.id, kind: c.kind, amount: c.amount, note: c.note, status: c.status, disputeReason: c.dispute_reason, createdAt: c.created_at });

/** Trip changes, additional drivers, after-trip charges and review replies. Mounted on the bookings router. */
export function registerTripExtras(r, { load, roleIn, bookingOut }) {
  const reload = (b) => one('SELECT * FROM bookings WHERE id = ?', b.id);

  /** Owner's public answer to a review about them. */
  r.post('/reviews/:reviewId/reply', (req, res) => {
    const { reply } = z.object({ reply: z.string().trim().min(2).max(600) }).parse(req.body);
    const v = one('SELECT * FROM reviews WHERE id = ? AND target_user_id = ? AND published_at IS NOT NULL', req.params.reviewId, req.user.id);
    if (!v) throw new HttpError(404, 'Review not found');
    if (v.reply) throw new HttpError(409, 'You already replied');
    run("UPDATE reviews SET reply = ?, replied_at = datetime('now') WHERE id = ?", cleanText(reply, { allowContacts: false }).body, v.id);
    audit(req, 'review.replied', v.id);
    res.status(201).json({ ok: true });
  });

  // ---------------- Change or extend a trip ----------------
  /** Price of the same trip on new dates, with the same plan, delivery, extras, promo and credit. */
  function requote(b, car, startAt, endAt) {
    const extras = JSON.parse(b.extras);
    const q = quote({ ...car, extras: JSON.stringify(extras.map(({ key, price }) => ({ key, price }))) },
      { startAt, endAt, insurancePlan: b.insurance_plan, extras: extras.map((x) => x.key) });
    const total = round(Math.max(0, q.total + b.delivery_fee - b.promo_discount - b.credit_used));
    return { ...q, total, diff: round(total - b.total) };
  }

  function planChange(req) {
    const b = load(req);
    if (roleIn(req, b) !== 'guest') throw new HttpError(403, 'Only the renter can ask to change the trip');
    if (!['confirmed', 'active'].includes(b.status)) throw new HttpError(409, 'Only confirmed trips can be changed');
    const body = z.object({ start: iso.optional(), end: iso }).parse(req.body);
    const now = new Date().toISOString();
    const startAt = b.status === 'active' || !body.start ? b.start_at : new Date(body.start).toISOString();
    const endAt = new Date(body.end).toISOString();
    if (startAt === b.start_at && endAt === b.end_at) throw new HttpError(400, 'Nothing to change');
    if (endAt <= startAt || endAt <= now || (startAt !== b.start_at && startAt < now)) throw new HttpError(400, 'Those dates are not possible');
    if (Date.parse(endAt) - Date.parse(startAt) > 60 * 864e5) throw new HttpError(400, 'Maximum trip length is 60 days');
    if (!isAvailable(b.car_id, startAt, endAt, b.id)) throw new HttpError(409, 'The car is not available for these dates', 'UNAVAILABLE');
    const q = requote(b, one('SELECT * FROM cars WHERE id = ?', b.car_id), startAt, endAt);
    // Returning early during a trip is allowed but not refunded: the owner already reserved those days.
    return { b, startAt, endAt, q: b.status === 'active' && q.diff < 0 ? { ...q, diff: 0, total: b.total } : q };
  }

  r.post('/:id/changes/preview', (req, res) => {
    const { q, startAt, endAt } = planChange(req);
    res.json({ start: startAt, end: endAt, days: q.days, newTotal: q.total, diff: q.diff });
  });

  r.post('/:id/changes', (req, res) => {
    const { b, q, startAt, endAt } = planChange(req);
    if (one("SELECT 1 FROM trip_changes WHERE booking_id = ? AND status = 'pending'", b.id)) throw new HttpError(409, 'A change request is already waiting', 'CHANGE_PENDING');
    const cid = id();
    run('INSERT INTO trip_changes (id,booking_id,by_user,new_start,new_end,new_total,diff) VALUES (?,?,?,?,?,?,?)', cid, b.id, req.user.id, startAt, endAt, q.total, q.diff);
    notify(b.host_id, 'طلب تعديل رحلة / Trip change request', `${localDate(startAt)} → ${localDate(endAt)}`, { bookingId: b.id });
    audit(req, 'trip.change_requested', b.id, { change: cid, diff: q.diff });
    res.status(201).json({ booking: bookingOut(req, reload(b)) });
  });

  r.post('/:id/changes/:changeId/respond', (req, res) => exclusive(req.params.id, async () => {
    const b = load(req);
    if (roleIn(req, b) !== 'host') throw new HttpError(403, 'Only the owner can respond');
    const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
    const c = one("SELECT * FROM trip_changes WHERE id = ? AND booking_id = ? AND status = 'pending'", req.params.changeId, b.id);
    if (!c) throw new HttpError(404, 'This request was already handled');
    if (!accept) {
      run("UPDATE trip_changes SET status = 'declined', decided_at = ? WHERE id = ?", new Date().toISOString(), c.id);
    } else {
      if (!['confirmed', 'active'].includes(b.status)) throw new HttpError(409, 'This trip can no longer be changed');
      if (!isAvailable(b.car_id, c.new_start, c.new_end, b.id)) throw new HttpError(409, 'The car is not available for these dates', 'UNAVAILABLE');
      const q = requote(b, one('SELECT * FROM cars WHERE id = ?', b.car_id), c.new_start, c.new_end);
      const early = b.status === 'active' && c.diff === 0; // early return: dates move, money stays
      if (!early && q.total !== c.new_total) throw new HttpError(409, 'The price changed since this request. Ask the renter to send it again.', 'PRICE_CHANGED');
      if (c.diff > 0) await chargeExtra(b, 'change_charge', c.diff, `${c.id}:charge`);
      if (c.diff < 0) await refundBooking(b, -c.diff, `${c.id}:refund`);
      const prev = one("SELECT amendment_hash h FROM trip_changes WHERE booking_id = ? AND status = 'accepted' ORDER BY decided_at DESC LIMIT 1", b.id)?.h || b.contract_hash;
      tx(() => {
        if (early) run('UPDATE bookings SET end_at = ? WHERE id = ?', c.new_end, b.id);
        else {
          run('UPDATE bookings SET start_at = ?, end_at = ?, days = ?, subtotal = ?, discount = ?, service_fee = ?, insurance_fee = ?, extras = ?, extras_fee = ?, total = ? WHERE id = ?',
            c.new_start, c.new_end, q.days, q.subtotal, q.discount, q.serviceFee, q.insuranceFee, JSON.stringify(q.extras), q.extrasFee, c.new_total, b.id);
        }
        // Each accepted change is chained to the signed contract, so the history cannot be rewritten.
        run("UPDATE trip_changes SET status = 'accepted', decided_at = ?, amendment_hash = ? WHERE id = ?", new Date().toISOString(), sha256([prev, c.id, c.new_start, c.new_end, c.new_total].join('|')), c.id);
      });
    }
    notify(b.guest_id, accept ? 'تمت الموافقة على التعديل ✅ / Change approved' : 'تم رفض التعديل / Change declined', `${localDate(c.new_start)} → ${localDate(c.new_end)}`, { bookingId: b.id });
    audit(req, accept ? 'trip.change_accepted' : 'trip.change_declined', b.id, { change: c.id, diff: c.diff });
    res.json({ booking: bookingOut(req, reload(b)) });
  }));

  // ---------------- Additional drivers ----------------
  r.post('/:id/drivers', (req, res) => {
    const b = load(req);
    if (roleIn(req, b) !== 'guest') throw new HttpError(403, 'Only the renter can add drivers');
    if (!['approved', 'confirmed', 'active'].includes(b.status)) throw new HttpError(409, 'Drivers can be added once the trip is approved');
    const { email } = z.object({ email: z.string().trim().toLowerCase().email() }).parse(req.body);
    if (one('SELECT COUNT(*) n FROM booking_drivers WHERE booking_id = ?', b.id).n >= 3) throw new HttpError(400, 'Up to 3 additional drivers');
    const u = one("SELECT * FROM users WHERE email = ? AND deleted_at IS NULL AND kyc_status = 'verified'", email);
    // Same answer for unknown and unverified emails, so this cannot be used to look people up.
    if (!u || u.id === b.guest_id || u.id === b.host_id) throw new HttpError(404, 'No verified Mishwar driver uses this email. Ask them to sign up and verify first.', 'DRIVER_NOT_FOUND');
    run('INSERT OR IGNORE INTO booking_drivers (booking_id,user_id) VALUES (?,?)', b.id, u.id);
    notify(u.id, 'دعوة كسائق إضافي / Additional driver invite', `${req.user.name} added you as a driver.`, { driverInvite: b.id });
    audit(req, 'trip.driver_invited', b.id, { driver: u.id });
    res.status(201).json({ booking: bookingOut(req, b) });
  });

  r.post('/:id/drivers/respond', (req, res) => {
    const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
    const n = run("UPDATE booking_drivers SET status = ? WHERE booking_id = ? AND user_id = ? AND status = 'invited'", accept ? 'accepted' : 'declined', req.params.id, req.user.id).changes;
    if (!n) throw new HttpError(404, 'Invitation not found');
    const b = one('SELECT * FROM bookings WHERE id = ?', req.params.id);
    for (const uid of [b.guest_id, b.host_id]) notify(uid, accept ? 'سائق إضافي موثّق / Additional driver confirmed' : 'السائق رفض الدعوة / Driver declined', req.user.name, { bookingId: b.id });
    audit(req, accept ? 'trip.driver_accepted' : 'trip.driver_declined', b.id);
    res.json({ ok: true });
  });

  r.delete('/:id/drivers/:userId', (req, res) => {
    const b = load(req);
    if (roleIn(req, b) !== 'guest') throw new HttpError(403, 'Only the renter can remove drivers');
    run('DELETE FROM booking_drivers WHERE booking_id = ? AND user_id = ?', b.id, req.params.userId);
    audit(req, 'trip.driver_removed', b.id, { driver: req.params.userId });
    res.json({ booking: bookingOut(req, b) });
  });

  // ---------------- After-trip charges ----------------
  const TANK_LITRES = 50; const FUEL_JOD_PER_LITRE = 1;

  /** What the pick-up and return records say is owed. The owner still decides whether to ask for it. */
  function suggestCharges(b) {
    const car = one('SELECT * FROM cars WHERE id = ?', b.car_id);
    const at = (phase, dir) => one(`SELECT * FROM inspections WHERE booking_id = ? AND phase = ? ORDER BY created_at ${dir} LIMIT 1`, b.id, phase);
    const out0 = at('checkin', 'ASC'); const back = at('checkout', 'DESC');
    if (!out0 || !back) return [];
    const list = [];
    const extraKm = back.odometer - out0.odometer - car.mileage_limit * b.days;
    if (extraKm > 0 && !hasUnlimitedKm(b) && car.extra_km_price > 0) list.push({ kind: 'extra_km', amount: round(extraKm * car.extra_km_price), note: `${extraKm} km × ${car.extra_km_price} JOD` });
    const drop = out0.fuel_level - back.fuel_level;
    if (drop >= 10 && car.fuel !== 'electric' && !JSON.parse(b.extras).some((x) => x.key === 'prepaid_fuel')) list.push({ kind: 'fuel', amount: round((drop / 100) * TANK_LITRES * FUEL_JOD_PER_LITRE), note: `Fuel ${out0.fuel_level}% → ${back.fuel_level}%` });
    const late = (Date.parse(back.created_at) - Date.parse(b.end_at)) / 6e4;
    if (late > 30) list.push({ kind: 'late', amount: round(Math.min(b.price_day, Math.ceil((late - 30) / 60) * (b.price_day / 3))), note: `${Math.round(late)} min late` });
    return list;
  }

  r.get('/:id/charges', (req, res) => {
    const b = load(req);
    const items = all('SELECT * FROM trip_charges WHERE booking_id = ? ORDER BY created_at', b.id).map(chargeOut);
    const asked = new Set(items.filter((x) => x.status !== 'cancelled').map((x) => x.kind));
    res.json({ items, suggestions: roleIn(req, b) === 'host' && b.status === 'completed' ? suggestCharges(b).filter((s) => !asked.has(s.kind)) : [] });
  });

  r.post('/:id/charges', (req, res) => {
    const b = load(req);
    if (roleIn(req, b) !== 'host') throw new HttpError(403, 'Only the owner can request a charge');
    if (b.status !== 'completed') throw new HttpError(409, 'Charges are for completed trips');
    const body = z.object({ kind: z.enum(['extra_km', 'fuel', 'late', 'cleaning', 'fine', 'other']), amount: z.number().positive().max(1000), note: z.string().trim().min(3).max(400) }).parse(req.body);
    const limitDays = body.kind === 'fine' ? 90 : 7; // traffic fines arrive late
    if (Date.now() - Date.parse(`${b.completed_at.slice(0, 19).replace(' ', 'T')}Z`) > limitDays * 864e5) throw new HttpError(409, `This type of charge must be requested within ${limitDays} days`, 'TOO_LATE');
    if (one("SELECT COUNT(*) n FROM trip_charges WHERE booking_id = ? AND status <> 'cancelled'", b.id).n >= 10) throw new HttpError(400, 'Too many charges on this trip');
    run('INSERT INTO trip_charges (id,booking_id,kind,amount,note) VALUES (?,?,?,?,?)', id(), b.id, body.kind, round(body.amount), cleanText(body.note).body);
    notify(b.guest_id, 'طلب رسوم بعد الرحلة / After-trip charge', `${round(body.amount)} JOD — review it: pay or dispute.`, { bookingId: b.id });
    audit(req, 'charge.requested', b.id, { kind: body.kind, amount: body.amount });
    res.status(201).json({ booking: bookingOut(req, b) });
  });

  /** The renter pays or disputes; the owner can withdraw. Nothing is charged without the renter or a reviewer. */
  r.post('/:id/charges/:chargeId/:action', (req, res, next) => exclusive(req.params.id, async () => {
    const { action } = req.params;
    if (!['pay', 'dispute', 'withdraw'].includes(action)) return next();
    const b = load(req);
    if (roleIn(req, b) !== (action === 'withdraw' ? 'host' : 'guest')) throw new HttpError(403, 'Not allowed');
    const c = one("SELECT * FROM trip_charges WHERE id = ? AND booking_id = ? AND status IN ('pending','disputed')", req.params.chargeId, b.id);
    if (!c) throw new HttpError(404, 'Charge not found');
    if (action === 'pay') {
      await chargeExtra(b, `charge_${c.kind}`, c.amount, `${c.id}:charge`);
      run("UPDATE trip_charges SET status = 'paid', decided_at = datetime('now') WHERE id = ?", c.id);
      schedulePayout(b, `charge:${c.id}`, c.amount);
    } else if (action === 'dispute') {
      const { reason } = z.object({ reason: z.string().trim().min(5).max(600) }).parse(req.body);
      run("UPDATE trip_charges SET status = 'disputed', dispute_reason = ? WHERE id = ?", cleanText(reason).body, c.id);
    } else run("UPDATE trip_charges SET status = 'cancelled', decided_at = datetime('now') WHERE id = ?", c.id);
    const title = { pay: 'تم دفع الرسوم ✅ / Charge paid', dispute: 'اعتراض على الرسوم / Charge disputed', withdraw: 'تم سحب الرسوم / Charge withdrawn' }[action];
    notify(action === 'withdraw' ? b.guest_id : b.host_id, title, `${c.amount} JOD`, { bookingId: b.id });
    audit(req, `charge.${action}`, b.id, { charge: c.id, amount: c.amount });
    res.json({ booking: bookingOut(req, b) });
  }));
}
