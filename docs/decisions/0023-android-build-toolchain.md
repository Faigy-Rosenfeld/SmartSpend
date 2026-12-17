# ADR-0023 — Android Build Toolchain: JDK 25, Java 17 Bytecode, API 37.0, Pinned Versions; Hebrew-Only Demo Scope

- **Status:** Accepted
- **Accepted-by:** owners (both partners), 2026-12-17, relayed by ceo: odelianakache on PR #42 (https://github.com/Faigy-Rosenfeld/SmartSpend/pull/42#issuecomment-7800513114): "I accept ADR-0023, including §5 (Hebrew-only demo scope)"; faigyrosenfeld in chat: "I accept ADR-0023 as owner, pending Odelia, after one addition: if JDK 25 fails in CI or on Odelia's machine, the fallback is JDK 21 (not 17, because of the AGP 9.3 lint crash). Write that in the ADR."
- **Date:** 2026-12-17
- **Resolves:** JDK, bytecode target and build tool versions for the Android project (no ADR so far; S1-16). Applies ADR-0015 §Android SDK level and ADR-0011 without changing their tool and SDK choices. §5 is a temporary exception for S1-16 to S1-21 to the English and language-switch rules of ADR-0002, ADR-0011, ADR-0012 and ADR-0016, and to the acceptance criteria listed there.

## Context
ADR-0011 chooses the Android stack and ADR-0015 fixes `compileSdk = 37` and `targetSdk = 37`. Neither names a JDK, a bytecode target or tool versions. These depend on each other: each Kotlin version documents the Gradle and Android Gradle Plugin (AGP) versions it fully supports, each AGP version supports API levels up to a maximum, and libraries can demand a minimum compile SDK.

Owner instructions (faigyrosenfeld, 2026-12-17):
- JDK 25 everywhere, including the CI build (recorded on the S1-16 card).
- Verbatim, relayed by ceo: "Ask the cto: is there a reason not to use Kotlin's documented range (AGP 9.3.1, Gradle 9.7.0)? If those support API 37 and JDK 25, use them. If not, keep your set, but write in ADR-0023 that it's outside the documented range and was verified only locally."

They do support both, so this ADR uses them.

## Decision

### 1. JDK and bytecode
- **JDK 25** runs Gradle and compiles the code, on both partners' computers and in CI.
- **Fallback: JDK 21.** Owner decision (faigyrosenfeld, 2026-12-17, verbatim): "if JDK 25 fails in CI or on Odelia's machine, the fallback is JDK 21 (not 17, because of the AGP 9.3 lint crash)." Both computers, CI and the toolchain setting then move to 21 together, in one PR. The versions in §3 and the bytecode target of 17 do not change. The switch needs no new ADR; the error that caused it is recorded on the card.
- The Gradle Java toolchain is set to 25 (21 after the fallback). No toolchain resolver plugin is added, so Gradle does not download a JDK.
- **Java and Kotlin bytecode target: 17.** The JDK that builds the app and the bytecode inside it are separate settings. Google's table of Java versions supported by Android stops at 17.

### 2. SDK
- `compileSdk = 37` and `targetSdk = 37`, written exactly as in ADR-0015. AGP reads `compileSdk = 37` as platform **37.0** (`platforms;android-37.0`); an installed 37.1 or 37.2 does not replace it. `minSdk` stays 26 (ADR-0011).
- `buildToolsVersion = "37.0.0"`, set explicitly. Without it AGP 9.3 uses 36.0.0.

### 3. Versions
All are pinned in `gradle/libs.versions.toml`, except Gradle, which is pinned in the wrapper.

| Tool | Version | Why this one |
|---|---|---|
| Kotlin | 2.4.21 | Kotlin 2.5.0 fails with Hilt 2.61, which reads Kotlin metadata only up to 2.4.0 |
| AGP | 9.3.1 | Highest AGP that Kotlin 2.4.21 documents; supports up to API 37 |
| Gradle | 9.7.0 | Highest Gradle that Kotlin 2.4.21 documents; AGP 9.3 needs 9.5.0+; runs on JDK 25 since 9.1.0 |
| KSP | 2.3.16 | Needs Gradle 8.13+ and Kotlin 2.2.10+ |
| Hilt | 2.61 | Supports AGP 9 since 2.59 |
| ktlint Gradle plugin | 15.0.1 | Supports Kotlin 2.4.0 since 15.0.0 |
| Compose BOM | **2026.09.00** (Compose 1.12.1, Material 3 1.4.0) | Newest BOM that compiles against 37.0; 2026.11.01 and later need 37.1 |
| Robolectric | 4.18.1 | Supports SDK 37 since 4.17 |
| Espresso (tests only) | 3.7.0 | Compose 1.12.1 brings 3.5.0, which fails on SDK 37 |

### 4. Changing versions
- Kotlin, AGP and Gradle stay inside the range in Kotlin's table (source 1). Leaving it needs a new ADR.
- Other upgrades within these rules need their own PR but no ADR.
- The Compose BOM stays at 2026.09.00 until `compileSdk` is raised to 37.1 or higher, which is a deliberate change (ADR-0015).

### 5. Temporary demo scope: Hebrew only (S1-16 to S1-21)
Owner decision (faigyrosenfeld, 2026-12-17, verbatim): "Hebrew-only scope confirmed. [...] Yes, Hebrew-only also covers S1-17 to S1-21. Add one temporary demo-scope note covering all of them, in PR 0, so Odelia accepts everything in one review. Don't edit each spec separately."

This section is that note. Until S1-26 (after the demo), the Android app has no English strings, no language switch and no saved language choice. For S1-16 to S1-21, qa and the pm check the items below in Hebrew only. **Only the English part is deferred to S1-26; everything else in each item still applies.**

| Acceptance criterion | Deferred to S1-26 | Still applies now |
|---|---|---|
| AC-01.17 | English messages | Loading, success and error states; a Hebrew message for every listed code and for an unknown code |
| AC-02.18 | The flow and error messages in English | The whole flow in Hebrew (RTL); a Hebrew message for every error code of Spec 02 |
| AC-04.11 | The chart in English (LTR); `en-IL` formats | The chart in Hebrew (RTL axis and legend); `he-IL` formats |
| AC-04.20, AC-04.21 | The label "Credit" | The label "זיכוי", with no minus sign; the API values; the chart accepts negative values |
| AC-04.24 | The transfers line in English | The line in Hebrew, also when it is 0 |
| AC-08.17 | The list, picker and correction in English | The same in Hebrew (RTL); custom names exactly as typed |
| AC-10.6 | Translating error codes into English in the app | Translating them into Hebrew; a generic message for an unknown code; the whole API part, including the English `message` field |

| ADR rule | Deferred to S1-26 | Still applies now |
|---|---|---|
| ADR-0002 §Decision, §Consequences | English UI, `en-IL`, the in-app switch, strings in both files, the screen check in LTR | Hebrew as the default, no hard-coded strings, RTL, category names by key, data not translated |
| ADR-0011 §Stack, §Testing | English `strings.xml`; the Compose UI test runs in English | The same tests in Hebrew (RTL) |
| ADR-0012 §Authentication endpoints, §Dashboard, §Consequences | Applying the account's language at sign-in, `PATCH /auth/me` on a language change, English error texts, the label "Credit" | Everything else, including the server side of `language` |
| ADR-0016 §3, §Consequences | The label "Credit" | The label "זיכוי" |

- **The server and the contract do not change.** AC-01.10 and AC-08.13 apply in full. The app shows Hebrew even if the account's language is `en`.
- Where a rule says "active language" (AC-04.25, ADR-0017), that language is Hebrew.
- Every UI string is in string resources, and layouts use `start`/`end`, never `left`/`right`, so S1-26 can add English without rebuilding screens.
- The Hebrew strings are in `res/values/strings.xml` for now, because Android needs a default version of every string. S1-26 moves them to `res/values-iw/` and puts English in `res/values/`, as ADR-0002 says.
- **The app sets its locale to Hebrew itself, whatever the phone's language is.** Otherwise a phone set to English or French would show the Hebrew text in a left-to-right layout. A test covers this with a non-Hebrew phone language.

## What was verified
On one computer (Windows 11, JDK 25.0.4.1) on 2026-12-17, with a throwaway project outside the repository that used every version in §3:
- `assembleDebug`, `ktlintCheck`, `lint` and one Hebrew Compose test on SDK 37 passed in one run with all tasks executed. Lint reported 0 errors and 3 warnings.
- The compiled Kotlin and Java classes are Java 17 (class file major version 61).
- With the phone set to French, the layout was left to right. After the app set its locale to Hebrew, it was right to left (Robolectric, SDK 32).
- With Compose BOM 2026.12.00 the build failed, because Compose 1.13.1 needs compile SDK 37.1. With BOM 2026.09.00 and no explicit Espresso version, the build passed and the test failed (`InputManager.getInstance()` not found).

**JDK 21 fallback, from the sources only (no build was run with it):**
- Gradle 9.7.0 runs on JDK 21 (source 4), and AGP 9.3 needs JDK 17 or later (source 3).
- The AGP 9.3 lint crash should not affect JDK 21. The release note names JDK 17 and the missing method `List.removeLast()`, which Java has had since version 21 (source 8).
- Robolectric 4.18.1 needs Java 21 or later for SDK 37 tests (source 9), so 21 is the lowest JDK that fits this set.

**Not verified:** any build with JDK 21, the build in GitHub Actions (the Ubuntu 24.04 image lists JDK 25, platform 37.0 and Build-Tools 37.0.0), the build on the other partner's computer, the app on a device or emulator, and libraries that later PRs add. AGP documents JDK 17 as its minimum and states no maximum, so JDK 25 with AGP 9.3.1 rests on Gradle's documented support and the local test.

## Consequences
- Both computers need JDK 25 (21 after the fallback), platform 37.0 and Build-Tools 37.0.0.
- The build must not be moved to JDK 17: AGP 9.3 lint crashes there, and the fix is in AGP 9.3.2, which is above Kotlin 2.4.21's documented range. Robolectric tests on SDK 37 would not run there either.
- ADR-0015 needs no amendment note: `compileSdk = 37` is used as written.
- The app uses Compose 1.12.1 although 1.13.1 exists.
- Until S1-26 is done, S1-17 to S1-21 can be finished without their English parts, and the demo is in Hebrew only.
- S1-26 delivers every item in the "Deferred" columns of §5. §5 then ends, and the listed criteria and ADR rules apply in full again.

## Alternatives considered
- **AGP 9.4.1, Gradle 9.7.1 and platform 37.2** — also passed the same local checks, with Compose BOM 2026.12.00. It is just above Kotlin's documented range and would need a note on ADR-0015. Rejected by the owner's rule above.
- **Platform 37.1 with AGP 9.3.1** — documented as supported, and would allow the newest Compose BOM. Not tested, and goes beyond the literal `compileSdk = 37`.
- **Kotlin 2.5.0** — its range includes AGP 9.4.1, but Hilt 2.61 fails with it.
- **Bytecode target 25** — above the Java versions Google documents for Android.

## Sources
1. Kotlin, Gradle and AGP ranges: https://kotlinlang.org/docs/gradle-configure-project.html
2. AGP per API level and minimum Gradle: https://developer.android.com/build/releases/about-agp
3. AGP 9.3 compatibility and the 9.3.2 lint fix: https://developer.android.com/build/releases/past-releases/agp-9-3-0-release-notes
4. Gradle and Java: https://docs.gradle.org/current/userguide/compatibility.html
5. Java versions on Android: https://developer.android.com/build/jdks
6. KSP, Hilt, ktlint plugin and Robolectric: the GitHub releases of `google/ksp`, `google/dagger`, `JLLeitschuh/ktlint-gradle` and `robolectric/robolectric`
7. GitHub image: https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md
8. `List.removeLast()`, "Since: 21": https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html
9. Java version per SDK in Robolectric 4.18.1: https://github.com/robolectric/robolectric/blob/robolectric-4.18.1/robolectric/src/main/java/org/robolectric/plugins/DefaultSdkProvider.java
