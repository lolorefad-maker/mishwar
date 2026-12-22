package jo.mishwar.core;

/** Who is making the request. user is null on public endpoints when nobody is signed in. */
public record Caller(Row user, String ip, String base, String device) {
    public String id() { return user == null ? null : user.str("id"); }
    public String name() { return user.str("name"); }
    public boolean admin() { return user != null && user.is("role", "admin"); }
    public Caller as(Row u) { return new Caller(u, ip, base, device); }
    public void requireVerified() {
        if (!user.is("kyc_status", "verified")) throw new ApiException(403, "Verify your ID and driving licence first", "KYC_REQUIRED");
    }
}
