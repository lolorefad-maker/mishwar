package jo.mishwar.service;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.core.JsonValue;
import com.anthropic.errors.AnthropicException;
import com.anthropic.models.beta.messages.BetaCacheControlEphemeral;
import com.anthropic.models.beta.messages.BetaContentBlockParam;
import com.anthropic.models.beta.messages.BetaMessage;
import com.anthropic.models.beta.messages.BetaOutputConfig;
import com.anthropic.models.beta.messages.BetaStopReason;
import com.anthropic.models.beta.messages.BetaTextBlockParam;
import com.anthropic.models.beta.messages.BetaTool;
import com.anthropic.models.beta.messages.BetaToolResultBlockParam;
import com.anthropic.models.beta.messages.BetaToolUseBlock;
import com.anthropic.models.beta.messages.MessageCreateParams;
import java.io.IOException;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import jo.mishwar.security.Moderation;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * The budget-aware rental assistant. Tools read our own database for the signed-in user. The only things they write are the
 * user's own preferences and price alerts; booking and paying always need the user's own tap in the app.
 * Texts, tools, policies and places are in assistant.json, generated from the Node server by native/shared/server-data.mjs.
 */
@Component
public class Assistant {
    public record Turn(String role, String content) {}
    public record Answer(String reply, List<String> carIds, boolean offline, Ui ui) {}
    /** What the app draws under a reply: car cards, offers, a comparison table, a trip plan. */
    public static class Ui {
        final Set<String> seen = new LinkedHashSet<>();
        public final List<Map<String, Object>> offers = new ArrayList<>();
        public Map<String, Object> compare, plan, alert; public boolean remembered;
    }
    private static final Logger log = LoggerFactory.getLogger(Assistant.class);
    private final Db db; private final Settings settings; private final Pricing pricing; private final Cars cars; private final Alerts alerts; private final JsonNode data;
    private AnthropicClient client;

    public Assistant(Db db, Settings settings, Pricing pricing, Cars cars, Alerts alerts) throws IOException {
        this.db = db; this.settings = settings; this.pricing = pricing; this.cars = cars; this.alerts = alerts;
        try (var in = new ClassPathResource("assistant.json").getInputStream()) { data = J.MAPPER.readTree(in); }
        if (settings.agentEnabled) client = AnthropicOkHttpClient.fromEnv();
    }

    public Answer chat(Row user, List<Turn> turns) {
        if (client != null) {
            try { return claude(user, turns); } catch (AnthropicException e) { log.warn("Claude is not available, using the offline assistant: {}", e.getMessage()); }
        }
        return offline(user, turns.get(turns.size() - 1).content());
    }

    // ---------------- What it remembers (the user can see it and wipe it) ----------------
    public Map<String, Object> memory(String user) {
        Row r = db.one("SELECT prefs FROM agent_memory WHERE user_id = ?", user); Map<String, Object> m = new LinkedHashMap<>();
        if (r != null) ((Map<?, ?>) J.any(r.str("prefs"))).forEach((k, v) -> m.put((String) k, v));
        return m;
    }
    public void forget(String user) { db.run("DELETE FROM agent_memory WHERE user_id = ?", user); }
    private Map<String, Object> remember(String user, Body b) {
        Map<String, Object> m = memory(user);
        if (b.has("family_size")) m.put("family_size", b.integer("family_size", 1, 12));
        if (b.has("budget_per_day")) m.put("budget_per_day", b.money("budget_per_day", 5000));
        if (b.has("preferred_types")) m.put("preferred_types", b.keys("preferred_types", Cars.TYPES, 3));
        if (b.has("home_city")) m.put("home_city", b.oneOf("home_city", Cars.CITIES));
        if (b.has("transmission")) m.put("transmission", b.oneOf("transmission", List.of("automatic", "manual")));
        if (b.has("notes")) m.put("notes", b.str("notes", 0, 160).replaceAll("[\\d٠-٩]{6,}", "…")); // never keep long numbers (IDs, cards)
        db.tx(() -> { db.run("INSERT IGNORE INTO agent_memory (user_id, prefs) VALUES (?, '{}')", user); return db.run("UPDATE agent_memory SET prefs = ? WHERE user_id = ?", J.write(m), user); });
        return m;
    }

    // ---------------- Road trips ----------------
    private static double km(JsonNode a, JsonNode b) {
        double lat1 = Math.toRadians(a.get("lat").doubleValue()), lat2 = Math.toRadians(b.get("lat").doubleValue()), dLng = Math.toRadians(b.get("lng").doubleValue() - a.get("lng").doubleValue());
        double h = Math.pow(Math.sin((lat2 - lat1) / 2), 2) + Math.cos(lat1) * Math.cos(lat2) * Math.pow(Math.sin(dLng / 2), 2);
        return 2 * 6371 * Math.asin(Math.sqrt(h));
    }
    /** Distance (straight line × 1.3 for the roads), time and fuel for a return trip, and which car types fit. All are estimates. */
    private Map<String, Object> planTrip(String from, String to, int days, int passengers) {
        JsonNode place = data.get("places").get(to); long oneWay = Math.round(km(data.get("places").get(from), place) * 1.3), total = oneWay * 2 + Math.min(days, 14) * 25L; double petrol = data.get("petrolJodPerLitre").doubleValue();
        Map<String, Object> fuel = new LinkedHashMap<>();
        for (var e : data.get("usePer100km").properties()) fuel.put(e.getKey(), Math.round(total / 100.0 * e.getValue().doubleValue() * (e.getKey().equals("electric") ? data.get("electricityJodPerKwh").doubleValue() : petrol) * 10) / 10.0);
        Set<String> fits = new LinkedHashSet<>();
        if (passengers >= 5) fits.addAll(List.of("van", "suv"));
        if (to.equals("Wadi Rum")) fits.addAll(List.of("suv", "pickup"));
        fits.addAll(oneWay > 150 ? List.of("sedan", "suv", "electric") : List.of("economy", "sedan", "electric"));
        Map<String, Object> p = J.obj("from", from, "to", to, "to_ar", place.get("ar").stringValue(), "one_way_km", oneWay, "round_trip_km_estimate", total, "drive_hours_one_way", Math.round(oneWay / 85.0 * 10) / 10.0,
            "fuel_cost_jod_estimate_by_type", fuel, "fuel_price_note", "Planning estimate at " + J.text(petrol) + " JOD/L petrol; real prices change monthly.", "good_car_types", fits.stream().limit(3).toList(),
            "mileage_note", total / Math.max(days, 1) > 250 ? "Over 250 km/day: pick a car with a higher limit or the unlimited-km add-on." : "Fits the usual 250 km/day limit.", "tip", place.get("tip"));
        if (passengers >= 4) p.put("min_seats", passengers >= 5 ? 7 : 5);
        return p;
    }

    // ---------------- Tools ----------------
    private static String[] tomorrow(int days) {
        var start = Time.jordanDate(Time.now()).plusDays(1).atTime(LocalTime.of(10, 0)).atOffset(Time.JORDAN);
        return new String[] {Time.iso(start.toInstant()), Time.iso(start.plusDays(days).toInstant())};
    }
    private static Map<String, Object> line(Row c, Pricing.Quote q) {
        Map<String, Object> m = J.obj("car_id", c.get("id"), "name", c.str("make") + " " + c.str("model") + " " + c.integer("year"), "type", c.get("type"), "seats", c.get("seats"), "transmission", c.get("transmission"), "fuel", c.get("fuel"), "city", c.get("city"),
            "area", c.get("area"), "price_per_day", c.get("price_day"), "rating", c.get("rating_avg"), "reviews", c.get("rating_count"), "trips", c.get("trips_count"), "instant_book", c.flag("instant_book"), "delivery", c.flag("delivery_available") ? c.get("delivery_fee") : null);
        if (q != null) m.put("quote", J.obj("days", q.days(), "total", q.total(), "discount", q.discount(), "deposit_hold", q.deposit(), "protection", q.insurancePlan(), "deductible", q.deductible()));
        return m;
    }
    private List<Row> search(Row user, Cars.Query q, Set<String> seen) {
        q.excludeHost = user.str("id"); List<Row> rows = cars.search(q);
        rows.forEach(c -> seen.add(c.str("id")));
        return rows;
    }

    private boolean free(Row c, String start, String end) { return Cars.ruleProblem(c, start, end) == null && cars.available(c, start, end, null); }

    private Object tool(String name, JsonNode input, Row user, Ui ui) {
        Body b = Body.of(input); Set<String> seen = ui.seen;
        switch (name) {
            case "search_cars": {
                Cars.Query q = new Cars.Query(); String[] d = b.has("start") && b.has("end") ? new String[] {b.instant("start"), b.instant("end")} : tomorrow(1);
                Cars.checkRange(d[0], d[1]);
                q.start = d[0]; q.end = d[1]; q.limit = 8; q.city = b.oneOf("city", Cars.CITIES, null); q.type = b.oneOf("type", Cars.TYPES, null); q.transmission = b.oneOf("transmission", List.of("automatic", "manual"), null);
                q.totalBudget = b.optNum("total_budget", 0, 1e6); q.maxPrice = b.optNum("max_price_per_day", 0, 1e6); q.seats = b.has("min_seats") ? b.integer("min_seats", 1, 9) : null; q.plan = b.oneOf("insurance_plan", Cars.PLANS, "standard"); q.sort = b.optStr("sort", 20);
                List<Row> rows = search(user, q, seen);
                return J.obj("dates_used", J.obj("start", d[0], "end", d[1]), "count", rows.size(), "cars", rows.stream().map(c -> line(c, pricing.quote(c, Pricing.Options.basic(d[0], d[1], q.plan)))).toList());
            }
            case "get_car": {
                Row c = cars.active(b.str("car_id", 1, 40)); seen.add(c.str("id"));
                Map<String, Object> m = line(c, null);
                m.putAll(J.obj("features", J.any(c.str("features")), "extras", J.any(c.str("extras")), "weekend_price", c.get("weekend_price"), "extra_km_price", c.get("extra_km_price"), "min_days", c.get("min_days"), "mileage_limit_km_day", c.get("mileage_limit"),
                    "fuel_policy", c.get("fuel_policy"), "cancel_policy", c.get("cancel_policy"), "deposit", c.get("deposit"), "description", c.get("description"), "owner_rules", c.get("rules"),
                    "recent_reviews", db.all("SELECT rating, comment FROM reviews WHERE car_id = ? AND published_at IS NOT NULL AND hidden = 0 ORDER BY created_at DESC LIMIT 5", c.get("id"))));
                return m;
            }
            case "estimate_trip": {
                Row c = cars.active(b.str("car_id", 1, 40)); String start = b.instant("start"), end = b.instant("end"); Cars.checkRange(start, end); seen.add(c.str("id"));
                return J.obj("car", c.str("make") + " " + c.str("model"), "available", free(c, start, end),
                    "quote", pricing.quote(c, new Pricing.Options(start, end, b.oneOf("insurance_plan", Cars.PLANS, "standard"), b.bool("delivery", false), List.of(), null, 0)));
            }
            case "get_policy": return data.get("policies").get(b.oneOf("topic", data.get("policies").propertyNames()));
            case "my_trips":
                return J.obj("trips", db.all("SELECT b.id, b.status, b.start_at, b.end_at, b.total, c.make, c.model, CASE WHEN b.guest_id = ? THEN 'renter' ELSE 'owner' END my_role FROM bookings b JOIN cars c ON c.id = b.car_id "
                    + "WHERE b.guest_id = ? OR b.host_id = ? ORDER BY b.start_at DESC LIMIT 10", user.get("id"), user.get("id"), user.get("id")));
            case "suggest_host_price": return Pricing.suggest(b.oneOf("type", Cars.TYPES), b.integer("year", 1980, 2100), b.oneOf("city", Cars.CITIES), b.optStr("make", 40));
            case "compare_cars": {
                String[] d = b.has("start") && b.has("end") ? new String[] {b.instant("start"), b.instant("end")} : tomorrow(1); String plan = b.oneOf("insurance_plan", Cars.PLANS, "standard");
                Cars.checkRange(d[0], d[1]);
                List<Map<String, Object>> rows = new ArrayList<>();
                for (String id : b.strings("car_ids", 2, 3, 40)) {
                    Row c = db.one("SELECT * FROM cars WHERE id = ? AND status = 'active'", id);
                    if (c == null) continue;
                    Pricing.Quote q = pricing.quote(c, Pricing.Options.basic(d[0], d[1], plan)); seen.add(id);
                    rows.add(J.obj("car_id", id, "name", c.str("make") + " " + c.str("model") + " " + c.integer("year"), "total", q.total(), "per_day", c.get("price_day"), "deposit", q.deposit(), "seats", c.get("seats"), "fuel", c.get("fuel"), "transmission", c.get("transmission"),
                        "km_per_day", c.get("mileage_limit"), "cancel_policy", c.get("cancel_policy"), "rating", c.get("rating_avg"), "reviews", c.get("rating_count"), "available", free(c, d[0], d[1]), "instant_book", c.flag("instant_book")));
                }
                if (rows.size() < 2) throw new ApiException(400, "Need at least two active cars to compare");
                Map<String, Object> dates = J.obj("start", d[0], "end", d[1]); ui.compare = J.obj("dates", dates, "rows", rows);
                return J.obj("dates_used", dates, "cars", rows);
            }
            case "plan_trip": {
                Collection<String> places = data.get("places").propertyNames();
                Map<String, Object> p = planTrip(b.oneOf("from", places, "Amman"), b.oneOf("to", places), b.integer("days", 1, 30, 1), b.integer("passengers", 1, 9, 2));
                ui.plan = J.obj("to", p.get("to"), "toAr", p.get("to_ar"), "km", p.get("round_trip_km_estimate"), "hours", p.get("drive_hours_one_way"), "fuel", p.get("fuel_cost_jod_estimate_by_type"), "types", p.get("good_car_types"), "tip", p.get("tip"));
                return p;
            }
            case "make_offer": {
                Row c = cars.active(b.str("car_id", 1, 40)); String start = b.instant("start"), end = b.instant("end"), plan = b.oneOf("insurance_plan", Cars.PLANS, "standard"), id = c.str("id"), why = b.str("why", 1, 200); Cars.checkRange(start, end);
                if (c.is("host_id", user.str("id"))) throw new ApiException(400, "This is the user's own car");
                if (!free(c, start, end)) throw new ApiException(409, "Not available on these dates");
                if (ui.offers.size() >= 2 || ui.offers.stream().anyMatch(o -> id.equals(o.get("carId")))) return J.obj("ok", true, "note", "Already offered");
                Pricing.Quote q = pricing.quote(c, Pricing.Options.basic(start, end, plan)); seen.add(id);
                ui.offers.add(J.obj("carId", id, "start", start, "end", end, "days", q.days(), "plan", plan, "total", q.total(), "why", why));
                return J.obj("ok", true, "shown_to_user", true, "total", q.total(), "days", q.days());
            }
            case "remember": { Map<String, Object> saved = remember(user.str("id"), b); ui.remembered = true; return J.obj("saved", saved); }
            case "create_price_alert": {
                Row a = alerts.create(user.str("id"), b.oneOf("city", Cars.CITIES, null), b.oneOf("type", Cars.TYPES, null), b.has("min_seats") ? b.integer("min_seats", 2, 9) : null, b.has("max_price_per_day") ? b.money("max_price_per_day", 2000) : null);
                ui.alert = J.obj("id", a.get("id"), "city", a.get("city"), "type", a.get("type"), "minSeats", a.get("min_seats"), "maxDay", a.get("max_day"));
                return J.obj("created", true);
            }
            default: throw new ApiException(400, "Unknown tool " + name);
        }
    }

    // ---------------- Claude ----------------
    private Answer claude(Row user, List<Turn> turns) {
        boolean en = user.is("lang", "en"); Ui ui = new Ui(); Set<String> seen = ui.seen; Map<String, Object> memory = memory(user.str("id"));
        var params = MessageCreateParams.builder().model(settings.agentModel).maxTokens(4000L)
            .addBeta("server-side-fallback-2026-07-01").fallbacksDefault() // if a safety classifier declines, the API retries on a fallback model
            .outputConfig(BetaOutputConfig.builder().effort(BetaOutputConfig.Effort.MEDIUM).build()) // planning and comparing need some thought; replies stay short by instruction
            .systemOfBetaTextBlockParams(List.of(
                BetaTextBlockParam.builder().text(data.get("system").stringValue()).cacheControl(BetaCacheControlEphemeral.builder().build()).build(),
                BetaTextBlockParam.builder().text("Today is " + Time.now().substring(0, 10) + ". User's name: " + user.str("name") + ". App language: " + user.str("lang") + ".\nRemembered preferences (from earlier chats): " + (memory.isEmpty() ? "none yet" : J.write(memory))).build()));
        for (JsonNode t : data.get("tools")) {
            JsonNode s = t.get("input_schema"); List<String> required = new ArrayList<>();
            if (s.has("required")) for (JsonNode r : s.get("required")) required.add(r.stringValue());
            params.addTool(BetaTool.builder().name(t.get("name").stringValue()).description(t.get("description").stringValue())
                .inputSchema(BetaTool.InputSchema.builder().properties(JsonValue.from(J.MAPPER.convertValue(s.get("properties"), Map.class))).required(required).putAdditionalProperty("additionalProperties", JsonValue.from(false)).build()).build());
        }
        for (int i = turns.get(0).role().equals("assistant") ? 1 : 0; i < turns.size(); i++) { Turn t = turns.get(i); if (t.role().equals("user")) params.addUserMessage(t.content()); else params.addAssistantMessage(t.content()); }

        for (int step = 0; step < 8; step++) {
            BetaMessage r = client.beta().messages().create(params.build());
            BetaStopReason stop = r.stopReason().orElse(null);
            if (BetaStopReason.REFUSAL.equals(stop)) return new Answer(en ? "Sorry, I can't help with that. I can help you find a car or explain Mishwar's rules." : "آسف، ما بقدر أساعد بهاد الموضوع. بقدر أساعدك تلاقي سيارة أو أشرحلك شروط مشوار.", List.of(), false, new Ui());
            if (!BetaStopReason.TOOL_USE.equals(stop)) {
                String reply = r.content().stream().flatMap(x -> x.text().stream()).map(x -> x.text()).collect(Collectors.joining("\n")).trim(); String low = reply.toLowerCase();
                // Show cards for the cars the reply talks about, else the first results.
                List<String> named = seen.stream().filter(id -> low.contains(db.one("SELECT model FROM cars WHERE id = ?", id).str("model").toLowerCase())).toList();
                Set<Object> offered = ui.offers.stream().map(o -> o.get("carId")).collect(Collectors.toSet());
                return new Answer(reply, (named.isEmpty() ? seen.stream() : named.stream()).filter(id -> !offered.contains(id)).limit(3).toList(), false, ui);
            }
            params.addMessage(r);
            List<BetaContentBlockParam> results = new ArrayList<>();
            for (BetaToolUseBlock use : r.content().stream().flatMap(x -> x.toolUse().stream()).toList()) {
                String content; boolean error = false;
                try { content = J.write(tool(use.name(), J.MAPPER.valueToTree(use._input().convert(Map.class)), user, ui)); }
                catch (ApiException e) { content = "Invalid input: " + e.getMessage() + (e.fields == null ? "" : " " + e.fields); error = true; }
                results.add(BetaContentBlockParam.ofToolResult(BetaToolResultBlockParam.builder().toolUseId(use.id()).content(content).isError(error).build()));
            }
            params.addUserMessageOfContentBlockParams(results);
        }
        return new Answer(en ? "Let me keep it simple: try a search with your city, dates and budget." : "خليني أبسطها: جرّب تكتبلي المدينة والتواريخ والميزانية.", seen.stream().limit(3).toList(), false, ui);
    }

    // ---------------- Offline assistant (no API credentials, or the API is down) ----------------
    private static final String BEFORE_WORD = "[\\s،,.؟?!لبو]";
    private static boolean any(String text, JsonNode words) { for (JsonNode w : words) if (text.contains(w.stringValue())) return true; return false; }
    private static boolean has(String text, String regex) { return Pattern.compile(regex).matcher(text).find(); }
    /** The number before one of these words, kept between 1 and max. */
    private static Integer count(String text, String words, int max) {
        Matcher m = Pattern.compile("(\\d+)\\s*(" + words + ")").matcher(text);
        return m.find() ? Math.max(1, m.group(1).length() > 3 ? max : Math.min(max, Integer.parseInt(m.group(1)))) : null;
    }
    private static String days(int n) { return n == 1 ? "يوم" : n == 2 ? "يومين" : n <= 10 ? n + " أيام" : n + " يوم"; }
    private JsonNode json(Object... kv) { Map<String, Object> m = J.obj(kv); m.values().removeIf(java.util.Objects::isNull); return J.MAPPER.valueToTree(m); }
    @SuppressWarnings("unchecked") private Map<String, Object> use(String name, Row user, Ui ui, Object... kv) { return (Map<String, Object>) tool(name, json(kv), user, ui); }
    private String typeName(Object type) { return data.get("typeNames").get((String) type).stringValue(); }
    private String cityName(String city) { JsonNode w = data.get("cities").get(city); return w == null ? city : w.get(0).stringValue(); }

    /** Rule-based: the same tools, with a simpler reading of the message. */
    @SuppressWarnings("unchecked")
    private Answer offline(Row user, String text) {
        String t = Moderation.digits(text).toLowerCase(); boolean en = !has(text, "[\\u0600-\\u06FF]"); Ui ui = new Ui(); Map<String, Object> memory = memory(user.str("id"));
        String dayWords = "يوم|ايام|أيام|day", peopleWords = "اشخاص|أشخاص|شخص|ركاب|نفر|people|persons|passengers";
        Integer said = count(t, dayWords, 60), people = count(t, peopleWords, 12); int days = said != null ? said : has(t, "اسبوع|أسبوع|week") ? 7 : t.contains("يومين") ? 2 : 1;
        String amounts = t.replaceAll("\\d+\\s*(" + dayWords + "|" + peopleWords + ")", " "); Double budget = null;
        for (Matcher n = Pattern.compile("\\d{1,6}(\\.\\d+)?").matcher(amounts); n.find();) { double v = Double.parseDouble(n.group()); if (v > 0 && (budget == null || v > budget)) budget = v; }
        Integer family = people != null ? people : memory.get("family_size") instanceof Number n ? Integer.valueOf(n.intValue()) : null; boolean big = (family != null && family >= 5) || has(t, "عائل|عيل|family|7 seats");
        String cityHit = null; for (var e : data.get("cities").properties()) if (any(t, e.getValue())) { cityHit = e.getKey(); break; }
        String type = has(t, "فخم|luxury") ? "luxury" : has(t, "suv|جيب|دفع رباعي|4x4") ? "suv" : has(t, "كهرب|electric") ? "electric" : has(t, "فان|van") ? "van" : has(t, "اقتصادي|رخيص|cheap|economy") ? "economy" : null;

        // 1) Remember preferences
        if (has(t, "تذكر|تذكّر|احفظ|خليك متذكر|remember")) {
            Map<String, Object> r = (Map<String, Object>) use("remember", user, ui, "family_size", people, "budget_per_day", budget == null || budget > 5000 ? null : budget, "preferred_types", type == null ? null : List.of(type), "home_city", cityHit).get("saved");
            List<String> parts = new ArrayList<>();
            if (r.get("family_size") != null) parts.add(r.get("family_size") + (en ? " people" : " أشخاص"));
            if (r.get("budget_per_day") != null) parts.add(J.text(J.num(r.get("budget_per_day"))) + (en ? " JOD/day" : " د.أ لليوم"));
            if (r.get("preferred_types") instanceof List<?> l && !l.isEmpty()) parts.add(l.stream().map(x -> en ? (String) x : typeName(x)).collect(Collectors.joining(", ")));
            if (r.get("home_city") != null) parts.add((String) r.get("home_city"));
            String list = String.join(" · ", parts);
            return new Answer(en ? "Got it, I'll remember: " + (list.isEmpty() ? "nothing new" : list) + ". You can clear it in the assistant settings." : "تمام، رح أتذكر: " + (list.isEmpty() ? "ولا إشي جديد" : list) + ". بتقدر تمسحها من إعدادات المساعد.", List.of(), true, ui);
        }
        // 2) Rules and policies, unless it is clearly a search
        if (!has(t, "\\d+\\s*(دينار|jd|jod|د\\.أ)") && !has(t, "رحلة|طريق|trip|road|قارن|compare|نبهني|نبّهني|alert"))
            for (var e : data.get("topics").properties()) if (any(t, e.getValue())) return new Answer(data.get("policies").get(e.getKey()).get(en ? "en" : "ar").stringValue(), List.of(), true, ui);

        // 3) Road trip: plan first, then cars that fit it
        boolean trip = has(t, "رحلة|طريق|مشوار|رايح|رايحين|اروح|نروح|trip|road|drive to|going to"); String dest = null;
        for (var e : data.get("placeWords").properties()) {
            if (dest != null || e.getKey().equals("Amman") || (!trip && Cars.CITIES.contains(e.getKey()))) continue;
            for (JsonNode w : e.getValue()) if (has(" " + t, "(^|" + BEFORE_WORD + ")" + Pattern.quote(w.stringValue()))) dest = e.getKey();
        }
        String home = (String) memory.get("home_city"), city; Map<String, Object> plan = null;
        if (dest != null) {
            city = cityHit != null && !cityHit.equals(dest) ? cityHit : home != null ? home : "Amman";
            plan = use("plan_trip", user, ui, "from", data.get("places").has(city) ? city : "Amman", "to", dest, "days", Math.min(30, days), "passengers", family == null ? 2 : Math.min(9, family));
        } else city = cityHit != null ? cityHit : home;
        String want = type != null ? type : plan != null ? ((List<String>) plan.get("good_car_types")).get(0) : memory.get("preferred_types") instanceof List<?> l && !l.isEmpty() ? (String) l.get(0) : null;
        String[] when = tomorrow(days); Double dayCap = has(t, "لليوم|باليوم|per day|a day|/day") ? budget : null;
        Double total = dayCap != null ? null : budget != null ? budget : memory.get("budget_per_day") instanceof Number n ? Double.valueOf(n.doubleValue() * days) : null;

        // 4) Price alert
        if (has(t, "نبهني|نبّهني|خبرني|ذكرني|alert|notify|let me know")) {
            Double cap = dayCap != null ? dayCap : total == null ? null : Double.valueOf(Math.max(1, Math.round(total / days)));
            try { use("create_price_alert", user, ui, "city", city, "type", want, "min_seats", big ? 7 : null, "max_price_per_day", cap); }
            catch (ApiException e) {
                String why = "ALERT_LIMIT".equals(e.code) ? (en ? "you already have 10 alerts. Delete one first." : "عندك 10 تنبيهات، احذف واحد أول.") : (en ? "tell me the city, the type or your budget." : "احكيلي المدينة أو النوع أو الميزانية.");
                return new Answer((en ? "I couldn't create the alert: " : "ما قدرت أعمل التنبيه: ") + why, List.of(), true, ui);
            }
            Map<String, Object> a = ui.alert; String max = a.get("maxDay") == null ? null : J.text(J.num(a.get("maxDay")));
            return new Answer(en ? "Done 🔔 I'll tell you when a" + (a.get("type") == null ? "" : " " + a.get("type")) + " car" + (a.get("city") == null ? "" : " in " + a.get("city")) + (max == null ? "" : " under " + max + " JOD/day") + " shows up."
                : "تمام 🔔 رح أخبرك أول ما تنزل سيارة" + (a.get("type") == null ? "" : " " + typeName(a.get("type"))) + (a.get("city") == null ? "" : " في " + cityName((String) a.get("city"))) + (max == null ? "" : " بأقل من " + max + " د.أ لليوم") + ".", List.of(), true, ui);
        }

        List<Map<String, Object>> found = new ArrayList<>();
        for (String ty : type != null || want == null ? java.util.Collections.singletonList(want) : java.util.Arrays.asList(want, null)) { // a type we guessed: fill up with other cars that fit
            if (found.size() >= 3) break;
            for (Map<String, Object> c : (List<Map<String, Object>>) use("search_cars", user, ui, "city", city, "start", when[0], "end", when[1], "total_budget", total, "max_price_per_day", dayCap, "min_seats", big ? 7 : null, "type", ty, "transmission", memory.get("transmission")).get("cars"))
                if (found.stream().noneMatch(x -> x.get("car_id").equals(c.get("car_id")))) found.add(c);
        }
        List<Map<String, Object>> top = found.stream().limit(3).toList();
        String within = total == null ? "" : en ? " within " + J.text(total) + " JOD" : " ضمن " + J.text(total) + " دينار", where = city == null ? "" : en ? " in " + city : " في " + cityName(city);
        if (top.isEmpty()) return new Answer(en ? "Nothing" + within + where + " for " + days + " day(s). Try a bigger budget or another city, or say \"alert me\" and I'll tell you when one appears."
            : "ما لقيت سيارة" + within + where + " لمدة " + days(days) + ". جرّب تزيد الميزانية أو تغيّر المدينة، أو احكيلي \"نبهني\" وبخبرك أول ما تنزل وحدة.", List.of(), true, ui);

        // 5) Compare
        if (top.size() >= 2 && has(t, "قارن|مقارنة|compare|ايهم|أيهم|which is better|vs")) {
            use("compare_cars", user, ui, "car_ids", top.stream().map(c -> c.get("car_id")).toList(), "start", when[0], "end", when[1]);
            Map<String, Object> best = ((List<Map<String, Object>>) ui.compare.get("rows")).stream().max(Comparator.comparingDouble(r -> (r.get("rating") == null ? 0 : J.num(r.get("rating"))) * 10 - J.num(r.get("total")))).orElseThrow(); String sum = J.text(J.num(best.get("total")));
            return new Answer(en ? "Compared " + top.size() + " cars for " + days + " day(s). Best value for its rating: " + best.get("name") + " at " + sum + " JOD total."
                : "قارنتلك " + top.size() + " سيارات لـ " + days(days) + ". الأوفر بالنسبة لتقييمها: " + best.get("name") + " بمجموع " + sum + " د.أ.", List.of(), true, ui);
        }

        // 6) Recommend, with a one-tap offer for the best one
        Map<String, Object> pick = top.get(0); String sum = sum(pick), gas = plan == null ? null : J.text(J.num(((Map<String, Object>) plan.get("fuel_cost_jod_estimate_by_type")).get(pick.get("type"))));
        use("make_offer", user, ui, "car_id", pick.get("car_id"), "start", when[0], "end", when[1], "why", en ? "Best match" + (plan == null ? "" : " for " + dest) + ": " + sum + " JOD for " + days + " day(s)" + (gas == null ? "" : " + about " + gas + " JOD fuel")
            : "الأنسب" + (plan == null ? "" : " لـ" + plan.get("to_ar")) + ": " + sum + " د.أ لـ " + days(days) + (gas == null ? "" : " + حوالي " + gas + " د.أ بنزين"));
        List<String> lines = new ArrayList<>();
        lines.add(plan != null ? (en ? dest + ": about " + plan.get("one_way_km") + " km each way (" + J.text(J.num(plan.get("drive_hours_one_way"))) + " h). My pick is below, ready to book." : plan.get("to_ar") + ": حوالي " + plan.get("one_way_km") + " كم بكل اتجاه (" + J.text(J.num(plan.get("drive_hours_one_way"))) + " ساعة). اختياري تحت، جاهز للحجز.")
            : en ? "Best match" + where + " for " + days + " day(s)" + within + ":" : "هاي أنسب سيارة" + where + " لـ " + days(days) + within + ":");
        if (top.size() > 1) lines.add(en ? "Other options:" : "خيارات ثانية:");
        for (Map<String, Object> c : top.subList(1, top.size())) {
            String star = c.get("rating") == null || J.num(c.get("rating")) == 0 ? "" : (en ? ", ⭐ " : "، ⭐ ") + J.text(J.num(c.get("rating")));
            lines.add("• " + c.get("name") + (en ? " — " + sum(c) + " JOD total" : " — المجموع " + sum(c) + " د.أ") + star);
        }
        lines.add(en ? "Dates are from tomorrow 10:00 with standard protection; you can change them before paying." : "التواريخ من بكرا الساعة 10 مع حماية قياسية، وبتقدر تغيّرها قبل الدفع.");
        return new Answer(String.join("\n", lines), top.stream().skip(1).map(c -> (String) c.get("car_id")).toList(), true, ui);
    }
    private static String sum(Map<String, Object> car) { return J.text(J.num(((Map<?, ?>) car.get("quote")).get("total"))); }
}
