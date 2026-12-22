package jo.mishwar.core;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/** Configuration from the environment. Same variable names as the Node server. */
@Component
public class Settings {
    public static final int MIN_AGE = 21, MIN_LICENSE_YEARS = 1, REVIEW_WINDOW_DAYS = 14, DEPOSIT_RELEASE_HOURS = 48, REFRESH_DAYS = 30, REFERRAL_CREDIT = 5, POINTS_PER_JOD = 20;
    public static final double SERVICE_FEE_RATE = 0.1, HOST_COMMISSION = 0.15;

    public final boolean production, demo, autoKyc, agentEnabled;
    public final Path dataDir;
    public final byte[] jwtSecret, masterKey;
    public final List<String> corsOrigins;
    public final String appleBundleId, agentModel;
    public final int agentDailyLimit, rateLimit, authRateLimit;

    public Settings(Environment env) throws IOException {
        production = "production".equals(env.getProperty("NODE_ENV")) || "production".equals(env.getProperty("APP_ENV"));
        demo = !"false".equals(env.getProperty("DEMO"));
        autoKyc = demo && !"false".equals(env.getProperty("DEMO_AUTO_KYC"));
        dataDir = Path.of(env.getProperty("DATA_DIR", "./data")).toAbsolutePath().normalize();
        Files.createDirectories(dataDir.resolve("private"));
        Files.createDirectories(dataDir.resolve("public"));
        String jwt = env.getProperty("JWT_SECRET"); String master = env.getProperty("MASTER_KEY");
        if (jwt == null || master == null) {
            if (production) throw new IllegalStateException("JWT_SECRET and MASTER_KEY are required in production");
            Path file = dataDir.resolve(".dev-secrets.json");
            if (!Files.exists(file)) Files.writeString(file, J.write(J.obj("jwt", random(48), "master", random(32))));
            JsonNode s = J.tree(Files.readString(file));
            jwt = s.get("jwt").stringValue(); master = s.get("master").stringValue();
        }
        jwtSecret = jwt.getBytes(StandardCharsets.UTF_8);
        masterKey = Base64.getDecoder().decode(master);
        if (jwtSecret.length < 32 || masterKey.length != 32) throw new IllegalStateException("JWT_SECRET needs 32+ characters and MASTER_KEY needs 32 bytes in base64");
        corsOrigins = List.of(env.getProperty("CORS_ORIGINS", "http://localhost:8081,http://localhost:19006").split(","));
        appleBundleId = env.getProperty("APPLE_BUNDLE_ID", "jo.mishwar.app");
        agentModel = env.getProperty("AGENT_MODEL", "claude-opus-5-5");
        agentDailyLimit = env.getProperty("AGENT_DAILY_LIMIT", Integer.class, 60);
        agentEnabled = (env.containsProperty("ANTHROPIC_API_KEY") || env.containsProperty("ANTHROPIC_AUTH_TOKEN")) && !"offline".equals(env.getProperty("AGENT_MODE"));
        rateLimit = env.getProperty("RATE_LIMIT", Integer.class, 240);
        authRateLimit = env.getProperty("AUTH_RATE_LIMIT", Integer.class, 20);
    }
    private static String random(int n) { byte[] b = new byte[n]; new SecureRandom().nextBytes(b); return Base64.getEncoder().encodeToString(b); }
}
