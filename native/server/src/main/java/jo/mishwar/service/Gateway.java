package jo.mishwar.service;

/**
 * Card gateway. Production implements this with HyperPay, PayTabs or Network International: the app opens the
 * gateway's own checkout, so card numbers never reach this server.
 */
public interface Gateway {
    String name();
    /** Each call returns the gateway's reference, or throws when the card is declined. */
    String charge(double amount, String key);
    String hold(double amount, String key);
    String refund(String chargeRef, double amount, String key);
    void capture(String holdRef, double amount);
    void release(String holdRef);
}
