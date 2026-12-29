package jo.mishwar.web;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.J;
import jo.mishwar.core.Settings;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public record PublicController(Settings settings, jo.mishwar.service.Files files) {
    @GetMapping("/health") Map<String, Object> health() { return J.obj("ok", true, "service", "mishwar", "demo", settings.demo, "agent", settings.agentEnabled ? "claude" : "offline"); }

    /** Car and trip photos. The name pattern leaves no room for a path. */
    @GetMapping("/media/{name:(?:[0-9a-f]{32}|demo-[a-z0-9-]{1,50})\\.(?:jpg|png|webp|heic)}")
    ResponseEntity<FileSystemResource> media(@PathVariable String name) {
        Path p = files.publicPath(name);
        if (!Files.exists(p)) throw new ApiException(404, "Not found", "NOT_FOUND");
        String type = "image/" + (name.endsWith("jpg") ? "jpeg" : name.substring(name.lastIndexOf('.') + 1));
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic()).contentType(MediaType.parseMediaType(type)).body(new FileSystemResource(p));
    }
}
