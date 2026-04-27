# Asgardeo Admin Guide — FIDO2 / Passkey Configuration

This guide covers every console setting an Asgardeo organisation administrator must
configure before the mobile app's biometric enrollment and login flows will work.

---

## Prerequisites

| Item | Requirement |
|------|-------------|
| Asgardeo account | Organisation admin role |
| Application | Mobile Application already created (App-native Authentication API enabled) |
| Login flow | At least one primary authenticator (e.g. Username & Password) configured |

---

## 1  Enable Passkey at the Organisation Level

Passkey must be activated as an MFA factor before it can appear in any login flow.

1. In the Asgardeo Console left sidebar, go to **Login & Registration → Multi-Factor
   Authentication**.
2. Locate the **Passkey** tile and toggle it **ON**.
3. Click **Update** to save.

> If the tile is not visible, your Asgardeo plan may not include FIDO2. Contact WSO2
> support to confirm your subscription includes the WebAuthn/Passkey feature.

---

## 2  Enable Passkey Progressive Enrollment  ← FIXES THE HTTP 403

This is the critical toggle that is currently **disabled** (shown in the blue banner
at the top of the login flow editor).

**Why it matters:** Without progressive enrollment, Asgardeo's
`/api/users/v2/me/webauthn/start-registration` API rejects all calls with HTTP 403,
even when a valid user access token is supplied. The app can only prompt users to
register their passkey if Asgardeo permits in-flow / in-app enrollment.

### Steps

1. Go to **Applications → [Your Mobile Application]**.
2. Click the **Login Flow** tab.
3. In the blue banner at the top of the canvas, click **Learn More** or locate the
   **Passkey** authenticator card and open its settings (gear icon ⚙).
4. Under **Passkey Settings**, enable the toggle:
   **"Allow users to enroll passkeys during sign-in (Progressive Enrollment)"**
5. Click **Update** / **Save** to apply.

After saving, the blue banner will disappear and the Asgardeo WebAuthn API will
accept registration requests from your BFF.

---

## 3  Confirm the Login Flow  ← FIXES "no enrolled passkey" ERROR

The login flow must have Passkey as a **parallel option inside Step 1**, not as a
mandatory second step. A common misconfiguration is adding Passkey as a sequential
step (using the `+` button *between* steps), which forces Passkey as MFA for every
login — causing `ABA-60003 no.enrolled.passkey.found` for users who have no passkey yet.

The target structure:

```
Step 1 (parallel options — user picks one):
  ├── Username & Password
  ├── Push Notification
  ├── Passkey              ← parallel option, NOT a second step
  └── Magic Link
```

### If you have a second step containing only Passkey:

1. In the Login Flow editor, locate **Step 2** (the block after the first step).
2. Click the **trash icon** on Step 2 to delete it entirely.
3. Click **Update**.

### If Passkey is missing from Step 1:

1. Click **+ Add Authentication** *inside* Step 1 (the button inside the step box, not
   the `+` between steps).
2. Search for **Passkey** and add it.
3. Click **Update**.

---

## 4  Application Settings — App-native Authentication API

The mobile app uses Asgardeo's headless App-native Authentication API (no browser
redirect). This must be explicitly enabled.

1. Go to **Applications → [Your Mobile Application] → Advanced**.
2. Under **Application Native Authentication**, ensure the toggle is **ON**.
3. Click **Update**.

Verify the following fields in the **Protocol** (OAuth 2.0 / OIDC) tab:

| Field | Required value |
|-------|---------------|
| Allowed grant types | Authorization Code |
| PKCE | Enabled (mandatory) |
| Redirect URI | `http://localhost:3001/auth/callback` |
| Allowed origins | `http://localhost:3001` |
| User attributes | `email`, `displayName` (mapped to OIDC claims) |

---

## 5  User Attribute / Claim Mapping

The BFF expects the OIDC ID token to carry `email` and `name` (displayName). Ensure
both claims are included.

1. Go to **Applications → [Your App] → User Attributes**.
2. Add and mark as **mandatory** (or at least requested):
   - `Email` → maps to `email`
   - `Display Name` → maps to `name`
3. Click **Update**.

---

## 6  WebAuthn RP ID and Native App Domain Association

### 6.1  What is the RP ID?

The **Relying Party ID (RP ID)** is the domain that "owns" the passkey. The OS
validates on every `Passkey.create()` / `Passkey.get()` call that the calling app is
cryptographically authorised to act for that domain.

| Platform | What happens without domain association |
|----------|----------------------------------------|
| Android  | `CredentialManager` rejects the call silently — **no fingerprint dialog appears** |
| iOS      | `ASAuthorization` fails immediately — **no Face ID / Touch ID dialog appears** |

> **This is why you see "Set Up Biometric" but no fingerprint prompt.** The OS
> rejects `Passkey.create()` before any UI is shown.

### 6.2  The RP ID for Asgardeo SaaS is `asgardeo.io`

Asgardeo (cloud) uses `asgardeo.io` as the WebAuthn RP ID. The BFF does not
configure this — it forwards the options returned by Asgardeo's
`/api/users/v2/me/webauthn/start-registration` endpoint directly to the app. Whatever
`rp.id` Asgardeo includes in that response is what the passkey is bound to.

The Digital Asset Links file is therefore hosted by Asgardeo at:
`https://asgardeo.io/.well-known/assetlinks.json`

You cannot edit this file yourself. Instead you **register your Android app with
Asgardeo** and they add your app's package fingerprint to their file. See Section 7.

### 6.3  Add a FIDO2 Trusted Origin in Asgardeo

> **Note**: The exact console path varies by Asgardeo version. If you cannot find the
> path below, check under the application's **Advanced** tab or search the Asgardeo
> docs for "FIDO2 Trusted Origins".

1. In the Asgardeo Console left sidebar, go to
   **Login & Registration → Multi-Factor Authentication**.
2. Locate the **Passkey** tile and click **Configure** (or the gear icon).
3. Under **Trusted Origins**, click **+ Add Origin**.
4. Enter your BFF or app server origin, e.g. `http://localhost:3001` for development.
5. Click **Save**.

This step allows the Asgardeo FIDO2 API to accept registration requests originating
from your BFF. It is separate from the Android/iOS app registration in Section 7.

---

## 7  Android — Register Your App with Asgardeo

Because the RP ID is `asgardeo.io`, Asgardeo manages the
`https://asgardeo.io/.well-known/assetlinks.json` file. To get your Android app's
fingerprint added to that file, you register your app through the Asgardeo console.

### 7.1  Generate the SHA-256 fingerprint

```bash
# Debug keystore (development builds — on Mac)
keytool -list -v \
  -keystore ~/.android/debug.keystore \
  -alias androiddebugkey \
  -storepass android \
  -keypass android \
  | grep "SHA256"

# Release keystore (production builds)
keytool -list -v \
  -keystore /path/to/release.keystore \
  -alias <alias> \
  -storepass <storepass> \
  | grep "SHA256"
```

Copy the `SHA256:` value (format: `AA:BB:CC:...` — 32 colon-separated hex bytes).

### 7.2  Find your app's package name

```bash
grep "applicationId" android/app/build.gradle
# → applicationId "com.fido2"   (or whatever your package is)
```

### 7.3  Register the app in Asgardeo console

Asgardeo has a dedicated flow for registering native Android apps for FIDO2.
The exact console path depends on the Asgardeo version — try these in order:

**Option A — Application-level setting:**
1. Go to **Applications → [Your Mobile Application] → Advanced**.
2. Look for a **FIDO2 / Passkey** section.
3. Under **Android Applications** (or "Trusted Apps"), click **+ Add App**.
4. Enter your `package_name` and `sha256_cert_fingerprints`.
5. Click **Save / Update**.

**Option B — Organisation-level Passkey settings:**
1. Go to **Login & Registration → Multi-Factor Authentication → Passkey** (configure).
2. Look for an **Android App** or **Trusted Applications** tab.
3. Add your package name and SHA-256 fingerprint.

**Option C — Asgardeo Support:**
If neither path above is visible in your Asgardeo plan, raise a support ticket
with WSO2/Asgardeo providing your `package_name` and SHA-256 fingerprint. They
will add it to `https://asgardeo.io/.well-known/assetlinks.json` manually.

> After Asgardeo adds your entry, verify it appeared:
> ```bash
> curl https://asgardeo.io/.well-known/assetlinks.json | python3 -m json.tool
> # Look for your package_name in the output
> ```

### 7.4  Update `AndroidManifest.xml`

Add an intent filter with `android:autoVerify="true"` so Android verifies the
Digital Asset Link at install time and trusts the app for `asgardeo.io` passkeys:

```xml
<activity
  android:name=".MainActivity"
  ...>

  <!-- existing MAIN / LAUNCHER intent filter -->
  <intent-filter>
    <action android:name="android.intent.action.MAIN" />
    <category android:name="android.intent.category.LAUNCHER" />
  </intent-filter>

  <!-- Digital Asset Links — required for Passkey / CredentialManager on asgardeo.io -->
  <intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data
      android:scheme="https"
      android:host="asgardeo.io" />
  </intent-filter>

</activity>
```

Rebuild and reinstall the app after editing this file:
```bash
npx react-native run-android
```

---

## 8  iOS — Associated Domains

iOS validates passkey ownership via **Associated Domains**. The app must declare the
RP ID domain in its entitlements, and the domain must serve an
`apple-app-site-association` (AASA) file.

### 8.1  Add the Associated Domains entitlement

In Xcode:
1. Select the project target → **Signing & Capabilities**.
2. Click **+ Capability** → **Associated Domains**.
3. Add an entry: `webcredentials:your-app-domain.com`

Or edit `ios/<AppName>/<AppName>.entitlements` directly:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.developer.associated-domains</key>
  <array>
    <string>webcredentials:your-app-domain.com</string>
  </array>
</dict>
</plist>
```

### 8.2  Create the `apple-app-site-association` file

Host the following at `https://your-app-domain.com/.well-known/apple-app-site-association`
(no `.json` extension):

```json
{
  "webcredentials": {
    "apps": [
      "TEAMID.com.your.app.bundle"
    ]
  }
}
```

Replace:
- `TEAMID` → your Apple Developer Team ID (10-character string from Apple Developer Console)
- `com.your.app.bundle` → the Bundle ID from Xcode / `ios/<AppName>/Info.plist`

### 8.3  Simulator note

Passkeys do **not** work on iOS Simulator. You must use a **physical iPhone or iPad**
signed in to iCloud with a Keychain account.

---

## 9  Verification Checklist

Run through this list in order before attempting biometric enrollment:

**Asgardeo Console**
- [ ] Passkey is **ON** in Multi-Factor Authentication settings
- [ ] **Passkey progressive enrollment** toggle is **ON** in the application login flow
- [ ] Blue "Passkey progressive enrollment is disabled" banner is **gone**
- [ ] **Passkey** authenticator card is present in **Step 1** of the login flow (parallel option, not Step 2)
- [ ] App-native Authentication API is **enabled** on the application
- [ ] PKCE is **enabled** on the OAuth 2.0 / OIDC protocol settings
- [ ] Redirect URI `http://localhost:3001/auth/callback` is registered
- [ ] A **FIDO2 Trusted Origin** for your app domain is registered under Security settings

**Android (physical device)**
- [ ] App `package_name` and `sha256_cert_fingerprints` registered with Asgardeo console (Section 7.3)
- [ ] Entry visible in `curl https://asgardeo.io/.well-known/assetlinks.json`
- [ ] `AndroidManifest.xml` has `android:autoVerify="true"` intent filter for `asgardeo.io` (Section 7.4)
- [ ] App is rebuilt and reinstalled after manifest change

**iOS (physical device)**
- [ ] `webcredentials:<domain>` is in the app's Associated Domains entitlement
- [ ] `apple-app-site-association` is hosted at `https://<domain>/.well-known/apple-app-site-association`
- [ ] Device is signed in to iCloud

**BFF**
- [ ] `MOCK_AUTH=false` (real Asgardeo is used, which returns the real RP ID)
- [ ] `FIDO2_ENABLED=true`
- [ ] BFF restarted after `.env` changes

Once all boxes are checked, restart the BFF and tap **Set Up Biometric** in the app.
The BFF logs should show:

```
[GET  /auth/fido2/start-registration] → Asgardeo 200 OK
[POST /auth/fido2/finish-registration] → Asgardeo 200 OK
```

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| No fingerprint / Face ID dialog when tapping "Set Up Biometric" | App not associated with the RP ID domain | Sections 7–8: configure Digital Asset Links (Android) or Associated Domains (iOS) |
| "Biometric enrolment was cancelled or is not available on this device" | Same as above, or biometrics not enrolled on device | Check OS Settings → Biometrics; verify domain association |
| HTTP 403 from Asgardeo on start-registration | Progressive enrollment disabled | Section 2 |
| `ABA-60003 no.enrolled.passkey.found` | Passkey added as required second step (not parallel) | Section 3: delete Step 2, add Passkey inside Step 1 |
| HTTP 403 from BFF (not Asgardeo) | `FIDO2_ENABLED=false` in `.env` | Set `FIDO2_ENABLED=true` and restart BFF |
| HTTP 401 from BFF on start-registration | User session missing access token | User must log in with email/password first |
| HTTP 502 `FIDO2_UPSTREAM_ERROR` | Asgardeo API unreachable or plan limitation | Check Asgardeo service status; verify WebAuthn is in your plan |
| "FIDO2 biometric authentication is not yet available" | `FIDO2_ENABLED` still false | Restart BFF after editing `.env` |
| `CHALLENGE_EXPIRED` | >5 min between start and finish | Restart enrollment — tap "Set Up Biometric" again |
| `COUNTER_MISMATCH` (HTTP 401) | Sign counter did not increment | Authenticator cloning suspected; re-enroll |
