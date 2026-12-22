package jo.mishwar.service;

import jo.mishwar.security.Crypto;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Pretend payments for demo mode. Never moves money. */
@Component
@ConditionalOnProperty(name = "DEMO", havingValue = "true", matchIfMissing = true)
public class DemoGateway implements Gateway {
    private static String ref(String kind) { return "sim_" + kind + "_" + Crypto.hex(Crypto.random(6)); }
    public String name() { return "simulated"; }
    public String charge(double amount, String key) { return ref("ch"); }
    public String hold(double amount, String key) { return ref("hold"); }
    public String refund(String chargeRef, double amount, String key) { return ref("rf"); }
    public void capture(String holdRef, double amount) {}
    public void release(String holdRef) {}
}
