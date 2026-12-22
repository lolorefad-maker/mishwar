package jo.mishwar.security;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Set;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import jo.mishwar.core.J;
import jo.mishwar.core.Settings;
import org.bouncycastle.crypto.generators.SCrypt;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/** Passwords, tokens and encryption. Formats match the Node server, so data can move between the two. */
@Component
public class Crypto {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder B64 = Base64.getEncoder();
    private static final Base64.Decoder UN64 = Base64.getDecoder();
    private static final int SCRYPT_N = 1 << 15;
    private final byte[] masterKey;

    public Crypto(Settings settings) { masterKey = settings.masterKey; }

    public static byte[] random(int n) { byte[] b = new byte[n]; RANDOM.nextBytes(b); return b; }
    public static String token() { return Base64.getUrlEncoder().withoutPadding().encodeToString(random(48)); }
    public static String hex(byte[] b) { return HexFormat.of().formatHex(b); }
    public static String sha256(byte[] data) {
        try { return hex(MessageDigest.getInstance("SHA-256").digest(data)); } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }
    public static String sha256(String s) { return sha256(s.getBytes(StandardCharsets.UTF_8)); }

    // ---------- Passwords: scrypt (memory-hard), per-user salt, constant-time compare ----------
    private static byte[] scrypt(String pw, byte[] salt, int n) { return SCrypt.generate(Normalizer.normalize(pw, Normalizer.Form.NFKC).getBytes(StandardCharsets.UTF_8), salt, n, 8, 1, 64); }
    public static String hashPassword(String pw) {
        byte[] salt = random(16);
        return "scrypt$" + SCRYPT_N + "$" + B64.encodeToString(salt) + "$" + B64.encodeToString(scrypt(pw, salt, SCRYPT_N));
    }
    public static boolean verifyPassword(String pw, String stored) {
        if (stored == null) { scrypt("x", new byte[16], SCRYPT_N); return false; } // same time as a real check
        String[] p = stored.split("\\$");
        return MessageDigest.isEqual(scrypt(pw, UN64.decode(p[2]), Integer.parseInt(p[1])), UN64.decode(p[3]));
    }
    private static final Set<String> COMMON = Set.of("1234567890", "password12", "password123", "qwerty1234", "iloveyou123", "abcd123456", "aa12345678", "jordan1234", "amman12345", "a123456789");
    public static String passwordProblem(String pw, String email) {
        if (pw.length() < 10) return "Password must be at least 10 characters";
        if (pw.length() > 128) return "Password is too long";
        if (!pw.matches("(?s).*[a-zA-Z\\u0600-\\u06FF].*") || !pw.matches("(?s).*\\d.*")) return "Use letters and numbers";
        String low = pw.toLowerCase(Locale.ROOT);
        if (COMMON.contains(low)) return "This password is too common";
        if (email != null && low.contains(email.split("@")[0].toLowerCase(Locale.ROOT))) return "Password must not contain your email";
        return null;
    }

    // ---------- AES-256-GCM ----------
    private static byte[] gcm(int mode, byte[] key, byte[] iv, byte[] data) {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
            return c.doFinal(data);
        } catch (GeneralSecurityException e) { throw new IllegalStateException("Encryption failed", e); }
    }
    private static byte[] join(byte[] a, byte[] b) { byte[] r = Arrays.copyOf(a, a.length + b.length); System.arraycopy(b, 0, r, a.length, b.length); return r; }

    /** Small secrets: plate numbers, two-factor secrets, payout accounts. */
    public String encrypt(String plain) {
        if (plain == null) return null;
        byte[] iv = random(12); byte[] out = gcm(Cipher.ENCRYPT_MODE, masterKey, iv, plain.getBytes(StandardCharsets.UTF_8));
        int n = out.length - 16; // Java appends the 16-byte tag; the stored format keeps it apart
        return "v1." + B64.encodeToString(iv) + "." + B64.encodeToString(Arrays.copyOfRange(out, n, out.length)) + "." + B64.encodeToString(Arrays.copyOf(out, n));
    }
    public String decrypt(String enc) {
        if (enc == null) return null;
        String[] p = enc.split("\\.", -1);
        return new String(gcm(Cipher.DECRYPT_MODE, masterKey, UN64.decode(p[1]), join(UN64.decode(p[3]), UN64.decode(p[2]))), StandardCharsets.UTF_8);
    }

    /** Files: a fresh data key for each file, wrapped by the master key. */
    public byte[] encryptFile(byte[] data) {
        byte[] key = random(32); byte[] iv = random(12); byte[] out = gcm(Cipher.ENCRYPT_MODE, key, iv, data);
        int n = out.length - 16;
        byte[] head = J.write(J.obj("v", 1, "k", encrypt(B64.encodeToString(key)), "iv", B64.encodeToString(iv), "t", B64.encodeToString(Arrays.copyOfRange(out, n, out.length)))).getBytes(StandardCharsets.UTF_8);
        return ByteBuffer.allocate(4 + head.length + n).putInt(head.length).put(head).put(out, 0, n).array();
    }
    public byte[] decryptFile(byte[] blob) {
        int hl = ByteBuffer.wrap(blob).getInt();
        JsonNode h = J.tree(new String(blob, 4, hl, StandardCharsets.UTF_8));
        byte[] key = UN64.decode(decrypt(h.get("k").stringValue()));
        return gcm(Cipher.DECRYPT_MODE, key, UN64.decode(h.get("iv").stringValue()), join(Arrays.copyOfRange(blob, 4 + hl, blob.length), UN64.decode(h.get("t").stringValue())));
    }

    // ---------- TOTP (RFC 6238) ----------
    private static final String B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    public static String base32(byte[] buf) {
        StringBuilder out = new StringBuilder(); int bits = 0, val = 0;
        for (byte b : buf) {
            val = (val << 8) | (b & 255); bits += 8;
            while (bits >= 5) { out.append(B32.charAt((val >>> (bits - 5)) & 31)); bits -= 5; }
        }
        if (bits > 0) out.append(B32.charAt((val << (5 - bits)) & 31));
        return out.toString();
    }
    private static String totp(String secret, long counter) {
        ByteBuffer key = ByteBuffer.allocate(secret.length() * 5 / 8); int bits = 0, val = 0;
        for (char ch : secret.toCharArray()) {
            val = (val << 5) | B32.indexOf(ch); bits += 5;
            if (bits >= 8) { key.put((byte) (val >>> (bits - 8))); bits -= 8; }
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA1"); mac.init(new SecretKeySpec(key.array(), "HmacSHA1"));
            byte[] h = mac.doFinal(ByteBuffer.allocate(8).putLong(counter).array());
            int code = ByteBuffer.wrap(h).getInt(h[h.length - 1] & 15) & 0x7fffffff;
            return String.format(Locale.ROOT, "%06d", code % 1_000_000);
        } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }
    public static boolean totpVerify(String secret, String code) {
        if (secret == null || code == null || !code.matches("[0-9]{6}")) return false;
        long t = System.currentTimeMillis() / 30_000; boolean ok = false;
        for (long w = -1; w <= 1; w++) ok |= MessageDigest.isEqual(totp(secret, t + w).getBytes(StandardCharsets.UTF_8), code.getBytes(StandardCharsets.UTF_8));
        return ok;
    }

    /** Trust the bytes, never the type the client claims. */
    public static String sniffImage(byte[] b) {
        if (b.length < 12) return null;
        if ((b[0] & 255) == 0xff && (b[1] & 255) == 0xd8 && (b[2] & 255) == 0xff) return "image/jpeg";
        if (Arrays.equals(Arrays.copyOf(b, 8), new byte[] {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a})) return "image/png";
        String head = new String(b, 0, 12, StandardCharsets.ISO_8859_1);
        if (head.startsWith("RIFF") && head.startsWith("WEBP", 8)) return "image/webp";
        if (head.startsWith("ftyp", 4) && Set.of("heic", "heix", "mif1", "hevc").contains(head.substring(8))) return "image/heic";
        return null;
    }
}
