package jo.mishwar.core;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Security headers, CORS allowlist, rate limits and body size, before any controller runs. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class EdgeFilter extends OncePerRequestFilter {
    private record Window(long until, int count) {}
    private final Map<String, Window> hits = new ConcurrentHashMap<>();
    private final Settings settings;

    public EdgeFilter(Settings settings) { this.settings = settings; }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; frame-ancestors 'none'");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("X-Frame-Options", "DENY");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        if (settings.production) res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");

        // Native apps send no Origin header; browsers must be on the allowlist.
        String origin = req.getHeader("Origin");
        if (origin != null && (settings.corsOrigins.contains(origin) || (!settings.production && origin.matches("http://(localhost|127\\.0\\.0\\.1)(:\\d+)?")))) {
            res.setHeader("Access-Control-Allow-Origin", origin);
            res.addHeader("Vary", "Origin");
            if ("OPTIONS".equals(req.getMethod())) {
                res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE");
                res.setHeader("Access-Control-Allow-Headers", "authorization,content-type,idempotency-key");
                res.setHeader("Access-Control-Max-Age", "600");
            }
        }
        if ("OPTIONS".equals(req.getMethod())) { res.setStatus(204); return; }

        if (over(req.getRemoteAddr(), 60_000, settings.rateLimit)) { deny(res, 429, "Too many requests. Slow down a little.", "RATE_LIMITED"); return; }
        if (req.getRequestURI().matches("/v1/auth/(login|register|mfa|apple)(/.*)?") && over("auth:" + req.getRemoteAddr(), 15 * 60_000, settings.authRateLimit)) {
            deny(res, 429, "Too many attempts. Wait a few minutes.", "RATE_LIMITED"); return;
        }
        if (req.getRequestURI().matches("/(t|v1/share)/.*") && over("share:" + req.getRemoteAddr(), 60_000, 30)) { deny(res, 429, "Too many requests. Slow down a little.", "RATE_LIMITED"); return; }
        String type = req.getContentType();
        if (type != null && !type.startsWith("multipart/") && (req.getContentLengthLong() > 100_000 || req.getHeader("Transfer-Encoding") != null)) {
            deny(res, 413, "Request is too large", "TOO_LARGE"); return;
        }
        chain.doFilter(req, res);
    }

    private boolean over(String key, long windowMs, int limit) {
        long now = System.currentTimeMillis();
        return hits.compute(key, (k, w) -> w == null || w.until < now ? new Window(now + windowMs, 1) : new Window(w.until, w.count + 1)).count > limit;
    }
    @Scheduled(fixedDelay = 60_000) void forget() { long now = System.currentTimeMillis(); hits.values().removeIf(w -> w.until < now); }

    private static void deny(HttpServletResponse res, int status, String message, String code) throws IOException {
        res.setStatus(status); res.setContentType("application/json;charset=UTF-8");
        res.getWriter().write(J.write(J.obj("error", message, "code", code)));
    }
}
