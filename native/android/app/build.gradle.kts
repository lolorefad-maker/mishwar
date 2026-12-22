plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val apiUrl: String by project
val mapsKey: String by project

android {
    namespace = "jo.mishwar.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "jo.mishwar.app"
        minSdk = 28
        targetSdk = 36
        versionCode = 2
        versionName = "2.0.0"
        manifestPlaceholders["mapsKey"] = mapsKey
        buildConfigField("boolean", "HAS_MAPS", "${mapsKey.isNotBlank()}")
    }
    buildTypes {
        debug { buildConfigField("String", "API_URL", "\"${findProperty("debugApiUrl") ?: "http://10.0.2.2:4700"}\"") }
        release {
            buildConfigField("String", "API_URL", "\"$apiUrl\"")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    buildFeatures { compose = true; buildConfig = true }
    testOptions.unitTests {
        isIncludeAndroidResources = true
        all {
            it.maxHeapSize = "1500m"
            it.systemProperty("mishwar.api", System.getenv("MISHWAR_API") ?: "")
            it.systemProperty("mishwar.shots", rootProject.file("screenshots").path)
            it.systemProperty("robolectric.pixelCopyRenderMode", "hardware")
            it.testLogging { events("passed", "failed", "skipped"); exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
        }
    }
}
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    val bom = platform("androidx.compose:compose-bom:2025.11.00")
    implementation(bom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.navigation:navigation-compose:2.9.6")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.4")
    implementation("androidx.biometric:biometric:1.1.0")
    implementation("androidx.fragment:fragment-ktx:1.8.9")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("io.coil-kt.coil3:coil-compose:3.3.0")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.3.0")
    implementation("com.google.maps.android:maps-compose:6.12.2")
    testImplementation(bom)
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.16")
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
