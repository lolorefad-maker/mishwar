# kotlinx.serialization and OkHttp ship their own rules. OkHttp's optional TLS providers are not used on Android.
-dontwarn org.bouncycastle.**
-dontwarn org.conscrypt.**
-dontwarn org.openjsse.**
