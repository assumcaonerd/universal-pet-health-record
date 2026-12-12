import java.net.URI
import java.util.Base64

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "br.com.capixabatechlabs.universal_pet_health_record"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_17.toString()
    }

    defaultConfig {
        applicationId = "br.com.capixabatechlabs.universal_pet_health_record"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

}

flutter {
    source = "../.."
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")
}

// Reject a distribution build before packaging, even if Flutter is invoked directly.
val apiDefine = providers.gradleProperty("dart-defines").orNull.orEmpty()
    .split(",").map { String(Base64.getDecoder().decode(it)) }
    .firstOrNull { it.startsWith("API_BASE_URL=") }?.substringAfter("=")
tasks.matching { it.name == "preReleaseBuild" || it.name == "preProfileBuild" }.configureEach {
    doFirst {
        val uri = URI(apiDefine ?: error("Configure API_BASE_URL para distribuição"))
        val host = uri.host?.lowercase()?.trimEnd('.') ?: error("API_BASE_URL inválida")
        require(uri.scheme == "https" && uri.userInfo == null && uri.query == null &&
            uri.fragment == null && !host.startsWith("127.") && !host.endsWith(".localhost") &&
            host !in setOf("localhost", "10.0.2.2", "[::1]", "0.0.0.0")) { "API externa HTTPS obrigatória" }
    }
}
