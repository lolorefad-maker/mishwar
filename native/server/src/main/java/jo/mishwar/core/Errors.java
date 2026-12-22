package jo.mishwar.core;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/** One error format; never leak stack traces or SQL to clients. */
@RestControllerAdvice
public class Errors {
    private static final Logger log = LoggerFactory.getLogger(Errors.class);

    private static ResponseEntity<Map<String, Object>> out(int status, String message, String code) { return ResponseEntity.status(status).body(J.obj("error", message, "code", code)); }

    @ExceptionHandler ResponseEntity<Map<String, Object>> api(ApiException e) {
        Map<String, Object> body = J.obj("error", e.getMessage(), "code", e.code);
        if (e.fields != null) body.put("fields", e.fields);
        return ResponseEntity.status(e.status).body(body);
    }
    @ExceptionHandler({HttpMessageNotReadableException.class, HttpMediaTypeNotSupportedException.class}) ResponseEntity<Map<String, Object>> json(Exception e) { return out(400, "Invalid JSON", "BAD_JSON"); }
    @ExceptionHandler ResponseEntity<Map<String, Object>> tooLarge(MaxUploadSizeExceededException e) { return out(400, "Photo is too large (max 8 MB)", "LIMIT_FILE_SIZE"); }
    @ExceptionHandler ResponseEntity<Map<String, Object>> upload(MultipartException e) { return out(400, "Upload failed", "BAD_UPLOAD"); }
    @ExceptionHandler({NoResourceFoundException.class, HttpRequestMethodNotSupportedException.class}) ResponseEntity<Map<String, Object>> missing(Exception e) { return out(404, "Not found", "NOT_FOUND"); }
    /** Two requests waited for each other and the database stopped one; nothing was saved, so it is safe to retry. */
    @ExceptionHandler ResponseEntity<Map<String, Object>> busy(PessimisticLockingFailureException e) { return out(409, "Please try again", "BUSY"); }
    @ExceptionHandler ResponseEntity<Map<String, Object>> other(Exception e) {
        log.error("Unhandled error", e);
        return out(500, "Something went wrong. Please try again.", "SERVER_ERROR");
    }
}
