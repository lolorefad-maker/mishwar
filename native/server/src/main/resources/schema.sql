-- Works on MySQL 8+ and on H2 in MySQL mode. Times are ISO-8601 UTC text, so they sort and compare correctly.
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(40) PRIMARY KEY, email VARCHAR(160) UNIQUE, phone VARCHAR(20), name VARCHAR(80) NOT NULL,
  password_hash VARCHAR(255), apple_sub VARCHAR(190) UNIQUE, role VARCHAR(10) NOT NULL DEFAULT 'user',
  dob VARCHAR(10), license_issued VARCHAR(10), kyc_status VARCHAR(12) NOT NULL DEFAULT 'none', kyc_note VARCHAR(300),
  kyc_submitted_at VARCHAR(30), kyc_verified_at VARCHAR(30), totp_secret_enc VARCHAR(255), totp_enabled INT NOT NULL DEFAULT 0,
  failed_logins INT NOT NULL DEFAULT 0, locked_until VARCHAR(30), points INT NOT NULL DEFAULT 0, bio VARCHAR(400),
  lang VARCHAR(2) NOT NULL DEFAULT 'ar', ai_consent_at VARCHAR(30), created_at VARCHAR(30) NOT NULL, deleted_at VARCHAR(30),
  credit DECIMAL(10,2) NOT NULL DEFAULT 0, referral_code VARCHAR(12) UNIQUE, referred_by VARCHAR(40), referral_paid INT NOT NULL DEFAULT 0,
  payout_enc VARCHAR(400), payout_hint VARCHAR(40)
);
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id VARCHAR(40) PRIMARY KEY, user_id VARCHAR(40) NOT NULL, family VARCHAR(40) NOT NULL, token_hash VARCHAR(64) NOT NULL UNIQUE,
  device VARCHAR(120), created_at VARCHAR(30) NOT NULL, expires_at VARCHAR(30) NOT NULL, revoked_at VARCHAR(30),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS cars (
  id VARCHAR(40) PRIMARY KEY, host_id VARCHAR(40) NOT NULL, make VARCHAR(30) NOT NULL, model VARCHAR(40) NOT NULL, year INT NOT NULL,
  type VARCHAR(12) NOT NULL, transmission VARCHAR(12) NOT NULL, fuel VARCHAR(12) NOT NULL, seats INT NOT NULL, color VARCHAR(20),
  plate_enc VARCHAR(255), city VARCHAR(20) NOT NULL, area VARCHAR(60), lat DOUBLE, lng DOUBLE,
  price_day DECIMAL(10,2) NOT NULL, deposit DECIMAL(10,2) NOT NULL DEFAULT 100, delivery_available INT NOT NULL DEFAULT 0, delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  instant_book INT NOT NULL DEFAULT 1, mileage_limit INT NOT NULL DEFAULT 250, fuel_policy VARCHAR(16) NOT NULL DEFAULT 'same_level',
  cancel_policy VARCHAR(12) NOT NULL DEFAULT 'moderate', features TEXT NOT NULL, description TEXT, rules TEXT,
  status VARCHAR(12) NOT NULL DEFAULT 'pending', rating_avg DOUBLE NOT NULL DEFAULT 0, rating_count INT NOT NULL DEFAULT 0, trips_count INT NOT NULL DEFAULT 0,
  created_at VARCHAR(30) NOT NULL, deleted_at VARCHAR(30),
  weekend_price DECIMAL(10,2), discount_week DOUBLE NOT NULL DEFAULT 0.1, discount_month DOUBLE NOT NULL DEFAULT 0.25,
  min_days INT NOT NULL DEFAULT 1, max_days INT NOT NULL DEFAULT 60, notice_hours INT NOT NULL DEFAULT 1, buffer_hours INT NOT NULL DEFAULT 0,
  extra_km_price DECIMAL(6,3) NOT NULL DEFAULT 0.15, extras TEXT NOT NULL,
  FOREIGN KEY (host_id) REFERENCES users(id), INDEX cars_city (city, status)
);
CREATE TABLE IF NOT EXISTS kyc_docs (
  id VARCHAR(40) PRIMARY KEY, user_id VARCHAR(40) NOT NULL, car_id VARCHAR(40), kind VARCHAR(20) NOT NULL, file_path VARCHAR(60),
  sha256 VARCHAR(64) NOT NULL, mime VARCHAR(20) NOT NULL, created_at VARCHAR(30) NOT NULL, purged_at VARCHAR(30),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS car_photos (
  id VARCHAR(40) PRIMARY KEY, car_id VARCHAR(40) NOT NULL, name VARCHAR(60) NOT NULL, sort INT NOT NULL DEFAULT 0, FOREIGN KEY (car_id) REFERENCES cars(id)
);
CREATE TABLE IF NOT EXISTS car_blocks (
  id VARCHAR(40) PRIMARY KEY, car_id VARCHAR(40) NOT NULL, start_at VARCHAR(30) NOT NULL, end_at VARCHAR(30) NOT NULL, FOREIGN KEY (car_id) REFERENCES cars(id)
);
CREATE TABLE IF NOT EXISTS car_prices (
  car_id VARCHAR(40) NOT NULL, date VARCHAR(10) NOT NULL, price DECIMAL(10,2) NOT NULL, PRIMARY KEY (car_id, date), FOREIGN KEY (car_id) REFERENCES cars(id)
);
CREATE TABLE IF NOT EXISTS bookings (
  id VARCHAR(40) PRIMARY KEY, car_id VARCHAR(40) NOT NULL, guest_id VARCHAR(40) NOT NULL, host_id VARCHAR(40) NOT NULL,
  start_at VARCHAR(30) NOT NULL, end_at VARCHAR(30) NOT NULL, days INT NOT NULL,
  price_day DECIMAL(10,2) NOT NULL, subtotal DECIMAL(10,2) NOT NULL, discount DECIMAL(10,2) NOT NULL, service_fee DECIMAL(10,2) NOT NULL,
  insurance_plan VARCHAR(12) NOT NULL, insurance_fee DECIMAL(10,2) NOT NULL, delivery_fee DECIMAL(10,2) NOT NULL, total DECIMAL(10,2) NOT NULL, deposit DECIMAL(10,2) NOT NULL,
  delivery_address VARCHAR(200), status VARCHAR(12) NOT NULL, cancel_policy VARCHAR(12) NOT NULL, risk_score INT NOT NULL DEFAULT 0, risk_flags TEXT NOT NULL,
  contract_hash VARCHAR(64), contract_text TEXT, guest_signed_at VARCHAR(30), host_signed_at VARCHAR(30),
  refund_amount DECIMAL(10,2), cancelled_by VARCHAR(10), cancel_reason VARCHAR(300),
  extras TEXT NOT NULL, extras_fee DECIMAL(10,2) NOT NULL DEFAULT 0, promo_code VARCHAR(20), promo_discount DECIMAL(10,2) NOT NULL DEFAULT 0, credit_used DECIMAL(10,2) NOT NULL DEFAULT 0,
  created_at VARCHAR(30) NOT NULL, approved_at VARCHAR(30), paid_at VARCHAR(30), started_at VARCHAR(30), completed_at VARCHAR(30), cancelled_at VARCHAR(30),
  FOREIGN KEY (car_id) REFERENCES cars(id), FOREIGN KEY (guest_id) REFERENCES users(id), FOREIGN KEY (host_id) REFERENCES users(id), INDEX bookings_car (car_id, status)
);
CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, kind VARCHAR(30) NOT NULL, amount DECIMAL(10,2) NOT NULL, status VARCHAR(12) NOT NULL,
  provider VARCHAR(20) NOT NULL, provider_ref VARCHAR(80), idempotency_key VARCHAR(160) UNIQUE, created_at VARCHAR(30) NOT NULL, FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
CREATE TABLE IF NOT EXISTS payouts (
  id VARCHAR(40) PRIMARY KEY, host_id VARCHAR(40) NOT NULL, booking_id VARCHAR(40) NOT NULL, kind VARCHAR(60) NOT NULL, amount DECIMAL(10,2) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'scheduled', due_at VARCHAR(30) NOT NULL, paid_at VARCHAR(30), created_at VARCHAR(30) NOT NULL,
  UNIQUE (booking_id, kind), FOREIGN KEY (host_id) REFERENCES users(id), FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
CREATE TABLE IF NOT EXISTS trip_changes (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, by_user VARCHAR(40) NOT NULL, new_start VARCHAR(30) NOT NULL, new_end VARCHAR(30) NOT NULL,
  new_total DECIMAL(10,2) NOT NULL, diff DECIMAL(10,2) NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'pending', amendment_hash VARCHAR(64),
  created_at VARCHAR(30) NOT NULL, decided_at VARCHAR(30), FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
CREATE TABLE IF NOT EXISTS booking_drivers (
  booking_id VARCHAR(40) NOT NULL, user_id VARCHAR(40) NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'invited', created_at VARCHAR(30) NOT NULL,
  PRIMARY KEY (booking_id, user_id), FOREIGN KEY (booking_id) REFERENCES bookings(id), FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS trip_charges (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, kind VARCHAR(12) NOT NULL, amount DECIMAL(10,2) NOT NULL, note VARCHAR(600),
  status VARCHAR(12) NOT NULL DEFAULT 'pending', dispute_reason VARCHAR(800), created_at VARCHAR(30) NOT NULL, decided_at VARCHAR(30), FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
CREATE TABLE IF NOT EXISTS promos (
  code VARCHAR(20) PRIMARY KEY, percent DOUBLE NOT NULL, max_discount DECIMAL(10,2) NOT NULL, first_trip_only INT NOT NULL DEFAULT 0, expires_at VARCHAR(30), active INT NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS inspections (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, phase VARCHAR(10) NOT NULL, by_user VARCHAR(40) NOT NULL, odometer INT, fuel_level INT, notes VARCHAR(800),
  photos TEXT NOT NULL, lat DOUBLE, lng DOUBLE, chain_hash VARCHAR(64) NOT NULL, created_at VARCHAR(30) NOT NULL, FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
CREATE TABLE IF NOT EXISTS messages (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, sender_id VARCHAR(40) NOT NULL, body TEXT NOT NULL, flagged INT NOT NULL DEFAULT 0, created_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id), INDEX messages_sender (sender_id, created_at)
);
CREATE TABLE IF NOT EXISTS reviews (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, author_id VARCHAR(40) NOT NULL, target_user_id VARCHAR(40) NOT NULL, car_id VARCHAR(40), direction VARCHAR(16) NOT NULL,
  rating INT NOT NULL, scores VARCHAR(200) NOT NULL, comment TEXT, hidden INT NOT NULL DEFAULT 0, reply TEXT, replied_at VARCHAR(30), created_at VARCHAR(30) NOT NULL, published_at VARCHAR(30),
  UNIQUE (booking_id, author_id), FOREIGN KEY (booking_id) REFERENCES bookings(id), INDEX reviews_car (car_id), INDEX reviews_target (target_user_id)
);
CREATE TABLE IF NOT EXISTS reports (
  id VARCHAR(40) PRIMARY KEY, reporter_id VARCHAR(40) NOT NULL, target_type VARCHAR(10) NOT NULL, target_id VARCHAR(64) NOT NULL, reason VARCHAR(30) NOT NULL, details TEXT,
  status VARCHAR(12) NOT NULL DEFAULT 'open', resolution VARCHAR(300), created_at VARCHAR(30) NOT NULL
);
CREATE TABLE IF NOT EXISTS blocks (blocker_id VARCHAR(40) NOT NULL, blocked_id VARCHAR(40) NOT NULL, created_at VARCHAR(30) NOT NULL, PRIMARY KEY (blocker_id, blocked_id));
CREATE TABLE IF NOT EXISTS favorites (user_id VARCHAR(40) NOT NULL, car_id VARCHAR(40) NOT NULL, PRIMARY KEY (user_id, car_id));
CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(40) PRIMARY KEY, user_id VARCHAR(40) NOT NULL, title VARCHAR(160) NOT NULL, body VARCHAR(600) NOT NULL, data VARCHAR(300), read_at VARCHAR(30), created_at VARCHAR(30) NOT NULL,
  INDEX notifications_user (user_id, created_at)
);
CREATE TABLE IF NOT EXISTS claims (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, opened_by VARCHAR(40) NOT NULL, amount DECIMAL(10,2) NOT NULL, description TEXT NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'open', resolution VARCHAR(300), created_at VARCHAR(30) NOT NULL
);
CREATE TABLE IF NOT EXISTS incidents (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40), user_id VARCHAR(40) NOT NULL, kind VARCHAR(12) NOT NULL, lat DOUBLE, lng DOUBLE, notes VARCHAR(600), created_at VARCHAR(30) NOT NULL
);
CREATE TABLE IF NOT EXISTS agent_usage (user_id VARCHAR(40) NOT NULL, day VARCHAR(10) NOT NULL, used INT NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
CREATE TABLE IF NOT EXISTS audit_log (
  seq BIGINT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(40), action VARCHAR(60) NOT NULL, target VARCHAR(200), ip VARCHAR(60), meta TEXT, created_at VARCHAR(30) NOT NULL,
  prev_hash VARCHAR(64) NOT NULL, hash VARCHAR(64) NOT NULL
);
-- One row, locked by every writer, so two requests can never both continue from the same last entry.
CREATE TABLE IF NOT EXISTS audit_head (id INT PRIMARY KEY, hash VARCHAR(64) NOT NULL);
INSERT IGNORE INTO audit_head (id, hash) VALUES (1, 'GENESIS');
-- ---------------- Live trips, price alerts and what the assistant remembers ----------------
-- Only a hash of the link's token is stored, so a copy of the database cannot open anyone's trip.
CREATE TABLE IF NOT EXISTS trip_shares (
  token_hash VARCHAR(64) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, created_by VARCHAR(40) NOT NULL, expires_at VARCHAR(30) NOT NULL, revoked_at VARCHAR(30), created_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
CREATE TABLE IF NOT EXISTS trip_locations (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, lat DOUBLE NOT NULL, lng DOUBLE NOT NULL, speed DOUBLE, seen_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id), INDEX trip_locations_booking (booking_id, seen_at)
);
CREATE TABLE IF NOT EXISTS damage_checks (
  id VARCHAR(40) PRIMARY KEY, booking_id VARCHAR(40) NOT NULL, requested_by VARCHAR(40) NOT NULL, check_mode VARCHAR(10) NOT NULL, verdict VARCHAR(10) NOT NULL, details TEXT NOT NULL, created_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id)
);
CREATE TABLE IF NOT EXISTS price_alerts (
  id VARCHAR(40) PRIMARY KEY, user_id VARCHAR(40) NOT NULL, city VARCHAR(20), type VARCHAR(12), min_seats INT, max_day DECIMAL(10,2), created_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS price_alert_hits (
  alert_id VARCHAR(40) NOT NULL, car_id VARCHAR(40) NOT NULL, price DECIMAL(10,2) NOT NULL, PRIMARY KEY (alert_id, car_id, price), FOREIGN KEY (alert_id) REFERENCES price_alerts(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS agent_memory (user_id VARCHAR(40) PRIMARY KEY, prefs TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id));
