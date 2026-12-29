package jo.mishwar.web;

import java.util.Map;
import jo.mishwar.core.ApiException;
import jo.mishwar.core.Body;
import jo.mishwar.core.Caller;
import jo.mishwar.core.Db;
import jo.mishwar.core.J;
import jo.mishwar.core.Row;
import jo.mishwar.security.Audit;
import jo.mishwar.service.Alerts;
import jo.mishwar.service.Cars;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/v1/alerts")
public record AlertController(Db db, Audit audit, Alerts alerts) {
    @GetMapping Map<String, Object> list(Caller c) { return J.obj("items", alerts.of(c.id()).stream().map(Alerts::out).toList()); }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> create(Caller c, @RequestBody(required = false) JsonNode json) {
        Body b = Body.of(json);
        Row a = alerts.create(c.id(), b.oneOf("city", Cars.CITIES, null), b.oneOf("type", Cars.TYPES, null), b.has("minSeats") ? b.integer("minSeats", 2, 9) : null, b.has("maxDay") ? b.money("maxDay", 2000) : null);
        audit.log(c, "alert.created", a.str("id"));
        return J.obj("alert", Alerts.out(a));
    }

    @DeleteMapping("/{id}")
    Map<String, Object> delete(Caller c, @PathVariable String id) {
        if (db.run("DELETE FROM price_alerts WHERE id = ? AND user_id = ?", id, c.id()) == 0) throw ApiException.notFound("Alert");
        return J.obj("ok", true);
    }
}
