import { distanceM } from '../routes/live.js';

/**
 * Road-trip planning data for Jordan. Distances are estimates (straight line × 1.3 for the roads),
 * fuel prices are a planning number, not a quote: the assistant always says so.
 */
export const PLACES = {
  Amman: { ar: 'عمّان', lat: 31.95, lng: 35.91 },
  Aqaba: { ar: 'العقبة', lat: 29.53, lng: 35.0, tip: { ar: 'الطريق الصحراوي سريع وطويل: سيارة مريحة مع مكيف قوي. انتبه للرادارات.', en: 'The Desert Highway is long and fast: pick a comfortable car with strong A/C. Watch the speed cameras.' } },
  'Wadi Rum': { ar: 'وادي رم', lat: 29.57, lng: 35.42, tip: { ar: 'الرمل داخل المحمية بده دفع رباعي مع دليل محلي. السيارة العادية بتوصل لمركز الزوار بس.', en: 'Inside the reserve the sand needs a 4x4 with a local guide; a normal car only reaches the visitor centre.' } },
  Petra: { ar: 'البترا', lat: 30.33, lng: 35.44, tip: { ar: 'طريق الملوك أحلى بس أبطأ ومنعطفاته كثيرة. خليك ببنزين كافي قبل الطفيلة.', en: 'The King\'s Highway is prettier but slow and winding. Fill up before Tafilah.' } },
  'Dead Sea': { ar: 'البحر الميت', lat: 31.72, lng: 35.59, tip: { ar: 'نزلة طويلة: استعمل الغيار الواطي بدل البريك. الحرارة عالية بالصيف.', en: 'A long descent: use a low gear rather than the brakes. Very hot in summer.' } },
  Jerash: { ar: 'جرش', lat: 32.28, lng: 35.9 },
  Ajloun: { ar: 'عجلون', lat: 32.33, lng: 35.75, tip: { ar: 'طرق جبلية ضيقة، بالشتا ممكن ثلج.', en: 'Narrow mountain roads; snow is possible in winter.' } },
  Irbid: { ar: 'إربد', lat: 32.55, lng: 35.85 },
  'Umm Qais': { ar: 'أم قيس', lat: 32.65, lng: 35.68 },
  Madaba: { ar: 'مادبا', lat: 31.72, lng: 35.79 },
  Karak: { ar: 'الكرك', lat: 31.18, lng: 35.7 },
  Dana: { ar: 'ضانا', lat: 30.67, lng: 35.61, tip: { ar: 'الطريق للمحمية منحدر وحاد: سيارة بمحرك قوي أريح.', en: 'The road down to the reserve is steep: a stronger engine is easier.' } },
  "Ma'in": { ar: 'حمامات ماعين', lat: 31.6, lng: 35.62, tip: { ar: 'نزلة حادة كثير، انتبه للفرامل.', en: 'A very steep descent; go easy on the brakes.' } },
  Salt: { ar: 'السلط', lat: 32.04, lng: 35.73 },
  Zarqa: { ar: 'الزرقاء', lat: 32.07, lng: 36.09 },
  Mafraq: { ar: 'المفرق', lat: 32.34, lng: 36.21 },
};
export const PLACE_NAMES = Object.keys(PLACES);
export const PLACE_WORDS = {
  Aqaba: ['العقبة', 'عقبة', 'aqaba'], 'Wadi Rum': ['وادي رم', 'رم', 'wadi rum'], Petra: ['البترا', 'بترا', 'petra'], 'Dead Sea': ['البحر الميت', 'الميت', 'dead sea'],
  Jerash: ['جرش', 'jerash'], Ajloun: ['عجلون', 'ajloun'], Irbid: ['إربد', 'اربد', 'irbid'], 'Umm Qais': ['أم قيس', 'ام قيس', 'umm qais'], Madaba: ['مادبا', 'madaba'],
  Karak: ['الكرك', 'karak'], Dana: ['ضانا', 'dana'], "Ma'in": ['ماعين', "ma'in", 'main hot'], Salt: ['السلط', 'salt'], Zarqa: ['الزرقاء', 'zarqa'], Mafraq: ['المفرق', 'mafraq'], Amman: ['عمان', 'عمّان', 'amman'],
};

export const PETROL_JOD_L = 0.85; // planning number for 90-octane; real price changes monthly
export const KWH_JOD = 0.12;
export const USE = { economy: 6, sedan: 7, electric: 16, suv: 10, luxury: 11, van: 11, pickup: 12, sports: 12 }; // L/100 km, kWh/100 km for electric

/** Distance, time and fuel for a return trip, and which car types fit. */
export function planTrip({ from = 'Amman', to, days = 1, passengers = 2 }) {
  const a = PLACES[from] || PLACES.Amman; const b = PLACES[to];
  if (!b) return { error: `Unknown place. Known: ${PLACE_NAMES.join(', ')}` };
  const oneWay = Math.round((distanceM(a, b) / 1000) * 1.3);
  const total = oneWay * 2 + Math.min(days, 14) * 25; // + some local driving each day
  const hours = Math.round((oneWay / 85) * 10) / 10;
  const fuel = Object.fromEntries(Object.entries(USE).map(([type, per100]) => [type, Math.round((total / 100) * per100 * (type === 'electric' ? KWH_JOD : PETROL_JOD_L) * 10) / 10]));
  const fits = [
    ...(passengers >= 5 ? ['van', 'suv'] : []),
    ...(to === 'Wadi Rum' ? ['suv', 'pickup'] : []),
    ...(oneWay > 150 ? ['sedan', 'suv', 'electric'] : ['economy', 'sedan', 'electric']),
  ];
  return {
    from, to, to_ar: b.ar, one_way_km: oneWay, round_trip_km_estimate: total, drive_hours_one_way: hours,
    fuel_cost_jod_estimate_by_type: fuel, fuel_price_note: `Planning estimate at ${PETROL_JOD_L} JOD/L petrol; real prices change monthly.`,
    good_car_types: [...new Set(fits)].slice(0, 3), min_seats: passengers >= 5 ? 7 : passengers >= 4 ? 5 : undefined,
    mileage_note: total / Math.max(days, 1) > 250 ? 'Over 250 km/day: pick a car with a higher limit or the unlimited-km add-on.' : 'Fits the usual 250 km/day limit.',
    tip: b.tip,
  };
}
