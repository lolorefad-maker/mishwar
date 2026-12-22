import { config } from '../config.js';
import { all } from '../db.js';

export const INSURANCE = {
  basic: { perDay: 0, deductible: 500, label: { ar: 'أساسي (ضد الغير)', en: 'Basic (third party)' } },
  standard: { perDay: 6, deductible: 200, label: { ar: 'قياسي', en: 'Standard' } },
  premium: { perDay: 12, deductible: 0, label: { ar: 'شامل بدون تحمّل', en: 'Premium, zero deductible' } },
};

export const CANCEL_POLICIES = {
  flexible: { ar: 'مرن: استرداد كامل حتى 24 ساعة قبل الرحلة', en: 'Flexible: full refund up to 24h before the trip' },
  moderate: { ar: 'متوسط: استرداد كامل حتى 5 أيام قبل، بعدها 50%', en: 'Moderate: full refund up to 5 days before, then 50%' },
  strict: { ar: 'صارم: 50% حتى 7 أيام قبل، بعدها لا استرداد', en: 'Strict: 50% up to 7 days before, then no refund' },
};

export const round = (n) => Math.round(n * 100) / 100;

export function tripDays(startAt, endAt) {
  const ms = new Date(endAt) - new Date(startAt);
  return Math.max(1, Math.ceil((ms - 30 * 60e3) / 864e5)); // 30 minutes grace, same as the late-return policy
}

export const EXTRAS = {
  child_seat: { ar: 'كرسي أطفال', en: 'Child seat', per: 'trip' },
  gps: { ar: 'جهاز ملاحة', en: 'GPS', per: 'trip' },
  phone_mount: { ar: 'حامل موبايل', en: 'Phone mount', per: 'trip' },
  cooler: { ar: 'صندوق تبريد', en: 'Cooler box', per: 'trip' },
  roof_rack: { ar: 'حمّالة سقف', en: 'Roof rack', per: 'trip' },
  camping_kit: { ar: 'عدة تخييم', en: 'Camping kit', per: 'day' },
  unlimited_km: { ar: 'كيلومترات مفتوحة', en: 'Unlimited kilometres', per: 'day' },
  prepaid_fuel: { ar: 'وقود مدفوع مسبقاً', en: 'Prepaid fuel', per: 'trip' },
};

const JORDAN = 3 * 36e5; // UTC+3 all year
export const localDate = (d) => new Date(new Date(d).getTime() + JORDAN).toISOString().slice(0, 10);

/** Price of each trip day: a date override wins, then the weekend price (Fri/Sat), then the daily price. */
export function dailyPrices(car, startAt, days) {
  const first = localDate(startAt);
  const at = (i) => new Date(Date.parse(`${first}T00:00:00Z`) + i * 864e5);
  const overrides = car.id
    ? new Map(all('SELECT date, price FROM car_prices WHERE car_id = ? AND date BETWEEN ? AND ?', car.id, first, at(days - 1).toISOString().slice(0, 10)).map((r) => [r.date, r.price]))
    : new Map();
  return Array.from({ length: days }, (_, i) => {
    const date = at(i).toISOString().slice(0, 10);
    const weekend = [5, 6].includes(at(i).getUTCDay());
    return { date, price: overrides.get(date) ?? (weekend && car.weekend_price ? car.weekend_price : car.price_day) };
  });
}

/** Full, transparent price breakdown — the same function drives the app, the booking and the AI agent. */
export function quote(car, { startAt, endAt, insurancePlan = 'standard', delivery = false, extras = [], promo = null, credit = 0 }) {
  const days = tripDays(startAt, endAt);
  const daily = dailyPrices(car, startAt, days);
  const subtotal = round(daily.reduce((s, d) => s + d.price, 0));
  const discountRate = days >= 28 ? (car.discount_month ?? 0.25) : days >= 7 ? (car.discount_week ?? 0.1) : 0;
  const discount = round(subtotal * discountRate);
  const serviceFee = round((subtotal - discount) * config.rules.serviceFeeRate);
  const plan = INSURANCE[insurancePlan] || INSURANCE.standard;
  const insuranceFee = round(plan.perDay * days);
  const deliveryFee = delivery && car.delivery_available ? round(car.delivery_fee) : 0;
  const offered = JSON.parse(car.extras || '[]');
  const chosen = offered.filter((x) => extras.includes(x.key)).map((x) => {
    const per = EXTRAS[x.key].per;
    return { key: x.key, price: x.price, per, amount: round(x.price * (per === 'day' ? days : 1)) };
  });
  const extrasFee = round(chosen.reduce((s, x) => s + x.amount, 0));
  const promoDiscount = promo ? round(Math.min((subtotal - discount) * (promo.percent / 100), promo.max_discount)) : 0;
  const before = round(subtotal - discount + serviceFee + insuranceFee + deliveryFee + extrasFee - promoDiscount);
  const creditUsed = round(Math.min(Math.max(0, credit), before * 0.5)); // credit covers at most half of a trip
  return {
    days, priceDay: car.price_day, averageDay: round(subtotal / days), daily, subtotal, discount, discountRate, serviceFee,
    insurancePlan: plan === INSURANCE[insurancePlan] ? insurancePlan : 'standard',
    insuranceFee, deductible: plan.deductible, deliveryFee, extras: chosen, extrasFee,
    promoCode: promo?.code || null, promoDiscount, creditUsed, total: round(before - creditUsed),
    deposit: car.deposit, currency: 'JOD',
  };
}

export const HOST_COMMISSION = 0.15; // covers the insurance pool, support and payment fees
/** What the owner earns from a trip, before and after commission. Promos and credit are paid by Mishwar, not the owner. */
export function hostShare(b) {
  const gross = round(b.subtotal - b.discount + b.delivery_fee + b.extras_fee);
  return { gross, net: round(gross * (1 - HOST_COMMISSION)) };
}

/** Refund owed to the guest when they cancel. Host cancellations always refund in full. */
export function refundFor(booking, cancelledBy, at = new Date()) {
  const paid = booking.total;
  if (cancelledBy === 'host' || cancelledBy === 'admin') return paid;
  const hoursBefore = (new Date(booking.start_at) - at) / 36e5;
  const refundable = Math.max(0, paid - booking.service_fee); // service fee kept on guest cancellations
  switch (booking.cancel_policy) {
    case 'flexible': return hoursBefore >= 24 ? round(refundable) : round(refundable * 0.5);
    case 'strict': return hoursBefore >= 168 ? round(refundable * 0.5) : 0;
    default: return hoursBefore >= 120 ? round(refundable) : round(refundable * 0.5);
  }
}

/** Rule-based market price for a host listing (the agent explains it in plain words). */
export function suggestPrice({ type, year, city, make }) {
  const base = { economy: 22, sedan: 28, suv: 42, luxury: 85, van: 45, pickup: 40, electric: 38, sports: 110 }[type] || 30;
  const age = Math.max(0, new Date().getFullYear() - Number(year || 2018));
  const ageFactor = Math.max(0.65, 1 - age * 0.04);
  const cityFactor = { Aqaba: 1.15, Amman: 1.05, 'Dead Sea': 1.2 }[city] || 1;
  const brandFactor = /mercedes|bmw|lexus|porsche|range|audi|tesla/i.test(make || '') ? 1.35 : 1;
  const mid = Math.round(base * ageFactor * cityFactor * brandFactor);
  const month = new Date().getMonth();
  const season = [5, 6, 7].includes(month) ? 'summer' : [11, 0].includes(month) ? 'holidays' : 'normal';
  return { low: Math.round(mid * 0.85), recommended: mid, high: Math.round(mid * 1.2), season, currency: 'JOD' };
}
