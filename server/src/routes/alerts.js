import { Router } from 'express';
import { z } from 'zod';
import { one, all, run, id, notify } from '../db.js';
import { HttpError, requireAuth } from '../security/auth.js';
import { audit } from '../security/audit.js';
import { CITIES, TYPES } from './cars.js';

/**
 * Price alerts: "tell me when a 7-seater in Aqaba is under 40 JOD a day".
 * Checked when a car goes live or its owner lowers the price; each car and price is announced once per alert.
 */
// Built on first use: cars.js imports this file, so its lists are not ready while this module loads.
export const alertBody = () => z.object({
  city: z.enum(CITIES).optional(), type: z.enum(TYPES).optional(),
  minSeats: z.number().int().min(2).max(9).optional(), maxDay: z.number().positive().max(2000).optional(),
}).refine((a) => a.city || a.type || a.minSeats || a.maxDay, 'Choose at least one thing to watch');

const MAX_ALERTS = 10;
export const alertOut = (a) => ({ id: a.id, city: a.city, type: a.type, minSeats: a.min_seats, maxDay: a.max_day, createdAt: a.created_at });

export function createAlert(userId, a) {
  if (one('SELECT count(*) n FROM price_alerts WHERE user_id = ?', userId).n >= MAX_ALERTS) throw new HttpError(409, `You can keep up to ${MAX_ALERTS} alerts`, 'ALERT_LIMIT');
  const aid = id();
  run('INSERT INTO price_alerts (id, user_id, city, type, min_seats, max_day) VALUES (?,?,?,?,?,?)', aid, userId, a.city ?? null, a.type ?? null, a.minSeats ?? null, a.maxDay ?? null);
  return one('SELECT * FROM price_alerts WHERE id = ?', aid);
}

/** Tell everyone whose alert this car now matches. Returns how many people were told. */
export function matchAlerts(carId) {
  const c = one("SELECT * FROM cars WHERE id = ? AND status = 'active'", carId);
  if (!c) return 0;
  const hits = all(`SELECT * FROM price_alerts WHERE user_id != ? AND (city IS NULL OR city = ?) AND (type IS NULL OR type = ?)
                    AND (min_seats IS NULL OR min_seats <= ?) AND (max_day IS NULL OR max_day >= ?)`, c.host_id, c.city, c.type, c.seats, c.price_day);
  let told = 0;
  for (const a of hits) {
    if (!run('INSERT OR IGNORE INTO price_alert_hits (alert_id, car_id, price) VALUES (?,?,?)', a.id, c.id, c.price_day).changes) continue;
    notify(a.user_id, 'لقينالك سيارة 🔔 / Price alert', `${c.make} ${c.model} · ${c.price_day} JOD/day · ${c.city}`, { carId: c.id });
    told++;
  }
  return told;
}

const r = Router();
r.use(requireAuth);
r.get('/', (req, res) => res.json({ items: all('SELECT * FROM price_alerts WHERE user_id = ? ORDER BY created_at DESC', req.user.id).map(alertOut) }));
r.post('/', (req, res) => {
  const a = createAlert(req.user.id, alertBody().parse(req.body));
  audit(req, 'alert.created', a.id);
  res.status(201).json({ alert: alertOut(a) });
});
r.delete('/:id', (req, res) => {
  if (!run('DELETE FROM price_alerts WHERE id = ? AND user_id = ?', req.params.id, req.user.id).changes) throw new HttpError(404, 'Alert not found');
  run('DELETE FROM price_alert_hits WHERE alert_id = ?', req.params.id);
  res.json({ ok: true });
});
export default r;
