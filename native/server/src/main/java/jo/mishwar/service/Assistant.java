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
import java.util.Comparator;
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
 * The budget-aware rental assistant. Every tool reads our own database for the signed-in user and none can write:
 * booking and paying always need the user's own tap in the app. Texts, tools and policies are in assistant.json.
 */
@Component
public class Assistant {
    public record Turn(String role, String content) {}
    public record Answer(String reply, List<String> carIds, boolean offline) {}
    private static final Logger log = LoggerFactory.getLogger(Assistant.class);
    private final Db db; private final Settings settings; private final Pricing pricing; private final Cars cars; private final JsonNode data;
    private AnthropicClient client;

    public Assistant(Db db, Settings settings, Pricing pricing, Cars cars) throws IOException {
        this.db = db; this.settings = settings; this.pricing = pricing; this.cars = cars;
        try (var in = new ClassPathResource("assistant.json").getInputStream()) { data = J.MAPPER.readTree(in); }
        if (settings.agentEnabled) client = AnthropicOkHttpClient.fromEnv();
    }

    public Answer chat(Row user, List<Turn> turns) {
        if (client != null) {
            try { return claude(user, turns); } catch (AnthropicException e) { log.warn("Claude is not available, using the offline assistant: {}", e.getMessage()); }
        }
        return offline(user, turns.get(turns.size() - 1).content());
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

    private Object tool(String name, JsonNode input, Row user, Set<String> seen) {
        Body b = Body.of(input);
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
                return J.obj("car", c.str("make") + " " + c.str("model"), "available", Cars.ruleProblem(c, start, end) == null && cars.available(c, start, end, null),
                    "quote", pricing.quote(c, new Pricing.Options(start, end, b.oneOf("insurance_plan", Cars.PLANS, "standard"), b.bool("delivery", false), List.of(), null, 0)));
            }
            case "get_policy": return data.get("policies").get(b.oneOf("topic", data.get("policies").propertyNames()));
            case "my_trips":
                return J.obj("trips", db.all("SELECT b.id, b.status, b.start_at, b.end_at, b.total, c.make, c.model, CASE WHEN b.guest_id = ? THEN 'renter' ELSE 'owner' END my_role FROM bookings b JOIN cars c ON c.id = b.car_id "
                    + "WHERE b.guest_id = ? OR b.host_id = ? ORDER BY b.start_at DESC LIMIT 10", user.get("id"), user.get("id"), user.get("id")));
            case "suggest_host_price": return Pricing.suggest(b.oneOf("type", Cars.TYPES), b.integer("year", 1980, 2100), b.oneOf("city", Cars.CITIES), b.optStr("make", 40));
            default: throw new ApiException(400, "Unknown tool " + name);
        }
    }

    // ---------------- Claude ----------------
    private Answer claude(Row user, List<Turn> turns) {
        boolean en = user.is("lang", "en"); Set<String> seen = new LinkedHashSet<>();
        var params = MessageCreateParams.builder().model(settings.agentModel).maxTokens(4000L)
            .addBeta("server-side-fallback-2026-07-01").fallbacksDefault() // if a safety classifier declines, the API retries on a fallback model
            .outputConfig(BetaOutputConfig.builder().effort(BetaOutputConfig.Effort.LOW).build()) // chat: fast, concise turns
            .systemOfBetaTextBlockParams(List.of(
                BetaTextBlockParam.builder().text(data.get("system").stringValue()).cacheControl(BetaCacheControlEphemeral.builder().build()).build(),
                BetaTextBlockParam.builder().text("Today is " + Time.now().substring(0, 10) + ". User's name: " + user.str("name") + ". App language: " + user.str("lang") + ".").build()));
        for (JsonNode t : data.get("tools")) {
            JsonNode s = t.get("input_schema"); List<String> required = new ArrayList<>();
            if (s.has("required")) for (JsonNode r : s.get("required")) required.add(r.stringValue());
            params.addTool(BetaTool.builder().name(t.get("name").stringValue()).description(t.get("description").stringValue())
                .inputSchema(BetaTool.InputSchema.builder().properties(JsonValue.from(J.MAPPER.convertValue(s.get("properties"), Map.class))).required(required).putAdditionalProperty("additionalProperties", JsonValue.from(false)).build()).build());
        }
        for (int i = turns.get(0).role().equals("assistant") ? 1 : 0; i < turns.size(); i++) { Turn t = turns.get(i); if (t.role().equals("user")) params.addUserMessage(t.content()); else params.addAssistantMessage(t.content()); }

        for (int step = 0; step < 6; step++) {
            BetaMessage r = client.beta().messages().create(params.build());
            BetaStopReason stop = r.stopReason().orElse(null);
            if (BetaStopReason.REFUSAL.equals(stop)) return new Answer(en ? "Sorry, I can't help with that. I can help you find a car or explain Mishwar's rules." : "آسف، ما بقدر أساعد بهاد الموضوع. بقدر أساعدك تلاقي سيارة أو أشرحلك شروط مشوار.", List.of(), false);
            if (!BetaStopReason.TOOL_USE.equals(stop)) {
                String reply = r.content().stream().flatMap(x -> x.text().stream()).map(x -> x.text()).collect(Collectors.joining("\n")).trim(); String low = reply.toLowerCase();
                // Show cards for the cars the reply talks about, else the first results.
                List<String> named = seen.stream().filter(id -> low.contains(db.one("SELECT model FROM cars WHERE id = ?", id).str("model").toLowerCase())).toList();
                return new Answer(reply, (named.isEmpty() ? seen.stream() : named.stream()).limit(3).toList(), false);
            }
            params.addMessage(r);
            List<BetaContentBlockParam> results = new ArrayList<>();
            for (BetaToolUseBlock use : r.content().stream().flatMap(x -> x.toolUse().stream()).toList()) {
                String content; boolean error = false;
                try { content = J.write(tool(use.name(), J.MAPPER.valueToTree(use._input().convert(Map.class)), user, seen)); }
                catch (ApiException e) { content = "Invalid input: " + e.getMessage() + (e.fields == null ? "" : " " + e.fields); error = true; }
                results.add(BetaContentBlockParam.ofToolResult(BetaToolResultBlockParam.builder().toolUseId(use.id()).content(content).isError(error).build()));
            }
            params.addUserMessageOfContentBlockParams(results);
        }
        return new Answer(en ? "Let me keep it simple: try a search with your city, dates and budget." : "خليني أبسطها: جرّب تكتبلي المدينة والتواريخ والميزانية.", seen.stream().limit(3).toList(), false);
    }

    // ---------------- Offline assistant (no API credentials, or the API is down) ----------------
    private static boolean any(String text, JsonNode words) { for (JsonNode w : words) if (text.contains(w.stringValue())) return true; return false; }

    private Answer offline(Row user, String text) {
        String t = Moderation.digits(text).toLowerCase(); boolean en = !Pattern.compile("[\\u0600-\\u06FF]").matcher(text).find(); String lang = en ? "en" : "ar";
        boolean money = Pattern.compile("\\d+\\s*(دينار|jd|jod|د\\.أ)").matcher(t).find();
        for (var e : data.get("topics").properties()) if (!money && any(t, e.getValue())) return new Answer(data.get("policies").get(e.getKey()).get(lang).stringValue(), List.of(), true);

        Matcher d = Pattern.compile("(\\d+)\\s*(يوم|ايام|أيام|day)").matcher(t);
        int days = d.find() ? Math.max(1, Math.min(60, Integer.parseInt(d.group(1).substring(0, Math.min(3, d.group(1).length()))))) : t.matches("(?s).*(اسبوع|أسبوع|week).*") ? 7 : 1;
        List<Double> numbers = new ArrayList<>(); Matcher n = Pattern.compile("\\d+(\\.\\d+)?").matcher(t); while (n.find()) numbers.add(Double.parseDouble(n.group()));
        Double budget = numbers.stream().filter(x -> x != days).max(Comparator.naturalOrder()).orElse(null);
        String city = null, label = ""; for (var e : data.get("cities").properties()) if (any(t, e.getValue())) { city = e.getKey(); label = en ? " in " + city : " في " + e.getValue().get(0).stringValue(); break; }
        Cars.Query q = new Cars.Query(); String[] when = tomorrow(days);
        q.city = city; q.start = when[0]; q.end = when[1]; q.totalBudget = budget; q.limit = 3; q.seats = t.matches("(?s).*(عائل|عيل|family|7 seats).*") ? 7 : null;
        q.type = t.matches("(?s).*(فخم|luxury).*") ? "luxury" : t.matches("(?s).*(suv|جيب|دفع رباعي).*") ? "suv" : t.matches("(?s).*(كهرب|electric).*") ? "electric" : t.matches("(?s).*(اقتصادي|رخيص|cheap|economy).*") ? "economy" : null;
        List<Row> top = search(user, q, new LinkedHashSet<>());
        String within = budget == null ? "" : en ? " within " + J.text(budget) + " JOD" : " ضمن " + J.text(budget) + " دينار";
        if (top.isEmpty()) return new Answer(en ? "I couldn't find a car" + within + label + " for " + days + " day(s). Try a bigger budget, another city or different dates." : "ما لقيت سيارة" + within + label + " لمدة " + days + " يوم. جرّب تزيد الميزانية أو تغيّر المدينة أو التواريخ.", List.of(), true);
        StringBuilder out = new StringBuilder(en ? "Here are the best matches" + label + " for " + days + " day(s)" + within + " (from tomorrow 10:00, standard protection):" : "هاي أفضل الخيارات" + label + " لمدة " + days + " يوم" + within + " (من بكرا الساعة 10، حماية قياسية):");
        for (Row c : top) {
            String total = J.text(pricing.quote(c, Pricing.Options.basic(when[0], when[1], "standard")).total()), day = J.text(c.num("price_day")), star = c.num("rating_avg") > 0 ? (en ? ", ⭐ " : "، ⭐ ") + J.text(c.num("rating_avg")) : "";
            out.append("\n• ").append(c.str("make")).append(' ').append(c.str("model")).append(' ').append(c.integer("year")).append(en ? " — " + day + " JOD/day, total " + total + " JOD" : " — " + day + " د.أ/يوم، المجموع " + total + " د.أ").append(star);
        }
        out.append(en ? "\nTap a car to book. The deposit is a refundable hold." : "\nاضغط على السيارة لتحجز. التأمين المسترد بس حجز على البطاقة وبرجع.");
        return new Answer(out.toString(), top.stream().map(c -> c.str("id")).toList(), true);
    }
}
