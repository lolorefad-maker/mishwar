package jo.mishwar.security;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Filters abusive words, and hides contact details before a trip is confirmed. */
public final class Moderation {
    private static final Pattern BAD = Pattern.compile("fuck|shit|bitch|asshole|bastard|dick|كلب|حمار|حقير|تافه|منيوك|شرموط|عرص|خرا|زبالة|واطي", Pattern.CASE_INSENSITIVE);
    private static final Pattern PHONE = Pattern.compile("(?:\\+?962|00962|0)?\\s*7[789](?:[\\s-]?\\d){7}|(?:\\d[\\s-]?){9,}");
    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+\\.[\\w.]+");
    private static final Pattern URL = Pattern.compile("\\b(?:https?://|www\\.)\\S+|\\b(?:wa\\.me|t\\.me|instagram\\.com|snapchat\\.com)/\\S*", Pattern.CASE_INSENSITIVE);
    private Moderation() {}

    public record Clean(String body, boolean flagged) {}

    /** Arabic digits to 0-9, so a phone number cannot hide in them. */
    public static String digits(String s) {
        StringBuilder b = new StringBuilder(s);
        for (int i = 0; i < b.length(); i++) { int d = b.charAt(i) - 0x0660; if (d >= 0 && d <= 9) b.setCharAt(i, (char) ('0' + d)); }
        return b.toString();
    }
    public static Clean clean(String text, boolean allowContacts) {
        String start = digits(text).trim();
        String body = BAD.matcher(start).replaceAll("***");
        if (!allowContacts) for (Pattern p : List.of(EMAIL, URL, PHONE)) body = p.matcher(body).replaceAll(Matcher.quoteReplacement("[🔒]"));
        return new Clean(body, !body.equals(start));
    }
    /** For optional text: blank becomes null. */
    public static String text(String s) { return s == null || s.isBlank() ? null : clean(s, true).body(); }
    public static boolean profanity(String s) { return s != null && BAD.matcher(s).find(); }
}
