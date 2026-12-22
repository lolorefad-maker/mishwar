package jo.mishwar.service;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import org.springframework.stereotype.Component;

/** Every price in the app comes from here: search, booking, trip changes and the assistant. */
@Component
public record Pricing(Db db) {
    public static final Map<String, Map<String, Object>> INSURANCE = new LinkedHashMap<>();
    public static final Map<String, Map<String, Object>> CANCEL = new LinkedHashMap<>();
    public static final Map<String, Map<String, Object>> EXTRAS = new LinkedHashMap<>();
    static {
        INSURANCE.put("basic", J.obj("perDay", 0, "deductible", 500, "label", J.obj("ar", "أساسي (ضد الغير)", "en", "Basic (third party)")));
        INSURANCE.put("standard", J.obj("perDay", 6, "deductible", 200, "label", J.obj("ar", "قياسي", "en", "Standard")));
        INSURANCE.put("premium", J.obj("perDay", 12, "deductible", 0, "label", J.obj("ar", "شامل بدون تحمّل", "en", "Premium, zero deductible")));
        CANCEL.put("flexible", J.obj("ar", "مرن: استرداد كامل حتى 24 ساعة قبل الرحلة", "en", "Flexible: full refund up to 24h before the trip"));
        CANCEL.put("moderate", J.obj("ar", "متوسط: استرداد كامل حتى 5 أيام قبل، بعدها 50%", "en", "Moderate: full refund up to 5 days before, then 50%"));
        CANCEL.put("strict", J.obj("ar", "صارم: 50% حتى 7 أيام قبل، بعدها لا استرداد", "en", "Strict: 50% up to 7 days before, then no refund"));
        EXTRAS.put("child_seat", J.obj("ar", "كرسي أطفال", "en", "Child seat", "per", "trip"));
        EXTRAS.put("gps", J.obj("ar", "جهاز ملاحة", "en", "GPS", "per", "trip"));
        EXTRAS.put("phone_mount", J.obj("ar", "حامل موبايل", "en", "Phone mount", "per", "trip"));
        EXTRAS.put("cooler", J.obj("ar", "صندوق تبريد", "en", "Cooler box", "per", "trip"));
        EXTRAS.put("roof_rack", J.obj("ar", "حمّالة سقف", "en", "Roof rack", "per", "trip"));
        EXTRAS.put("camping_kit", J.obj("ar", "عدة تخييم", "en", "Camping kit", "per", "day"));
        EXTRAS.put("unlimited_km", J.obj("ar", "كيلومترات مفتوحة", "en", "Unlimited kilometres", "per", "day"));
        EXTRAS.put("prepaid_fuel", J.obj("ar", "وقود مدفوع مسبقاً", "en", "Prepaid fuel", "per", "trip"));
    }
    public static Map<String, Object> extraLabel(Object key) { return J.obj("ar", EXTRAS.get(key).get("ar"), "en", EXTRAS.get(key).get("en")); }

    public record Options(String start, String end, String plan, boolean delivery, List<String> extras, Row promo, double credit) {
        public static Options basic(String start, String end, String plan) { return new Options(start, end, plan, false, List.of(), null, 0); }
    }
    public record Quote(int days, double priceDay, double averageDay, List<Map<String, Object>> daily, double subtotal, double discount, double discountRate, double serviceFee,
                        String insurancePlan, double insuranceFee, int deductible, double deliveryFee, List<Map<String, Object>> extras, double extrasFee,
                        String promoCode, double promoDiscount, double creditUsed, double total, double deposit, String currency) {}

    public static double round(double n) { return Math.round(n * 100) / 100.0; }

    /** Days are 24 hours from pick-up, with the same 30 minutes of grace as a late return. */
    public static int tripDays(String start, String end) { return (int) Math.max(1, Math.ceil((Time.ms(end) - Time.ms(start) - 30 * 60e3) / 864e5)); }

    /** A date price wins, then the weekend price (Friday and Saturday), then the daily price. */
    private List<Map<String, Object>> daily(Row car, String start, int days) {
        LocalDate first = Time.jordanDate(start);
        Map<String, Double> special = new HashMap<>();
        if (car.has("id")) for (Row r : db.all("SELECT date, price FROM car_prices WHERE car_id = ? AND date BETWEEN ? AND ?", car.get("id"), first.toString(), first.plusDays(days - 1).toString())) special.put(r.str("date"), r.num("price"));
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < days; i++) {
            LocalDate d = first.plusDays(i);
            boolean weekend = d.getDayOfWeek() == DayOfWeek.FRIDAY || d.getDayOfWeek() == DayOfWeek.SATURDAY;
            double usual = weekend && car.num("weekend_price") > 0 ? car.num("weekend_price") : car.num("price_day");
            out.add(J.obj("date", d.toString(), "price", special.getOrDefault(d.toString(), usual)));
        }
        return out;
    }

    public Quote quote(Row car, Options o) { return quote(car, J.list(car.str("extras")), o); }

    /** offered: the extras and their prices. A trip change passes the ones agreed at booking, not today's. */
    public Quote quote(Row car, List<Map<String, Object>> offered, Options o) {
        int days = tripDays(o.start, o.end);
        List<Map<String, Object>> daily = daily(car, o.start, days);
        double subtotal = round(daily.stream().mapToDouble(d -> J.num(d.get("price"))).sum());
        double rate = days >= 28 ? car.num("discount_month") : days >= 7 ? car.num("discount_week") : 0;
        double discount = round(subtotal * rate);
        double service = round((subtotal - discount) * Settings.SERVICE_FEE_RATE);
        Map<String, Object> plan = INSURANCE.get(o.plan);
        double insurance = round(J.num(plan.get("perDay")) * days);
        double delivery = o.delivery && car.flag("delivery_available") ? round(car.num("delivery_fee")) : 0;
        List<Map<String, Object>> chosen = new ArrayList<>();
        for (Map<String, Object> x : offered) if (o.extras.contains(x.get("key"))) {
            Object per = EXTRAS.get(x.get("key")).get("per"); double price = J.num(x.get("price"));
            chosen.add(J.obj("key", x.get("key"), "price", price, "per", per, "amount", round(price * ("day".equals(per) ? days : 1))));
        }
        double extras = round(chosen.stream().mapToDouble(x -> J.num(x.get("amount"))).sum());
        double promo = o.promo == null ? 0 : round(Math.min((subtotal - discount) * o.promo.num("percent") / 100, o.promo.num("max_discount")));
        double before = round(subtotal - discount + service + insurance + delivery + extras - promo);
        double credit = round(Math.min(Math.max(0, o.credit), Math.floor(before * 50) / 100)); // credit covers at most half of a trip
        return new Quote(days, car.num("price_day"), round(subtotal / days), daily, subtotal, discount, rate, service, o.plan, insurance, (int) J.num(plan.get("deductible")), delivery,
            chosen, extras, o.promo == null ? null : o.promo.str("code"), promo, credit, round(before - credit), car.num("deposit"), "JOD");
    }

    /** What the owner earns, before and after commission. Promos and credit are paid by Mishwar, not the owner. */
    public static double gross(Row b) { return round(b.num("subtotal") - b.num("discount") + b.num("delivery_fee") + b.num("extras_fee")); }
    public static double net(Row b) { return round(gross(b) * (1 - Settings.HOST_COMMISSION)); }

    /** Refund owed when a confirmed trip is cancelled. An owner's cancellation always refunds everything. */
    public static double refund(Row b, String by) {
        double paid = b.num("total");
        if (!"guest".equals(by)) return paid;
        double hours = (Time.ms(b.str("start_at")) - System.currentTimeMillis()) / 36e5;
        double base = Math.max(0, paid - b.num("service_fee"));
        return switch (b.str("cancel_policy")) {
            case "flexible" -> round(hours >= 24 ? base : base * 0.5);
            case "strict" -> hours >= 168 ? round(base * 0.5) : 0;
            default -> round(hours >= 120 ? base : base * 0.5);
        };
    }

    /** Rule-based market price for a new listing. */
    public static Map<String, Object> suggest(String type, int year, String city, String make) {
        double base = Map.of("economy", 22, "sedan", 28, "suv", 42, "luxury", 85, "van", 45, "pickup", 40, "electric", 38, "sports", 110).get(type);
        LocalDate today = LocalDate.now(Time.JORDAN);
        double age = Math.max(0.65, 1 - Math.max(0, today.getYear() - year) * 0.04);
        double place = Map.of("Aqaba", 1.15, "Amman", 1.05, "Dead Sea", 1.2).getOrDefault(city, 1.0);
        double brand = make != null && make.toLowerCase().matches(".*(mercedes|bmw|lexus|porsche|range|audi|tesla).*") ? 1.35 : 1;
        long mid = Math.round(base * age * place * brand); int month = today.getMonthValue();
        return J.obj("low", Math.round(mid * 0.85), "recommended", mid, "high", Math.round(mid * 1.2), "season", month >= 6 && month <= 8 ? "summer" : month == 12 || month == 1 ? "holidays" : "normal", "currency", "JOD");
    }
}
