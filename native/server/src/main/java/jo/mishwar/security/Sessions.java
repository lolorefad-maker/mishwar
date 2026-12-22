package jo.mishwar.security;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.MACVerifier;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.time.Duration;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import org.springframework.stereotype.Component;

/** Short-lived access tokens and rotating refresh tokens. */
@Component
public record Sessions(Db db, Settings settings, Audit audit) {
    public String mfaToken(Row user) { return sign(user, Duration.ofMinutes(5), "mfa"); }

    private String sign(Row user, Duration life, String purpose) {
        try {
            Date now = new Date();
            var claims = new JWTClaimsSet.Builder().subject(user.str("id")).issuer("mishwar").audience("mishwar-app").claim("role", user.str("role"))
                .issueTime(now).expirationTime(new Date(now.getTime() + life.toMillis()));
            if (purpose != null) claims.claim("purpose", purpose);
            SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims.build());
            jwt.sign(new MACSigner(settings.jwtSecret));
            return jwt.serialize();
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    /** Returns the user id, or null when the token is not valid for this purpose (null means normal access). */
    public String verify(String token, String purpose) {
        try {
            SignedJWT jwt = SignedJWT.parse(token);
            if (!JWSAlgorithm.HS256.equals(jwt.getHeader().getAlgorithm()) || !jwt.verify(new MACVerifier(settings.jwtSecret))) return null;
            JWTClaimsSet c = jwt.getJWTClaimsSet();
            boolean ok = "mishwar".equals(c.getIssuer()) && List.of("mishwar-app").equals(c.getAudience())
                && c.getExpirationTime() != null && c.getExpirationTime().after(new Date()) && Objects.equals(purpose, c.getStringClaim("purpose"));
            return ok ? c.getSubject() : null;
        } catch (Exception e) { return null; }
    }

    private String issueRefresh(String userId, String device, String family) {
        String token = Crypto.token();
        String d = device == null ? null : device.substring(0, Math.min(120, device.length()));
        db.insert("refresh_tokens", "id", Db.id(), "user_id", userId, "family", family, "token_hash", Crypto.sha256(token), "device", d, "created_at", Time.now(), "expires_at", Time.in(Duration.ofDays(Settings.REFRESH_DAYS)));
        return token;
    }
    public Map<String, Object> open(Caller c, Row user) { return out(user, issueRefresh(user.str("id"), c.device(), Db.id())); }
    private Map<String, Object> out(Row user, String refresh) { return J.obj("accessToken", sign(user, Duration.ofMinutes(15), null), "refreshToken", refresh, "user", self(user)); }

    /** An already-used token means it was stolen: the whole family is ended and the user signs in again. */
    public Map<String, Object> rotate(Caller c, String token) {
        Row row = db.one("SELECT * FROM refresh_tokens WHERE token_hash = ?", Crypto.sha256(token));
        if (row == null) throw new ApiException(401, "Invalid session", "SESSION_INVALID");
        if (!row.has("revoked_at") && row.str("expires_at").compareTo(Time.now()) < 0) throw new ApiException(401, "Session expired", "SESSION_EXPIRED");
        // The conditional update decides the winner when two requests carry the same token.
        if (db.run("UPDATE refresh_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL", Time.now(), row.get("id")) == 0) {
            db.run("UPDATE refresh_tokens SET revoked_at = ? WHERE family = ? AND revoked_at IS NULL", Time.now(), row.get("family"));
            Row owner = new Row(); owner.put("id", row.get("user_id"));
            audit.log(c.as(owner), "auth.refresh_reuse_detected", row.str("family"));
            throw new ApiException(401, "Session ended for your safety. Please sign in again.", "SESSION_REUSED");
        }
        Row user = db.one("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL", row.get("user_id"));
        if (user == null) throw new ApiException(401, "Invalid session", "SESSION_INVALID");
        return out(user, issueRefresh(user.str("id"), row.str("device"), row.str("family")));
    }
    public void end(String userId, String token) { db.run("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND token_hash = ? AND revoked_at IS NULL", Time.now(), userId, Crypto.sha256(token)); }
    public void endAll(String userId) { db.run("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL", Time.now(), userId); }

    public static Map<String, Object> publicUser(Row u) {
        return J.obj("id", u.get("id"), "name", u.get("name"), "bio", u.get("bio"), "verified", u.is("kyc_status", "verified"), "memberSince", u.str("created_at").substring(0, 10));
    }
    public static Map<String, Object> self(Row u) {
        Map<String, Object> m = publicUser(u);
        m.putAll(J.obj("email", u.get("email"), "phone", u.get("phone"), "role", u.get("role"), "lang", u.get("lang"), "kycStatus", u.get("kyc_status"), "kycNote", u.get("kyc_note"),
            "dob", u.get("dob"), "licenseIssued", u.get("license_issued"), "mfaEnabled", u.flag("totp_enabled"), "points", u.get("points"), "credit", u.get("credit"),
            "payoutMethod", u.get("payout_hint"), "aiConsent", u.has("ai_consent_at"), "hasPassword", u.has("password_hash"), "apple", u.has("apple_sub")));
        return m;
    }
}
