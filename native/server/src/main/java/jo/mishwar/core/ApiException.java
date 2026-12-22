package jo.mishwar.core;

import java.util.List;
import java.util.Map;

/** An error the client is allowed to see. */
public class ApiException extends RuntimeException {
    public final int status;
    public final String code;
    public final List<Map<String, String>> fields;

    public ApiException(int status, String message, String code) { this(status, message, code, null); }
    public ApiException(int status, String message) { this(status, message, "ERROR", null); }
    private ApiException(int status, String message, String code, List<Map<String, String>> fields) {
        super(message, null, false, false);
        this.status = status; this.code = code; this.fields = fields;
    }
    public static ApiException invalid(String path, String message) {
        return new ApiException(400, "Some fields are invalid", "VALIDATION", List.of(Map.of("path", path, "message", message)));
    }
    public static ApiException notFound(String what) { return new ApiException(404, what + " not found"); }
}
