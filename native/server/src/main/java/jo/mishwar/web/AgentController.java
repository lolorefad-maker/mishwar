package jo.mishwar.web;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.core.Settings;
import jo.mishwar.core.Time;
import jo.mishwar.security.Audit;
import jo.mishwar.service.Assistant;
import jo.mishwar.service.Cars;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/v1/agent")
public record AgentController(Db db, Settings settings, Audit audit, Assistant assistant, Cars cars) {
    @GetMapping("/status") Map<String, Object> status(Caller c) { return J.obj("mode", settings.agentEnabled ? "claude" : "offline", "consent", c.user().has("ai_consent_at"), "dailyLimit", settings.agentDailyLimit, "memory", assistant.memory(c.id())); }

    /** What the assistant remembers is the user's to see and wipe. */
    @DeleteMapping("/memory") Map<String, Object> forget(Caller c) { assistant.forget(c.id()); audit.log(c, "agent.memory_cleared"); return J.obj("memory", Map.of()); }

    @PostMapping("/chat")
    Map<String, Object> chat(Caller c, @RequestBody(required = false) JsonNode json) {
        // App Store 5.1.2(i): permission first, before personal data goes to an outside AI service.
        if (!c.user().has("ai_consent_at")) throw new ApiException(403, "Please allow the assistant first", "AI_CONSENT_REQUIRED");
        List<Assistant.Turn> turns = new ArrayList<>();
        for (JsonNode m : Body.of(json).items("messages", 1, 20)) { Body t = Body.of(m); turns.add(new Assistant.Turn(t.oneOf("role", List.of("user", "assistant")), t.str("content", 1, 2000))); }
        if (!turns.get(turns.size() - 1).role().equals("user")) throw new ApiException(400, "Last message must be from the user");
        String day = Time.now().substring(0, 10);
        Row used = db.one("SELECT used FROM agent_usage WHERE user_id = ? AND day = ?", c.id(), day);
        if (used != null && used.integer("used") >= settings.agentDailyLimit) throw new ApiException(429, "Daily assistant limit reached, try again tomorrow", "AGENT_LIMIT");
        db.run("INSERT IGNORE INTO agent_usage (user_id, day, used) VALUES (?,?,0)", c.id(), day);
        db.run("UPDATE agent_usage SET used = used + 1 WHERE user_id = ? AND day = ?", c.id(), day);

        Assistant.Answer a = assistant.chat(c.user(), turns); String mode = a.offline() ? "offline" : "claude";
        audit.log(c, "agent.chat", null, J.obj("mode", mode));
        return J.obj("reply", a.reply(), "cars", a.carIds().stream().map(id -> db.one("SELECT * FROM cars WHERE id = ? AND status = 'active'", id)).filter(Objects::nonNull).map(x -> cars.card(c, x)).toList(),
            "offers", a.ui().offers.stream().map(o -> { Map<String, Object> m = new LinkedHashMap<>(o); m.put("car", cars.card(c, db.one("SELECT * FROM cars WHERE id = ?", o.get("carId")))); return m; }).toList(),
            "compare", a.ui().compare, "plan", a.ui().plan, "alert", a.ui().alert, "remembered", a.ui().remembered, "mode", mode);
    }
}
