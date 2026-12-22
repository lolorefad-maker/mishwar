package jo.mishwar.core;

import java.util.LinkedHashMap;

/** One database row with typed getters. */
public class Row extends LinkedHashMap<String, Object> {
    public String str(String k) { Object v = get(k); return v == null ? null : v.toString(); }
    public double num(String k) { Object v = get(k); return v == null ? 0 : ((Number) v).doubleValue(); }
    public int integer(String k) { Object v = get(k); return v == null ? 0 : ((Number) v).intValue(); }
    public boolean flag(String k) { return integer(k) != 0; }
    public boolean has(String k) { return get(k) != null; }
    public boolean is(String k, String value) { return value.equals(get(k)); }
}
