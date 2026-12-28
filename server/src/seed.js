// Demo data. WARNING: wipes the database. Usage: npm run seed
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

for (const f of [config.dbFile, `${config.dbFile}-wal`, `${config.dbFile}-shm`]) if (fs.existsSync(f)) fs.rmSync(f);

const { run, id, one } = await import('./db.js');
const { hashPassword, encryptField, sha256 } = await import('./security/crypto.js');
const { publishDueReviews } = await import('./services/trust.js');
const { schedulePayout } = await import('./services/payments.js');
const { quote, hostShare } = await import('./services/pricing.js');

const PW = process.env.SEED_PASSWORD || 'Mishwar@2026';
const pw = hashPassword(PW);

const user = (name, email, extra = {}) => {
  const uid = id();
  run(`INSERT INTO users (id,email,name,password_hash,role,dob,license_issued,kyc_status,kyc_verified_at,bio,lang,created_at,phone)
       VALUES (?,?,?,?,?,?,?,?,datetime('now'),?,?,datetime('now','-200 days'),?)`,
  uid, email, name, pw, extra.role || 'user', extra.dob || '1992-04-10', '2012-06-01', extra.kyc || 'verified', extra.bio || null, 'ar', extra.phone || null);
  return uid;
};

const admin = user('Mishwar Admin', 'admin@mishwar.jo', { role: 'admin' });
const hosts = [
  user('Omar Haddad', 'omar@mishwar.jo', { bio: 'بحب السيارات النظيفة والمواعيد الدقيقة. عمّان - عبدون.', phone: '+962790000001' }),
  user('Lina Khoury', 'lina@mishwar.jo', { bio: 'Host in Aqaba — airport delivery available.', phone: '+962790000002' }),
  user('Yazan Al-Masri', 'yazan@mishwar.jo', { bio: 'سيارات عائلية وجيبات لرحلات وادي رم.', phone: '+962790000003' }),
  user('Rania Tamimi', 'rania@mishwar.jo', { bio: 'Electric & hybrid cars in Amman and Irbid.', phone: '+962790000004' }),
];
const guest = user('Sara Nasser', 'guest@mishwar.jo', { bio: 'بحب الرحلات بالأردن 🇯🇴', phone: '+962790000009' });
const guests = [guest, user('Khaled Odeh', 'khaled@mishwar.jo'), user('Dana Saleh', 'dana@mishwar.jo'), user('Fadi Zoubi', 'fadi@mishwar.jo')];
user('New User', 'new@mishwar.jo', { kyc: 'none' });

const CARS = [
  [0, 'Toyota', 'Camry', 2022, 'sedan', 'automatic', 'hybrid', 5, 'White', 'Amman', 'Abdoun', 31.95, 35.88, 32, 100, ['Bluetooth', 'Apple CarPlay', 'Rear camera', 'Cruise control'], 'Hybrid, very economical. Perfect for business trips in Amman.'],
  [0, 'Hyundai', 'Elantra', 2021, 'economy', 'automatic', 'petrol', 5, 'Grey', 'Amman', 'Khalda', 31.99, 35.83, 22, 80, ['Bluetooth', 'USB', 'A/C'], 'سيارة اقتصادية ونظيفة، مناسبة للمشاوير اليومية.'],
  [0, 'Mercedes-Benz', 'E-Class', 2021, 'luxury', 'automatic', 'petrol', 5, 'Black', 'Amman', 'Dabouq', 31.99, 35.81, 95, 400, ['Leather seats', 'Sunroof', 'Apple CarPlay', 'Parking sensors'], 'Executive comfort for weddings and VIP guests.'],
  [1, 'Kia', 'Picanto', 2023, 'economy', 'automatic', 'petrol', 4, 'Grey', 'Aqaba', 'City Center', 29.53, 35.0, 18, 60, ['A/C', 'Bluetooth'], 'Small and easy to park. Airport delivery available.'],
  [1, 'Toyota', 'Land Cruiser', 2020, 'suv', 'automatic', 'petrol', 7, 'Beige', 'Aqaba', 'Tala Bay', 29.42, 34.98, 75, 300, ['4x4', '7 seats', 'Cooler box', 'Roof rack'], 'Ready for Wadi Rum and desert roads (4x4 allowed on marked tracks).'],
  [1, 'Nissan', 'Sunny', 2022, 'economy', 'manual', 'petrol', 5, 'Grey', 'Aqaba', 'Al Shallaleh', 29.53, 35.01, 17, 60, ['A/C', 'USB'], 'Budget friendly for the beach.'],
  [2, 'Hyundai', 'Tucson', 2023, 'suv', 'automatic', 'petrol', 5, 'White', 'Amman', 'Tla Al Ali', 32.0, 35.86, 40, 150, ['Apple CarPlay', 'Rear camera', 'Lane assist'], 'SUV مريحة للعائلة ورحلات البحر الميت.'],
  [2, 'Kia', 'Carnival', 2022, 'van', 'automatic', 'diesel', 8, 'White', 'Amman', 'Sweileh', 32.02, 35.84, 55, 200, ['8 seats', 'Sliding doors', 'Rear A/C', 'Child seat'], 'Big family van — 8 seats, child seat on request.'],
  [2, 'Mitsubishi', 'L200', 2021, 'pickup', 'manual', 'diesel', 5, 'Black', 'Zarqa', 'New Zarqa', 32.07, 36.09, 35, 150, ['4x4', 'Tow hook'], 'Strong pickup for moving and farm trips.'],
  [3, 'Tesla', 'Model 3', 2023, 'electric', 'automatic', 'electric', 5, 'White', 'Amman', 'Shmeisani', 31.97, 35.9, 60, 250, ['Autopilot', 'Glass roof', 'Home charger cable'], 'Zero fuel cost. ~450 km range — Aqaba with one stop.'],
  [3, 'Toyota', 'Prius', 2020, 'electric', 'automatic', 'hybrid', 5, 'White', 'Irbid', 'University St.', 32.54, 35.85, 26, 80, ['Hybrid', 'Bluetooth', 'Rear camera'], 'Very low fuel use, great for students.'],
  [3, 'BYD', 'Atto 3', 2024, 'electric', 'automatic', 'electric', 5, 'Silver', 'Irbid', 'Al Husn', 32.48, 35.88, 38, 150, ['Panoramic roof', 'Fast charging', 'Apple CarPlay'], 'New electric SUV, quiet and smooth.'],
  [0, 'Volkswagen', 'Golf GTI', 2021, 'sports', 'automatic', 'petrol', 5, 'White', 'Amman', 'Sweifieh', 31.95, 35.86, 65, 300, ['Sport mode', 'Apple CarPlay'], 'Fun to drive. 25+ drivers only.'],
  [2, 'Toyota', 'Hilux', 2022, 'pickup', 'automatic', 'diesel', 5, 'Black', 'Madaba', 'Center', 31.72, 35.79, 42, 150, ['4x4', 'Bed cover'], 'Good for Dead Sea and Ma\'in hot springs roads.'],
  [1, 'Hyundai', 'Accent', 2022, 'economy', 'automatic', 'petrol', 5, 'Silver', 'Dead Sea', 'Hotels Road', 31.71, 35.58, 24, 80, ['A/C', 'Bluetooth'], 'Pick up from Dead Sea hotels.'],
  [3, 'Kia', 'Sportage', 2022, 'suv', 'automatic', 'hybrid', 5, 'Grey', 'Salt', 'Old Salt', 32.04, 35.73, 36, 150, ['Hybrid', 'Rear camera', 'Apple CarPlay'], 'Hybrid SUV, comfortable on mountain roads.'],
];

const carIds = CARS.map(([h, make, model, year, type, trans, fuel, seats, color, city, area, lat, lng, price, deposit, features, desc], i) => {
  const cid = id();
  run(`INSERT INTO cars (id,host_id,make,model,year,type,transmission,fuel,seats,color,plate_enc,city,area,lat,lng,price_day,deposit,
       delivery_available,delivery_fee,instant_book,mileage_limit,fuel_policy,cancel_policy,features,description,rules,status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active')`,
  cid, hosts[h], make, model, year, type, trans, fuel, seats, color, encryptField(`${10 + i}-${12345 + i * 7}`), city, area, lat, lng, price, deposit,
  i % 3 === 0 ? 1 : 0, i % 3 === 0 ? 7 : 0, type === 'luxury' || type === 'sports' ? 0 : 1, type === 'suv' ? 300 : 250,
  'same_level', ['flexible', 'moderate', 'strict'][i % 3], JSON.stringify(features), desc, 'ممنوع التدخين · No smoking. No pets without asking.');
  // Owner pricing and add-ons, so the calendar, weekend prices and extras have something to show
  const extras = [{ key: 'child_seat', price: 5 }, { key: 'phone_mount', price: 2 }, { key: 'unlimited_km', price: 6 }];
  if (type === 'suv' || type === 'pickup') extras.push({ key: 'cooler', price: 4 }, { key: 'camping_kit', price: 8 });
  run('UPDATE cars SET weekend_price = ?, buffer_hours = ?, extras = ? WHERE id = ?', i % 2 ? Math.round(price * 1.15) : null, i % 4 === 0 ? 2 : 0, JSON.stringify(extras), cid);
  return cid;
});
// Real photos for the demo cars (server/demo-photos, licences in credits.json there). A missing photo falls back to the drawn car.
const photoDir = new URL('../demo-photos/', import.meta.url);
CARS.forEach(([, make, model], i) => {
  const file = new URL(`${make}-${model}.jpg`.toLowerCase().replaceAll(' ', '-'), photoDir);
  if (!fs.existsSync(file)) return;
  const name = `demo-${path.basename(file.pathname)}`;
  fs.copyFileSync(file, path.join(config.dataDir, 'public', name));
  run('INSERT INTO car_photos (id,car_id,name,sort) VALUES (?,?,?,0)', id(), carIds[i], name);
});

run("INSERT INTO promos (code,percent,max_discount,first_trip_only) VALUES ('MISHWAR10',10,15,0), ('AHLAN20',20,20,1)");
run('UPDATE users SET credit = 5, points = 240 WHERE id = ?', guest);

// Past trips with two-way reviews so ratings and badges are real
const comments = [
  ['السيارة نظيفة جداً والمالك محترم ودقيق بالمواعيد 👌', 'Great guest, returned the car clean and on time.'],
  ['Exactly like the photos. Smooth pick-up.', 'محترم وملتزم بكل الشروط.'],
  ['تجربة ممتازة، أكيد رح أرجع أستأجر منه.', 'Very careful driver, recommended.'],
  ['Car was good but pick-up was 15 min late.', 'Good communication.'],
];
let k = 0;
for (let i = 0; i < carIds.length; i++) {
  const car = CARS[i];
  for (let t = 0; t < 2 + (i % 3); t++) {
    const g = guests[(i + t) % guests.length];
    const daysAgo = 20 + i * 6 + t * 9;
    const start = new Date(Date.now() - daysAgo * 864e5); const end = new Date(start.getTime() + (2 + (t % 3)) * 864e5);
    const q = quote({ price_day: car[13], deposit: car[14], delivery_available: 0, delivery_fee: 0 }, { startAt: start.toISOString(), endAt: end.toISOString() });
    const bid = id();
    run(`INSERT INTO bookings (id,car_id,guest_id,host_id,start_at,end_at,days,price_day,subtotal,discount,service_fee,insurance_plan,insurance_fee,
         delivery_fee,total,deposit,status,cancel_policy,approved_at,paid_at,completed_at,guest_signed_at,host_signed_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'completed','moderate',?,?,?,?,?)`,
    bid, carIds[i], g, hosts[car[0]], start.toISOString(), end.toISOString(), q.days, q.priceDay, q.subtotal, q.discount, q.serviceFee, q.insurancePlan, q.insuranceFee,
    0, q.total, q.deposit, start.toISOString(), start.toISOString(), end.toISOString(), start.toISOString(), start.toISOString());
    const c = comments[k++ % comments.length];
    const gr = (i + t) % 5 === 4 ? 4 : 5;
    run('INSERT INTO reviews (id,booking_id,author_id,target_user_id,car_id,direction,rating,scores,comment) VALUES (?,?,?,?,?,?,?,?,?)',
      id(), bid, g, hosts[car[0]], carIds[i], 'guest_to_host', gr, JSON.stringify({ cleanliness: 5, accuracy: gr, communication: 5, punctuality: gr }), c[0]);
    run('INSERT INTO reviews (id,booking_id,author_id,target_user_id,direction,rating,scores,comment) VALUES (?,?,?,?,?,?,?,?)',
      id(), bid, hosts[car[0]], g, 'host_to_guest', 5, JSON.stringify({ care: 5, punctuality: 5, communication: 5, rules: 5 }), c[1]);
    schedulePayout({ id: bid, host_id: hosts[car[0]] }, 'trip', hostShare({ subtotal: q.subtotal, discount: q.discount, delivery_fee: 0, extras_fee: 0 }).net, -1);
    run('UPDATE cars SET trips_count = trips_count + 1 WHERE id = ?', carIds[i]);
  }
}
publishDueReviews();

// One live trip for Sara so live sharing can be tried.
{
  const car = one("SELECT * FROM cars WHERE type IN ('suv','electric','luxury') AND host_id != ? ORDER BY price_day LIMIT 1", guest);
  const start = new Date(Date.now() - 2 * 36e5); const end = new Date(start.getTime() + 3 * 864e5);
  const q = quote(car, { startAt: start.toISOString(), endAt: end.toISOString() });
  const bid = id(); const at = start.toISOString();
  run(`INSERT INTO bookings (id,car_id,guest_id,host_id,start_at,end_at,days,price_day,subtotal,discount,service_fee,insurance_plan,insurance_fee,
       delivery_fee,total,deposit,status,cancel_policy,approved_at,paid_at,started_at,guest_signed_at,host_signed_at,contract_hash)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?,?,?,?,?,?)`,
  bid, car.id, guest, car.host_id, at, end.toISOString(), q.days, q.priceDay, q.subtotal, q.discount, q.serviceFee, q.insurancePlan, q.insuranceFee,
  0, q.total, q.deposit, car.cancel_policy, at, at, at, at, at, sha256(`demo-contract-${bid}`));
  run("INSERT INTO inspections (id,booking_id,phase,by_user,odometer,fuel_level,notes,photos,chain_hash,created_at) VALUES (?,?,'checkin',?,?,?,?,'[]',?,?)",
    id(), bid, guest, 48210, 90, 'Demo pick-up', sha256(`demo-checkin-${bid}`), at);
}

console.log(`Seeded ${carIds.length} cars, ${hosts.length} hosts, ${guests.length + 1} renters.`);
console.log(`Demo accounts (password: ${PW}): guest@mishwar.jo · omar@mishwar.jo (host) · admin@mishwar.jo (admin) · new@mishwar.jo (not verified)`);
void admin;
