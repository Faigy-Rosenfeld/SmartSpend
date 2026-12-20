import java.net.URI
import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.ksp)
    alias(libs.plugins.hilt)
    alias(libs.plugins.ktlint)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.openapi.generator)
}

kotlin {
    // Gradle runs and compiles on JDK 25 (ADR-0023 §1); no toolchain resolver is applied, so no JDK is downloaded.
    jvmToolchain(25)
    compilerOptions {
        jvmTarget = JvmTarget.JVM_17
    }
}

// The only place the API base URL is written (ADR-0011). Debug: the emulator host alias, or the optional
// smartspend.debugBaseUrl key of the git-ignored local.properties. Release: an HTTPS placeholder that cannot work,
// because no production URL exists yet.
val debugBaseUrlOverride: String? = Properties()
    .apply { rootProject.file("local.properties").takeIf { it.isFile }?.reader()?.use { load(it) } }
    .getProperty("smartspend.debugBaseUrl")
    ?.trim()
    ?.takeIf { it.isNotEmpty() }
val debugBaseUrl = debugBaseUrlOverride ?: "http://10.0.2.2:3000"
val releaseBaseUrl = "https://smartspend.invalid/"

// Debug cleartext is allowed only for these hosts: the emulator alias, plus the host of the override when set.
val debugCleartextHosts = listOfNotNull(
    "10.0.2.2",
    debugBaseUrlOverride?.let { URI(it).host ?: error("smartspend.debugBaseUrl has no host: it must be a full URL") },
).distinct()

abstract class GenerateNetworkSecurityConfig : DefaultTask() {
    @get:Input
    abstract val cleartextHosts: ListProperty<String>

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun generate() {
        val xmlDir = outputDir.get().asFile.resolve("xml").apply { mkdirs() }
        val domains = cleartextHosts.get().joinToString("\n") { "    <domain includeSubdomains=\"false\">$it</domain>" }
        xmlDir.resolve("network_security_config.xml").writeText(
            """
            |<?xml version="1.0" encoding="utf-8"?>
            |<network-security-config>
            |  <base-config cleartextTrafficPermitted="false" />
            |  <domain-config cleartextTrafficPermitted="true">
            |$domains
            |  </domain-config>
            |</network-security-config>
            |
            """.trimMargin(),
        )
    }
}

android {
    namespace = "com.smartspend.app"
    compileSdk = 37
    buildToolsVersion = "37.0.0"

    defaultConfig {
        applicationId = "com.smartspend.app"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildTypes {
        debug {
            buildConfigField("String", "BASE_URL", "\"$debugBaseUrl\"")
        }
        release {
            buildConfigField("String", "BASE_URL", "\"$releaseBaseUrl\"")
        }
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }

    lint {
        abortOnError = true
        warningsAsErrors = false
        lintConfig = file("lint.xml")
    }

    testOptions {
        unitTests.isIncludeAndroidResources = true
    }
}

// The debug network security config is generated at build time, so no host is committed (src/debug only).
androidComponents {
    onVariants(selector().withBuildType("debug")) { variant ->
        val generate = tasks.register<GenerateNetworkSecurityConfig>("generateDebugNetworkSecurityConfig") {
            cleartextHosts.set(debugCleartextHosts)
        }
        variant.sources.res?.addGeneratedSourceDirectory(generate, GenerateNetworkSecurityConfig::outputDir)
    }
}

// Optional user-level property (~/.gradle/gradle.properties): a Maven cache path without spaces for Robolectric.
// Only the test tasks read it; when it is absent nothing is set.
tasks.withType<Test>().configureEach {
    // The value written to the release BuildConfig, so a debug unit test can check it (release has no unit tests).
    systemProperty("smartspend.releaseBaseUrl", releaseBaseUrl)
    providers.gradleProperty("robolectricMavenRepo").orNull?.let { systemProperty("maven.repo.local", it) }
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.hilt.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.retrofit)
    implementation(libs.okhttp)
    implementation(libs.vico.compose.m3)
    // Request logging exists in the debug build only; release has no logging interceptor (AC-09.8).
    debugImplementation(libs.okhttp.logging.interceptor)

    testImplementation(platform(libs.androidx.compose.bom))
    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.androidx.compose.ui.test.junit4)
    testImplementation(libs.androidx.test.espresso.core)
    testImplementation(libs.okhttp.mockwebserver)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
}

// S1-06: Kotlin models generated from api/openapi.yaml (ADR-0011). The output is committed and never edited by hand;
// CI regenerates it and fails on any diff. Models only: no api/ package, no supporting files.
// The spec path is a URI: the Gradle plugin accepts it on this Windows machine (spaces in the path) and on Linux CI.
val generatedApiDir = layout.projectDirectory.dir("src/generated/kotlin")

openApiGenerate {
    generatorName.set("kotlin")
    inputSpec.set(rootProject.file("../api/openapi.yaml").toURI().toString())
    outputDir.set(generatedApiDir.asFile.absolutePath)
    packageName.set("com.smartspend.app.api")
    modelPackage.set("com.smartspend.app.api.model")
    globalProperties.set(mapOf("models" to "", "modelDocs" to "false", "modelTests" to "false"))
    generateModelDocumentation.set(false)
    generateModelTests.set(false)
    generateApiDocumentation.set(false)
    generateApiTests.set(false)
    configOptions.set(
        mapOf(
            "serializationLibrary" to "kotlinx_serialization",
            "dateLibrary" to "string",
            "sourceFolder" to ".",
        ),
    )
}

android.sourceSets.getByName("main").kotlin.directories.add(generatedApiDir.asFile.path)

ktlint {
    filter {
        exclude { it.file.invariantSeparatorsPath.contains("/src/generated/") }
    }
}
