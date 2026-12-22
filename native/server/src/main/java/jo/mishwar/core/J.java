package jo.mishwar.core;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Small JSON helpers. */
public final class J {
    public static final JsonMapper MAPPER = JsonMapper.builder().build();
    private J() {}

    /** obj("a", 1, "b", null) keeps order and allows null values. */
    public static Map<String, Object> obj(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }
    public static String write(Object o) { return o == null ? null : MAPPER.writeValueAsString(o); }
    public static JsonNode tree(String s) { return MAPPER.readTree(s); }
    public static List<Map<String, Object>> list(String s) { return MAPPER.readValue(s == null ? "[]" : s, new TypeReference<>() {}); }
    public static Object any(String s) { return s == null ? null : MAPPER.readValue(s, Object.class); }
    public static double num(Object o) { return ((Number) o).doubleValue(); }
    /** 66.0 becomes "66", 12.5 becomes "12.5" */
    public static String text(double d) { return d == Math.rint(d) ? Long.toString((long) d) : new BigDecimal(Double.toString(d)).stripTrailingZeros().toPlainString(); }
}
