import { one, all, run } from '../db.js';
import { config } from '../config.js';

export function ageYears(dob, at = new Date()) {
  if (!dob) return 0;
  const d = new Date(dob);
  let a = at.getFullYear() - d.getFullYear();
  if (at < new Date(at.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a;
}

/** Double-blind reviews: a review becomes visible when both sides have reviewed or the window closes. */
export function publishDueReviews() {
  run(`UPDATE reviews SET published_at = datetime('now')
       WHERE published_at IS NULL AND (
         EXISTS (SELECT 1 FROM reviews r2 WHERE r2.booking_id = reviews.booking_id AND r2.author_id <> reviews.author_id)
         OR EXISTS (SELECT 1 FROM bookings b WHERE b.id = reviews.booking_id AND datetime(b.end_at, '+${config.rules.reviewWindowDays} days') < datetime('now'))
       )`);
  // refresh car ratings from published guest reviews
  run(`UPDATE cars SET
        rating_avg = COALESCE((SELECT ROUND(AVG(rating), 2) FROM reviews WHERE car_id = cars.id AND published_at IS NOT NULL AND hidden = 0), 0),
        rating_count = (SELECT COUNT(*) FROM reviews WHERE car_id = cars.id AND published_at IS NOT NULL AND hidden = 0)`);
}

export function userRating(userId, direction) {
  const r = one(`SELECT ROUND(AVG(rating), 2) avg, COUNT(*) n FROM reviews
                 WHERE target_user_id = ? AND direction = ? AND published_at IS NOT NULL AND hidden = 0`, userId, direction);
  return { avg: r.avg || 0, count: r.n };
}

/** Trust badges shown on profiles and listings. */
export function badges(userId) {
  const out = [];
  const u = one('SELECT kyc_status, created_at FROM users WHERE id = ?', userId);
  if (u?.kyc_status === 'verified') out.push('verified');
  const host = userRating(userId, 'guest_to_host');
  const trips = one("SELECT COUNT(*) n FROM bookings WHERE host_id = ? AND status = 'completed'", userId).n;
  const hostCancels = one("SELECT COUNT(*) n FROM bookings WHERE host_id = ? AND cancelled_by = 'host'", userId).n;
  if (trips >= 5 && host.avg >= 4.8 && hostCancels / Math.max(trips, 1) < 0.02) out.push('superhost');
  const guest = userRating(userId, 'host_to_guest');
  if (guest.count >= 3 && guest.avg >= 4.8) out.push('top_guest');
  const replies = all(`SELECT b.id,
      (SELECT MIN(created_at) FROM messages m WHERE m.booking_id=b.id AND m.sender_id=b.guest_id) q,
      (SELECT MIN(created_at) FROM messages m WHERE m.booking_id=b.id AND m.sender_id=b.host_id) a
    FROM bookings b WHERE b.host_id = ? LIMIT 50`, userId).filter((r) => r.q && r.a);
  if (replies.length >= 3) {
    const avgMin = replies.reduce((s, r) => s + Math.max(0, new Date(r.a) - new Date(r.q)), 0) / replies.length / 6e4;
    if (avgMin <= 30) out.push('fast_responder');
  }
  return out;
}

/**
 * Fraud / risk score for a booking request. High scores turn instant-book into a manual request;
 * very high scores are blocked and sent to the trust & safety queue.
 */
export function riskScore(guest, car, q, startAt) {
  const flags = [];
  let s = 0;
  const ageDays = (Date.now() - new Date(guest.created_at.replace(' ', 'T') + 'Z')) / 864e5;
  if (ageDays < 2) { s += 20; flags.push('new_account'); }
  const done = one("SELECT COUNT(*) n FROM bookings WHERE guest_id = ? AND status = 'completed'", guest.id).n;
  if (done === 0) { s += 10; flags.push('first_trip'); }
  if (ageYears(guest.dob) < 25) { s += 15; flags.push('young_driver'); }
  if (q.total > 600) { s += 15; flags.push('high_value'); }
  if (car.type === 'luxury' || car.type === 'sports') { s += 10; flags.push('premium_car'); }
  const leadH = (new Date(startAt) - Date.now()) / 36e5;
  if (leadH < 3) { s += 10; flags.push('last_minute'); }
  const cancels = one("SELECT COUNT(*) n FROM bookings WHERE guest_id = ? AND cancelled_by = 'guest' AND created_at > datetime('now','-30 days')", guest.id).n;
  if (cancels >= 3) { s += 20; flags.push('many_cancellations'); }
  const reports = one("SELECT COUNT(*) n FROM reports WHERE target_type='user' AND target_id = ? AND status <> 'dismissed'", guest.id).n;
  if (reports) { s += 15 * reports; flags.push('reported'); }
  const guestRating = userRating(guest.id, 'host_to_guest');
  if (guestRating.count >= 2 && guestRating.avg < 3.5) { s += 20; flags.push('low_rating'); }
  return { score: Math.min(100, s), flags };
}

export function isBlocked(a, b) {
  return Boolean(one('SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)', a, b, b, a));
}
