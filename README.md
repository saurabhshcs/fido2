# FIDO2 SecureConnect

A React Native demo app showcasing FIDO2 / WebAuthn biometric authentication, built against the [WSO2 Asgardeo](https://wso2.com/asgardeo/) identity platform.

Navigation flow: **Splash → Login → Home (passkey dashboard)**

---

## Prerequisites

| Tool | Minimum version | Notes |
|------|----------------|-------|
| Node.js | 18 LTS | `node --version` |
| npm | 9+ | bundled with Node 18 |
| Java JDK | 17 | `JAVA_HOME` must point here |
| Android Studio | Hedgehog+ | Needed for SDK / NDK |
| Android SDK | API 34 (targetSdk) | Install via SDK Manager |
| Android NDK | 27.1.12297006 | Install via SDK Manager → NDK |
| Gradle | 8.6 | Downloaded automatically by the wrapper |
| Physical/virtual device | Android 8+ | API 26 minimum |

> **macOS only:** Xcode + CocoaPods are required for iOS (not covered here).

---

## 1. Clone and install

```bash
git clone <repo-url>
cd workshop/app/fido-biometric/fido2

npm install
```

---

## 2. Android environment

### Set environment variables

Add to `~/.zshrc` (or `~/.bashrc`):

```bash
export JAVA_HOME=/Library/Java/JavaVirtualMachines/jdk-17.jdk/Contents/Home   # macOS
# export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64                         # Linux

export ANDROID_HOME=$HOME/Library/Android/sdk   # macOS
# export ANDROID_HOME=$HOME/Android/Sdk          # Linux

export PATH=$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator
```

```bash
source ~/.zshrc
```

### Create local.properties

```bash
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
```

> `local.properties` is gitignored — each developer must create their own.

---

## 3. Start Metro bundler

Metro serves the JS bundle to the app at runtime. Keep this terminal open:

```bash
npx react-native start
```

---

## 4. Run on a physical Android device

1. Enable **Developer options** on the device (tap *Build number* 7 times).
2. Enable **USB debugging**.
3. Connect via USB and accept the RSA prompt on the device.

```bash
# Verify the device is visible
adb devices

# Tunnel Metro port from Mac → device
adb reverse tcp:8081 tcp:8081

# Build debug APK and install
JAVA_HOME=/Library/Java/JavaVirtualMachines/jdk-17.jdk/Contents/Home \
  ANDROID_HOME=$HOME/Library/Android/sdk \
  ./android/gradlew -p android assembleDebug

adb install -r android/app/build/outputs/apk/debug/app-debug.apk

# Launch the app
adb shell am start -n com.fido2/.MainActivity
```

> On subsequent runs, if the APK is already installed and only JS changed, Metro hot-reload handles it — no need to reinstall the APK.

---

## 5. Run on an Android emulator

```bash
# List available AVDs
emulator -list-avds

# Start one
emulator -avd <avd_name> &

# Then run (Metro auto-tunnels for emulators)
npx react-native run-android
```

---

## 6. Rebuild from scratch

If you need a clean build after pulling changes:

```bash
cd android && ./gradlew clean && cd ..
npx react-native run-android   # or use the manual steps above
```

---

## 7. Watching logs

```bash
# All React Native JS errors
adb logcat -s ReactNativeJS

# Full device log (noisy)
adb logcat

# Filtered to your app only
adb logcat --pid=$(adb shell pidof com.fido2)
```

---

## Project structure

```
fido2/
├── App.tsx                         # Root component (NavigationContainer)
├── index.js                        # RN entry point — registers "fido2" component
├── app.json                        # App name used by AppRegistry
├── src/
│   ├── navigation/
│   │   └── AppNavigator.tsx        # Stack: Splash → Login → Home
│   └── screens/
│       ├── SplashScreen.tsx        # Brand splash, auto-advances after 2 s
│       ├── LoginScreen.tsx         # Email/password form, navigates to Home
│       └── HomeScreen.tsx          # Passkey dashboard tiles + sign-out
├── android/                        # Android native project (Gradle 8.6, RN 0.74)
│   ├── app/
│   │   └── src/main/java/com/fido2/
│   │       ├── MainActivity.kt
│   │       └── MainApplication.kt  # Registers autolinked packages via PackageList
│   ├── build.gradle
│   ├── settings.gradle
│   └── gradle.properties           # newArchEnabled=false (Old Architecture)
└── docs/
    └── specs/                      # Design specs and vendor analysis
```

---

## Architecture notes

- **Old Architecture** (`newArchEnabled=false`) — uses the classic JS bridge, not JSI/Fabric. Chosen for RN 0.74 compatibility with the installed library set.
- **Autolinking** — `native_modules.gradle` generates `PackageList.java` at build time; `MainApplication.kt` calls `PackageList(this.application).packages` to register all native modules automatically.
- **Hermes** enabled (`hermesEnabled=true`) — faster startup, lower memory vs JSC.
- **Metro** serves the bundle in debug mode. The APK contains no JS — it fetches from `localhost:8081` via the `adb reverse` tunnel.

---

## Common issues

| Error | Fix |
|-------|-----|
| `sdk.dir not set` | Create `android/local.properties` (step 2) |
| `adb: no devices found` | Reconnect USB, re-run `adb reverse tcp:8081 tcp:8081` |
| `Unable to load script` | Metro not running — run `npx react-native start` first |
| `requireNativeComponent not found` | APK out of date — reinstall with `assembleDebug` |
| NDK missing | Install NDK **27.1.12297006** in Android Studio SDK Manager |
| Gradle OOM | Increase in `android/gradle.properties`: `org.gradle.jvmargs=-Xmx4096m` |
