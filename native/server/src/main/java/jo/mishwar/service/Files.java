package jo.mishwar.service;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Settings;
import jo.mishwar.security.Crypto;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** Photo and document storage. */
@Component
public record Files(Settings settings, Crypto crypto) {
    private static final Map<String, String> EXT = Map.of("image/jpeg", "jpg", "image/png", "png", "image/webp", "webp", "image/heic", "heic");
    public record Stored(String name, String mime, String sha256) {}

    private static byte[] image(MultipartFile f) {
        try {
            byte[] b = f.getBytes();
            if (Crypto.sniffImage(b) == null) throw new ApiException(415, "Only photos (JPG, PNG, WEBP, HEIC) are allowed", "BAD_FILE");
            return b;
        } catch (IOException e) { throw new ApiException(400, "Upload failed", "BAD_UPLOAD"); }
    }
    private Path path(String folder, String name) { return settings.dataDir.resolve(folder).resolve(name); }
    private Stored write(String folder, String name, byte[] original, byte[] data) {
        try { java.nio.file.Files.write(path(folder, name), data); } catch (IOException e) { throw new IllegalStateException("Could not store the file", e); }
        return new Stored(name, Crypto.sniffImage(original), Crypto.sha256(original));
    }

    /** Identity documents: encrypted with a key of their own, never publicly served. */
    public Stored savePrivate(MultipartFile f) { byte[] b = image(f); return write("private", Crypto.hex(Crypto.random(16)) + ".bin", b, crypto.encryptFile(b)); }
    public byte[] readPrivate(String name) {
        try { return crypto.decryptFile(java.nio.file.Files.readAllBytes(path("private", name))); } catch (IOException e) { throw ApiException.notFound("Document"); }
    }
    public void purge(String name) {
        try { if (name != null) java.nio.file.Files.deleteIfExists(path("private", name)); } catch (IOException e) { throw new IllegalStateException("Could not delete the document", e); }
    }

    /** Car and trip photos: random names, served from /media. Every photo is checked before any is stored. */
    public List<Stored> savePublic(List<MultipartFile> files) {
        List<byte[]> all = files.stream().map(Files::image).toList();
        return all.stream().map(b -> write("public", Crypto.hex(Crypto.random(16)) + "." + EXT.get(Crypto.sniffImage(b)), b, b)).toList();
    }
    public Path publicPath(String name) { return path("public", name); }
}
