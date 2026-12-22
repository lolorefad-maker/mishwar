package jo.mishwar.core;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/** All times are stored and sent as ISO-8601 UTC with milliseconds. */
public final class Time {
    private static final DateTimeFormatter ISO = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC);
    public static final ZoneOffset JORDAN = ZoneOffset.ofHours(3); // no daylight saving since 2022
    private Time() {}

    public static String iso(Instant t) { return ISO.format(t); }
    public static String now() { return iso(Instant.now()); }
    public static String in(Duration d) { return iso(Instant.now().plus(d)); }
    public static String ago(Duration d) { return iso(Instant.now().minus(d)); }
    public static long ms(String iso) { return Instant.parse(iso).toEpochMilli(); }
    public static LocalDate jordanDate(String iso) { return Instant.parse(iso).atOffset(JORDAN).toLocalDate(); }
}
