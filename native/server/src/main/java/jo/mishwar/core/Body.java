package jo.mishwar.core;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Reads request input one checked field at a time. Unknown fields are ignored; a bad one stops the request with 400. */
public final class Body {
    private static final Pattern EMAIL = Pattern.compile("^[a-z0-9._%+'-]+@[a-z0-9-]+(\\.[a-z0-9-]+)+$");
    private final JsonNode n;
    private final boolean text; // form and query values arrive as text

    private Body(JsonNode n, boolean text) { this.n = n; this.text = text; }
    public static Body of(JsonNode n) { return new Body(n == null || !n.isObject() ? J.MAPPER.createObjectNode() : n, false); }
    public static Body form(Map<String, String> values) {
        ObjectNode o = J.MAPPER.createObjectNode();
        values.forEach((k, v) -> { if (!v.isEmpty()) o.put(k, v); });
        return new Body(o, true);
    }

    public boolean sent(String k) { return n.has(k); }
    public boolean has(String k) { return n.has(k) && !n.get(k).isNull(); }
    private JsonNode need(String k) { if (!has(k)) throw ApiException.invalid(k, "Required"); return n.get(k); }

    public String str(String k, int min, int max) {
        JsonNode v = need(k);
        if (!v.isString()) throw ApiException.invalid(k, "Must be text");
        String s = v.stringValue().trim();
        if (s.length() < min) throw ApiException.invalid(k, min == 1 ? "Required" : "At least " + min + " characters");
        if (s.length() > max) throw ApiException.invalid(k, "At most " + max + " characters");
        return s;
    }
    public String optStr(String k, int max) { return has(k) ? str(k, 0, max) : null; }
    /** Text exactly as sent, for passwords. */
    public String raw(String k, int max) {
        JsonNode v = need(k);
        if (!v.isString() || v.stringValue().length() > max) throw ApiException.invalid(k, "Invalid text");
        return v.stringValue();
    }
    public String match(String k, String regex, String message) {
        String s = str(k, 1, 300);
        if (!s.matches(regex)) throw ApiException.invalid(k, message);
        return s;
    }
    public String email(String k) {
        String s = str(k, 3, 160).toLowerCase(Locale.ROOT);
        if (!EMAIL.matcher(s).matches()) throw ApiException.invalid(k, "Invalid email address");
        return s;
    }
    public String phone(String k) { return has(k) ? match(k, "\\+?[0-9]{9,15}", "Invalid phone number") : null; }
    public String oneOf(String k, Collection<String> allowed) {
        String s = str(k, 1, 60);
        if (!allowed.contains(s)) throw ApiException.invalid(k, "Must be one of: " + String.join(", ", allowed));
        return s;
    }
    public String oneOf(String k, Collection<String> allowed, String def) { return has(k) ? oneOf(k, allowed) : def; }

    public double num(String k, double min, double max) {
        JsonNode v = need(k);
        double d;
        if (v.isNumber()) d = v.doubleValue();
        else if (text && v.isString()) {
            try { d = Double.parseDouble(v.stringValue()); } catch (NumberFormatException e) { throw ApiException.invalid(k, "Must be a number"); }
        } else throw ApiException.invalid(k, "Must be a number");
        if (!Double.isFinite(d) || d < min || d > max) throw ApiException.invalid(k, "Must be between " + J.text(min) + " and " + J.text(max));
        return d;
    }
    public Double optNum(String k, double min, double max) { return has(k) ? (Double) num(k, min, max) : null; }
    public double num(String k, double min, double max, double def) { return has(k) ? num(k, min, max) : def; }
    /** An amount of money, to two decimals. Must be above zero. */
    public double money(String k, double max) {
        double d = Math.round(num(k, 0, max) * 100) / 100.0;
        if (d <= 0) throw ApiException.invalid(k, "Must be more than 0");
        return d;
    }
    public int integer(String k, int min, int max) {
        double d = num(k, min, max);
        if (d != Math.rint(d)) throw ApiException.invalid(k, "Must be a whole number");
        return (int) d;
    }
    public int integer(String k, int min, int max, int def) { return has(k) ? integer(k, min, max) : def; }

    public boolean bool(String k) {
        JsonNode v = need(k);
        if (v.isBoolean()) return v.booleanValue();
        if (text && v.isString() && List.of("true", "1").contains(v.stringValue())) return true;
        if (text && v.isString() && List.of("false", "0").contains(v.stringValue())) return false;
        throw ApiException.invalid(k, "Must be true or false");
    }
    public boolean bool(String k, boolean def) { return has(k) ? bool(k) : def; }
    public void mustBeTrue(String k) { if (!bool(k, false)) throw ApiException.invalid(k, "Must be accepted"); }

    public String instant(String k) {
        try { return Time.iso(OffsetDateTime.parse(str(k, 1, 40)).toInstant()); }
        catch (DateTimeException e) { throw ApiException.invalid(k, "Must be an ISO date and time"); }
    }
    public String optInstant(String k) { return has(k) ? instant(k) : null; }
    public String date(String k) { return checkDate(k, str(k, 1, 10)); }
    private static String checkDate(String k, String s) {
        try { return LocalDate.parse(s).toString(); } catch (DateTimeException e) { throw ApiException.invalid(k, "Must be a date like 2026-05-31"); }
    }

    public List<JsonNode> items(String k, int min, int max) {
        if (!has(k) && min == 0) return List.of();
        JsonNode v = need(k);
        if (!v.isArray() || v.size() < min || v.size() > max) throw ApiException.invalid(k, "Must be a list of " + min + " to " + max + " items");
        List<JsonNode> out = new ArrayList<>();
        for (JsonNode x : v) out.add(x);
        return out;
    }
    public List<String> strings(String k, int min, int max, int maxLength) {
        List<String> out = new ArrayList<>();
        for (JsonNode x : items(k, min, max)) {
            if (!x.isString() || x.stringValue().length() > maxLength) throw ApiException.invalid(k, "Invalid item");
            out.add(x.stringValue());
        }
        return out;
    }
    public List<String> keys(String k, Collection<String> allowed, int max) {
        List<String> out = strings(k, 0, max, 40);
        if (!allowed.containsAll(out)) throw ApiException.invalid(k, "Unknown item");
        return out;
    }
    public List<String> dates(String k, int max) { return strings(k, 1, max, 10).stream().map(d -> checkDate(k, d)).toList(); }
}
