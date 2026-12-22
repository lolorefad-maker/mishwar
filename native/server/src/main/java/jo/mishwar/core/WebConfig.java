package jo.mishwar.core;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import jo.mishwar.security.Sessions;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.MethodParameter;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/** Turns the bearer token into a Caller, and keeps every /v1/admin path for admins. */
@Configuration
public class WebConfig implements WebMvcConfigurer {
    private final Sessions sessions;
    private final Db db;
    public WebConfig(Sessions sessions, Db db) { this.sessions = sessions; this.db = db; }

    private Caller caller(HttpServletRequest req, boolean open) {
        String h = req.getHeader("Authorization");
        Row user = null;
        if (h != null && h.startsWith("Bearer ")) {
            String uid = sessions.verify(h.substring(7), null);
            user = uid == null ? null : db.one("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL", uid);
        }
        if (user == null && !open) throw h == null ? new ApiException(401, "Sign in required", "AUTH_REQUIRED") : new ApiException(401, "Session expired", "TOKEN_INVALID");
        return new Caller(user, req.getRemoteAddr(), ServletUriComponentsBuilder.fromContextPath(req).build().toUriString(), req.getHeader("User-Agent"));
    }

    @Override public void addArgumentResolvers(List<HandlerMethodArgumentResolver> list) {
        list.add(new HandlerMethodArgumentResolver() {
            @Override public boolean supportsParameter(MethodParameter p) { return p.getParameterType() == Caller.class; }
            @Override public Object resolveArgument(MethodParameter p, ModelAndViewContainer mav, NativeWebRequest web, WebDataBinderFactory f) {
                return caller(web.getNativeRequest(HttpServletRequest.class), p.hasParameterAnnotation(Open.class));
            }
        });
    }
    @Override public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
                if (!caller(req, false).admin()) throw new ApiException(403, "Admins only", "FORBIDDEN");
                return true;
            }
        }).addPathPatterns("/v1/admin/**");
    }
}
