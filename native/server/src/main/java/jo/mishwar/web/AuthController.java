package jo.mishwar.web;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.jwk.source.JWKSourceBuilder;
import com.nimbusds.jose.proc.JWSVerificationKeySelector;
import com.nimbusds.jose.proc.SecurityContext;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.proc.DefaultJWTClaimsVerifier;
import com.nimbusds.jwt.proc.DefaultJWTProcessor;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Open;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import jo.mishwar.security.Audit;
import jo.mishwar.security.Crypto;
import jo.mishwar.security.Sessions;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/** Sign-up, sign-in, sessions, two-factor and passwords. */
@RestController
@RequestMapping("/v1/auth")
public class AuthController {
    private final Db db; private final Crypto crypto; private final Sessions sessions; private final Audit audit;
    private final DefaultJWTProcessor<SecurityContext> apple = new DefaultJWTProcessor<>();

    public AuthController(Db db, Crypto crypto, Sessions sessions, Audit audit, Settings settings) throws Exception {
        this.db = db; this.crypto = crypto; this.sessions = sessions; this.audit = audit;
        JWKSource<SecurityContext> keys = JWKSourceBuilder.create(URI.create("https://appleid.apple.com/auth/keys").toURL()).build();
        apple.setJWSKeySelector(new JWSVerificationKeySelector<>(JWSAlgorithm.RS256, keys));
        apple.setJWTClaimsSetVerifier(new DefaultJWTClaimsVerifier<>(settings.appleBundleId, new JWTClaimsSet.Builder().issuer("https://appleid.apple.com").build(), Set.of("sub", "exp")));
    }

    private Row user(String id) { return db.one("SELECT * FROM users WHERE id = ?", id); }
    private static String checked(String pw, String email) {
        String problem = Crypto.passwordProblem(pw, email);
        if (problem != null) throw new ApiException(400, problem, "WEAK_PASSWORD");
        return Crypto.hashPassword(pw);
    }

    @PostMapping("/register") @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> register(@Open Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json);
        String name = b.str("name", 2, 80), email = b.email("email"), phone = b.phone("phone"), lang = b.oneOf("lang", List.of("ar", "en"), "ar"), code = b.optStr("referralCode", 12);
        String pw = b.raw("password", 200);
        b.mustBeTrue("acceptTerms");
        if (db.exists("SELECT 1 x FROM users WHERE email = ?", email)) throw new ApiException(409, "An account with this email already exists", "EMAIL_TAKEN");
        String hash = checked(pw, email); String id = Db.id();
        Row inviter = code == null || code.isEmpty() ? null : db.one("SELECT id FROM users WHERE referral_code = ? AND deleted_at IS NULL", code.toUpperCase());
        db.insert("users", "id", id, "email", email, "phone", phone, "name", name, "password_hash", hash, "lang", lang, "created_at", Time.now(),
            "referred_by", inviter == null ? null : inviter.get("id"), "credit", inviter == null ? 0 : Settings.REFERRAL_CREDIT);
        Row u = user(id);
        audit.log(c.as(u), "auth.register");
        return sessions.open(c, u);
    }

    @PostMapping("/login")
    Map<String, Object> login(@Open Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); String email = b.email("email"), pw = b.raw("password", 128);
        Row u = db.one("SELECT * FROM users WHERE email = ? AND deleted_at IS NULL", email);
        if (u != null && u.has("locked_until") && u.str("locked_until").compareTo(Time.now()) > 0) throw new ApiException(429, "Too many attempts. Try again in a few minutes.", "LOCKED");
        if (!Crypto.verifyPassword(pw, u == null ? null : u.str("password_hash"))) {
            if (u != null) failed(c, u, "auth.login_failed");
            throw new ApiException(401, "Wrong email or password", "BAD_CREDENTIALS");
        }
        if (u.flag("totp_enabled")) return J.obj("mfaRequired", true, "mfaToken", sessions.mfaToken(u));
        db.run("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?", u.get("id"));
        audit.log(c.as(u), "auth.login");
        return sessions.open(c, u);
    }
    /** Five wrong passwords or codes in a row lock the account for 15 minutes. */
    private void failed(Caller c, Row u, String action) {
        db.run("UPDATE users SET failed_logins = failed_logins + 1 WHERE id = ?", u.get("id"));
        boolean lock = db.run("UPDATE users SET failed_logins = 0, locked_until = ? WHERE id = ? AND failed_logins >= 5", Time.in(Duration.ofMinutes(15)), u.get("id")) > 0;
        audit.log(c.as(u), lock ? "auth.locked" : action);
    }

    @PostMapping("/mfa")
    Map<String, Object> mfa(@Open Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); String uid = sessions.verify(b.str("mfaToken", 1, 2000), "mfa"); String code = b.str("code", 1, 10);
        Row u = uid == null ? null : db.one("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL", uid);
        if (u == null) throw new ApiException(401, "Code expired, sign in again", "MFA_EXPIRED");
        if (u.has("locked_until") && u.str("locked_until").compareTo(Time.now()) > 0) throw new ApiException(429, "Too many attempts. Try again in a few minutes.", "LOCKED");
        if (!Crypto.totpVerify(crypto.decrypt(u.str("totp_secret_enc")), code)) { failed(c, u, "auth.mfa_failed"); throw new ApiException(401, "Wrong code", "MFA_BAD_CODE"); }
        db.run("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?", uid);
        audit.log(c.as(u), "auth.login", null, J.obj("mfa", true));
        return sessions.open(c, u);
    }

    @PostMapping("/apple")
    Map<String, Object> apple(@Open Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); String token = b.str("identityToken", 1, 5000), nonce = b.optStr("nonce", 200), name = b.optStr("fullName", 80);
        JWTClaimsSet p;
        try { p = apple.process(token, null); } catch (Exception e) { throw new ApiException(401, "Apple sign-in failed", "APPLE_INVALID"); }
        if (nonce != null && !Crypto.sha256(nonce).equals(p.getClaim("nonce"))) throw new ApiException(401, "Apple sign-in failed", "APPLE_NONCE");
        Row u = db.one("SELECT * FROM users WHERE apple_sub = ? AND deleted_at IS NULL", p.getSubject());
        if (u == null) {
            String id = Db.id(); Object email = p.getClaim("email");
            // An address that already has a password account stays with it: signing in with Apple must not take it over.
            if (email != null && db.exists("SELECT 1 x FROM users WHERE email = ?", email)) email = null;
            db.insert("users", "id", id, "email", email, "name", name == null || name.isEmpty() ? "Mishwar user" : name, "apple_sub", p.getSubject(), "created_at", Time.now());
            u = user(id);
            audit.log(c.as(u), "auth.register", null, J.obj("apple", true));
        }
        if (u.has("locked_until") && u.str("locked_until").compareTo(Time.now()) > 0) throw new ApiException(429, "This account is locked.", "LOCKED");
        audit.log(c.as(u), "auth.login", null, J.obj("apple", true));
        return sessions.open(c, u);
    }

    @PostMapping("/refresh") Map<String, Object> refresh(@Open Caller c, @RequestBody(required = false) JsonNode json) { return sessions.rotate(c, Body.of(json).str("refreshToken", 20, 200)); }

    @PostMapping("/logout")
    Map<String, Object> logout(Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json); boolean all = b.bool("all", false);
        if (all) sessions.endAll(c.id()); else if (b.has("refreshToken")) sessions.end(c.id(), b.str("refreshToken", 1, 200));
        audit.log(c, all ? "auth.logout_all" : "auth.logout");
        return J.obj("ok", true);
    }
    @GetMapping("/sessions") Map<String, Object> list(Caller c) { return J.obj("activeSessions", db.count("refresh_tokens WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?", c.id(), Time.now())); }

    // ---- Two-factor (Google Authenticator, 1Password, iCloud Keychain) ----
    @PostMapping("/mfa/setup")
    Map<String, Object> setup(Caller c) {
        // A stolen access token must not be able to replace, and so switch off, an active second factor.
        if (c.user().flag("totp_enabled")) throw new ApiException(409, "Two-factor is already on. Turn it off with a code first.", "MFA_ALREADY_ON");
        String secret = Crypto.base32(Crypto.random(20));
        db.run("UPDATE users SET totp_secret_enc = ? WHERE id = ? AND totp_enabled = 0", crypto.encrypt(secret), c.id());
        String label = URLEncoder.encode("Mishwar:" + (c.user().has("email") ? c.user().str("email") : c.name()), StandardCharsets.UTF_8).replace("+", "%20");
        return J.obj("secret", secret, "otpauth", "otpauth://totp/" + label + "?secret=" + secret + "&issuer=Mishwar");
    }
    private void code(Caller c, JsonNode json) {
        if (!Crypto.totpVerify(crypto.decrypt(c.user().str("totp_secret_enc")), Body.of(json).str("code", 1, 10))) throw new ApiException(400, "Wrong code", "MFA_BAD_CODE");
    }
    @PostMapping("/mfa/enable")
    Map<String, Object> enable(Caller c, @RequestBody(required = false) JsonNode json) {
        code(c, json);
        db.run("UPDATE users SET totp_enabled = 1 WHERE id = ?", c.id());
        audit.log(c, "auth.mfa_enabled");
        return J.obj("ok", true);
    }
    @PostMapping("/mfa/disable")
    Map<String, Object> disable(Caller c, @RequestBody(required = false) JsonNode json) {
        code(c, json);
        db.run("UPDATE users SET totp_enabled = 0, totp_secret_enc = NULL WHERE id = ?", c.id());
        audit.log(c, "auth.mfa_disabled");
        return J.obj("ok", true);
    }

    @PostMapping("/password")
    Map<String, Object> password(Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json);
        if (c.user().has("password_hash") && !Crypto.verifyPassword(b.has("current") ? b.raw("current", 128) : "", c.user().str("password_hash"))) throw new ApiException(400, "Current password is wrong", "BAD_CREDENTIALS");
        db.run("UPDATE users SET password_hash = ? WHERE id = ?", checked(b.raw("next", 200), c.user().str("email")), c.id());
        sessions.endAll(c.id());
        audit.log(c, "auth.password_changed");
        return J.obj("ok", true, "signedOutEverywhere", true);
    }
}
