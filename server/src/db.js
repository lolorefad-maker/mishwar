import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { config } from './config.js';

export const db = new DatabaseSync(config.dbFile);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  phone TEXT,
  name TEXT NOT NULL,
  password_hash TEXT,
  apple_sub TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'user',
  dob TEXT,
  license_issued TEXT,
  kyc_status TEXT NOT NULL DEFAULT 'none',
  kyc_note TEXT,
  kyc_submitted_at TEXT,
  kyc_verified_at TEXT,
  totp_secret_enc TEXT,
  totp_enabled INTEGER NOT NULL DEFAULT 0,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  points INTEGER NOT NULL DEFAULT 0,
  bio TEXT,
  lang TEXT NOT NULL DEFAULT 'ar',
  ai_consent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  family TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  device TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE TABLE IF NOT EXISTS kyc_docs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  car_id TEXT,
  kind TEXT NOT NULL,
  file_path TEXT,
  sha256 TEXT NOT NULL,
  mime TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  purged_at TEXT
);
CREATE TABLE IF NOT EXISTS cars (
  id TEXT PRIMARY KEY,
  host_id TEXT NOT NULL REFERENCES users(id),
  make TEXT NOT NULL, model TEXT NOT NULL, year INTEGER NOT NULL,
  type TEXT NOT NULL, transmission TEXT NOT NULL, fuel TEXT NOT NULL,
  seats INTEGER NOT NULL, color TEXT,
  plate_enc TEXT,
  city TEXT NOT NULL, area TEXT, lat REAL, lng REAL,
  price_day REAL NOT NULL, deposit REAL NOT NULL DEFAULT 100,
  delivery_available INTEGER NOT NULL DEFAULT 0, delivery_fee REAL NOT NULL DEFAULT 0,
  instant_book INTEGER NOT NULL DEFAULT 1,
  mileage_limit INTEGER NOT NULL DEFAULT 250,
  fuel_policy TEXT NOT NULL DEFAULT 'same_level',
  cancel_policy TEXT NOT NULL DEFAULT 'moderate',
  features TEXT NOT NULL DEFAULT '[]',
  description TEXT, rules TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  rating_avg REAL NOT NULL DEFAULT 0, rating_count INTEGER NOT NULL DEFAULT 0,
  trips_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS cars_city ON cars(city, status);
CREATE TABLE IF NOT EXISTS car_photos (
  id TEXT PRIMARY KEY, car_id TEXT NOT NULL REFERENCES cars(id), name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS car_blocks (
  id TEXT PRIMARY KEY, car_id TEXT NOT NULL REFERENCES cars(id), start_at TEXT NOT NULL, end_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  car_id TEXT NOT NULL REFERENCES cars(id),
  guest_id TEXT NOT NULL REFERENCES users(id),
  host_id TEXT NOT NULL REFERENCES users(id),
  start_at TEXT NOT NULL, end_at TEXT NOT NULL, days INTEGER NOT NULL,
  price_day REAL NOT NULL, subtotal REAL NOT NULL, discount REAL NOT NULL,
  service_fee REAL NOT NULL, insurance_plan TEXT NOT NULL, insurance_fee REAL NOT NULL,
  delivery_fee REAL NOT NULL, total REAL NOT NULL, deposit REAL NOT NULL,
  delivery_address TEXT,
  status TEXT NOT NULL,
  cancel_policy TEXT NOT NULL,
  risk_score INTEGER NOT NULL DEFAULT 0, risk_flags TEXT NOT NULL DEFAULT '[]',
  contract_hash TEXT, guest_signed_at TEXT, host_signed_at TEXT,
  refund_amount REAL, cancelled_by TEXT, cancel_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  approved_at TEXT, paid_at TEXT, started_at TEXT, completed_at TEXT, cancelled_at TEXT
);
CREATE INDEX IF NOT EXISTS bookings_car ON bookings(car_id, status);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
  kind TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL,
  provider TEXT NOT NULL, provider_ref TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS inspections (
  id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
  phase TEXT NOT NULL, by_user TEXT NOT NULL,
  odometer INTEGER, fuel_level INTEGER, notes TEXT,
  photos TEXT NOT NULL DEFAULT '[]', lat REAL, lng REAL,
  chain_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
  sender_id TEXT NOT NULL, body TEXT NOT NULL, flagged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
  author_id TEXT NOT NULL, target_user_id TEXT NOT NULL, car_id TEXT,
  direction TEXT NOT NULL, rating INTEGER NOT NULL,
  scores TEXT NOT NULL DEFAULT '{}', comment TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), published_at TEXT,
  UNIQUE(booking_id, author_id)
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL,
  reason TEXT NOT NULL, details TEXT, status TEXT NOT NULL DEFAULT 'open', resolution TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS blocks (
  blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL, car_id TEXT NOT NULL, PRIMARY KEY (user_id, car_id)
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  data TEXT, read_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS claims (
  id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, opened_by TEXT NOT NULL, amount REAL NOT NULL,
  description TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', resolution TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY, booking_id TEXT, user_id TEXT NOT NULL, kind TEXT NOT NULL,
  lat REAL, lng REAL, notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS agent_usage (
  user_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS audit_log (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT, action TEXT NOT NULL, target TEXT, ip TEXT, meta TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  prev_hash TEXT NOT NULL, hash TEXT NOT NULL
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS car_prices (
  car_id TEXT NOT NULL REFERENCES cars(id), date TEXT NOT NULL, price REAL NOT NULL, PRIMARY KEY (car_id, date)
);
CREATE TABLE IF NOT EXISTS trip_changes (
  id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id), by_user TEXT NOT NULL,
  new_start TEXT NOT NULL, new_end TEXT NOT NULL, new_total REAL NOT NULL, diff REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', amendment_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), decided_at TEXT
);
CREATE TABLE IF NOT EXISTS booking_drivers (
  booking_id TEXT NOT NULL REFERENCES bookings(id), user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'invited', created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (booking_id, user_id)
);
CREATE TABLE IF NOT EXISTS trip_charges (
  id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id), kind TEXT NOT NULL,
  amount REAL NOT NULL, note TEXT, status TEXT NOT NULL DEFAULT 'pending', dispute_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), decided_at TEXT
);
CREATE TABLE IF NOT EXISTS promos (
  code TEXT PRIMARY KEY, percent REAL NOT NULL, max_discount REAL NOT NULL, first_trip_only INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY, host_id TEXT NOT NULL REFERENCES users(id), booking_id TEXT NOT NULL REFERENCES bookings(id),
  kind TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'scheduled', due_at TEXT NOT NULL, paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (booking_id, kind)
);
`);

// Additive migrations so an existing database keeps working.
function addColumns(table, cols) {
  const have = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
  for (const [name, type] of Object.entries(cols)) if (!have.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
}
addColumns('users', { credit: 'REAL NOT NULL DEFAULT 0', referral_code: 'TEXT', referred_by: 'TEXT', referral_paid: 'INTEGER NOT NULL DEFAULT 0', payout_enc: 'TEXT', payout_hint: 'TEXT' });
addColumns('cars', {
  weekend_price: 'REAL', discount_week: 'REAL NOT NULL DEFAULT 0.1', discount_month: 'REAL NOT NULL DEFAULT 0.25',
  min_days: 'INTEGER NOT NULL DEFAULT 1', max_days: 'INTEGER NOT NULL DEFAULT 60', notice_hours: 'INTEGER NOT NULL DEFAULT 1',
  buffer_hours: 'INTEGER NOT NULL DEFAULT 0', extra_km_price: 'REAL NOT NULL DEFAULT 0.15', extras: "TEXT NOT NULL DEFAULT '[]'",
});
addColumns('bookings', {
  extras: "TEXT NOT NULL DEFAULT '[]'", extras_fee: 'REAL NOT NULL DEFAULT 0', promo_code: 'TEXT', promo_discount: 'REAL NOT NULL DEFAULT 0',
  credit_used: 'REAL NOT NULL DEFAULT 0', contract_text: 'TEXT',
});
addColumns('reviews', { reply: 'TEXT', replied_at: 'TEXT' });
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_referral ON users(referral_code)');

// Mishwar Key, live trip sharing, AI damage check, price alerts, assistant memory
addColumns('cars', { key_enabled: 'INTEGER NOT NULL DEFAULT 0', key_locked: 'INTEGER NOT NULL DEFAULT 1' });
addColumns('users', { agent_memory: 'TEXT' });
db.exec(`
CREATE TABLE IF NOT EXISTS key_events (
  id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id), car_id TEXT NOT NULL, user_id TEXT NOT NULL,
  action TEXT NOT NULL, lat REAL, lng REAL, prev_hash TEXT NOT NULL, hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS key_events_booking ON key_events(booking_id, created_at);
CREATE TABLE IF NOT EXISTS trip_shares (
  token_hash TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id), created_by TEXT NOT NULL,
  expires_at TEXT NOT NULL, revoked_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS trip_locations (
  booking_id TEXT NOT NULL REFERENCES bookings(id), lat REAL NOT NULL, lng REAL NOT NULL, speed REAL, at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS trip_locations_booking ON trip_locations(booking_id, at);
CREATE TABLE IF NOT EXISTS damage_checks (
  id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id), requested_by TEXT NOT NULL,
  mode TEXT NOT NULL, verdict TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS price_alerts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), city TEXT, type TEXT, min_seats INTEGER, max_day REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS price_alert_hits (
  alert_id TEXT NOT NULL, car_id TEXT NOT NULL, price REAL NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (alert_id, car_id, price)
);
`);

export const id = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

export const one = (sql, ...p) => db.prepare(sql).get(...p);
export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function notify(userId, title, body, data = null) {
  run('INSERT INTO notifications (id,user_id,title,body,data) VALUES (?,?,?,?,?)', id(), userId, title, body, data ? JSON.stringify(data) : null);
}
