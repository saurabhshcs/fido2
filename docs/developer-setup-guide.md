# Developer Setup Guide — FIDO2 Biometric App (React Native + BFF)

This guide covers everything a developer needs to run the app locally with FIDO2
biometric enrollment and login working end-to-end.

---

## Repository Layout

```
fido-biometric/
├── fido2/          ← React Native app (Metro + Android/iOS)
└── fido-bff/       ← Express BFF (session, OIDC PKCE, FIDO2 proxy)
```

---

## 1  BFF — Environment Variables

Create or edit `fido-bff/.env`. All required variables are listed below with
explanations.

```dotenv
# ── Server ────────────────────────────────────────────────────────────────────
NODE_ENV=development
PORT=3001

# ── Session ───────────────────────────────────────────────────────────────────
# Generate a fresh secret: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
SESSION_SECRET="<64-char hex string>"

# ── Asgardeo ──────────────────────────────────────────────────────────────────
# Asgardeo Console → Applications → [App] → Protocol → Client ID
ASGARDEO_BASE_URL="https://api.eu.asgardeo.io/t/<your-tenant>"
ASGARDEO_CLIENT_ID="<your-client-id>"
# Leave commented-out for a public PKCE client; add only if Asgardeo requires it:
# ASGARDEO_CLIENT_SECRET=<secret>

# Must match exactly what is registered in Asgardeo under Redirect URIs.
# The BFF never actually redirects here — it is only used in the token exchange.
ASGARDEO_REDIRECT_URI=http://localhost:3001/auth/callback

# ── CORS ──────────────────────────────────────────────────────────────────────
# Metro dev server port on the physical/emulator device (always 8081)
CORS_ORIGIN=http://localhost:8081

# ── Mock mode ─────────────────────────────────────────────────────────────────
# Set to "true" to bypass Asgardeo entirely and return hardcoded profile.
# Use this to develop UI before Asgardeo is configured.
MOCK_AUTH=false
MOCK_EMAIL=demo@example.com
MOCK_DISPLAY_NAME=Demo User
MOCK_CRM_ID=CRM-00000000-0000-0000-0000-000000000000

# ── FIDO2 / WebAuthn ──────────────────────────────────────────────────────────
# MUST be "true" to activate the /auth/fido2/* biometric routes.
# When false, fido2Gate middleware blocks all FIDO2 calls with HTTP 403.
FIDO2_ENABLED=true

# Trust-tier-2 session duration in days (clamped to [1, 90]).
SESSION_DURATION_DAYS=15
```

### Start the BFF

```bash
cd fido-bff
npm install
npm run dev          # ts-node dev server, auto-reloads on file change
```

Confirm it's running:

```bash
curl http://localhost:3001/health   # → {"status":"ok"}
```

---

## 2  React Native App — Configuration

### 2.1  BFF Base URL

File: [fido2/src/api/authApi.ts](../src/api/authApi.ts)

```typescript
// Line 24
export const BFF_BASE_URL = __DEV__ ? 'http://localhost:3001' : 'https://YOUR_PROD_BFF_URL';
```

| Target device | What `localhost` resolves to | Action needed |
|---------------|------------------------------|---------------|
| Android Emulator | 10.0.2.2 (host machine) | Change `localhost` → `10.0.2.2` in `BFF_BASE_URL`, OR run `adb reverse tcp:3001 tcp:3001` |
| Physical Android | The phone itself (wrong!) | Run `adb reverse tcp:3001 tcp:3001` to tunnel, then `localhost` works |
| iOS Simulator | Host machine directly | `localhost` works out of the box |
| Physical iOS | Does not route to Mac | Use ngrok or a reverse proxy; update `BFF_BASE_URL` accordingly |

For Metro bundler on a physical Android device, also reverse port 8081:

```bash
adb reverse tcp:8081 tcp:8081   # Metro
adb reverse tcp:3001 tcp:3001   # BFF
```

### 2.2  Metro Symlink Resolution (iCloud Drive)

If `node_modules` is a symlink to `node_modules.nosync` (iCloud Drive workaround),
Metro 0.80 cannot traverse the symlink reliably. The fix is already applied in
[fido2/metro.config.js](../metro.config.js):

```js
const realNodeModules = path.resolve(__dirname, 'node_modules.nosync');

const config = {
  watchFolders: [realNodeModules],
  resolver: {
    nodeModulesPaths: [realNodeModules],
    unstable_enableSymlinks: true,
    sourceExts: [...defaultConfig.resolver.sourceExts, 'svg'],
  },
};
```

No further action is needed unless you reset `node_modules`.

---

## 3  Start the App

```bash
cd fido2

# Start Metro (keep this terminal open)
npx react-native start --reset-cache

# In a second terminal — build and deploy to Android
npx react-native run-android

# Or iOS
npx react-native run-ios
```

If Metro reports `EADDRINUSE :::8081`:

```bash
lsof -ti :8081 | xargs kill -9
npx react-native start --reset-cache
```

---

## 4  FIDO2 Biometric Flow — End-to-End

### 4.1  Enrollment (Registration)

```
App                   BFF                         Asgardeo
 │                     │                               │
 │ POST /auth/initiate │                               │
 │────────────────────►│  POST /oauth2/authn           │
 │                     │──────────────────────────────►│
 │                     │◄── flowId + authenticators ───│
 │◄─ flowId + auths ───│                               │
 │                     │                               │
 │ POST /auth/submit   │                               │
 │────────────────────►│  POST /oauth2/token (PKCE)    │
 │                     │──────────────────────────────►│
 │                     │◄── access_token + id_token ───│
 │◄── user profile ────│  (stored in session)          │
 │                     │                               │
 │ GET /auth/fido2/start-registration                  │
 │────────────────────►│  POST /api/users/v2/me/       │
 │                     │       webauthn/start-reg      │
 │                     │──────────────────────────────►│
 │                     │◄── PublicKeyCredentialOpts ───│
 │◄── creation options─│  (challenge stored in session)│
 │                     │                               │
 │ Passkey.create()    │                               │
 │ (native biometric)  │                               │
 │                     │                               │
 │ POST /auth/fido2/finish-registration                │
 │────────────────────►│  POST /api/users/v2/me/       │
 │                     │       webauthn/finish-reg     │
 │                     │──────────────────────────────►│
 │                     │◄── credentialId + signCount ──│
 │◄── success ─────────│  (trust-tier-2 session set)   │
```

### 4.2  Login (Assertion)

```
App                   BFF                         Asgardeo
 │                     │                               │
 │ GET /auth/fido2/start-assertion (no session needed) │
 │────────────────────►│  POST /api/users/v2/me/       │
 │                     │       webauthn/start-assertion│
 │                     │──────────────────────────────►│
 │                     │◄── PublicKeyCredentialReqOpts │
 │◄── request options ─│                               │
 │                     │                               │
 │ Passkey.get()       │                               │
 │ (native biometric)  │                               │
 │                     │                               │
 │ POST /auth/fido2/finish-assertion                   │
 │────────────────────►│  POST /api/users/v2/me/       │
 │                     │       webauthn/finish-assert  │
 │                     │──────────────────────────────►│
 │                     │◄── sub + email + signCount ───│
 │◄── trust-tier-2 ────│  (new session, 15-day cookie) │
```

---

## 5  Mock Mode (No Asgardeo Tenant)

Set `MOCK_AUTH=true` in `fido-bff/.env` to bypass all Asgardeo API calls.
The BFF returns realistic stub data for every endpoint including FIDO2 registration
and assertion. Useful for frontend development before Asgardeo is configured.

```dotenv
MOCK_AUTH=true
FIDO2_ENABLED=true   # still required — fido2Gate checks this independently
```

Restart the BFF after changing `.env`.

---

## 6  BFF API Reference

Base URL: `http://localhost:3001`

| Method | Path | Auth required | Description |
|--------|------|---------------|-------------|
| POST | `/auth/initiate` | None | Start PKCE flow, returns flowId + authenticators |
| POST | `/auth/submit` | None | Complete PKCE flow, sets session cookie |
| GET  | `/auth/session` | Session cookie | Restore session on app boot |
| POST | `/auth/logout` | Session cookie | Destroy session |
| GET  | `/auth/fido2/start-registration` | Session cookie (trust tier 1) | Get WebAuthn creation options |
| POST | `/auth/fido2/finish-registration` | Session cookie (trust tier 1) | Submit attestation, store credential |
| GET  | `/auth/fido2/start-assertion` | None | Get WebAuthn request options |
| POST | `/auth/fido2/finish-assertion` | None | Submit assertion, create trust-tier-2 session |

### Error Envelope Shapes

Most routes return `{ code, message }` on error:

```json
{ "code": "INVALID_CREDENTIALS", "message": "The email or password is incorrect." }
```

Middleware rejections (e.g. `fido2Gate`, `requireSession`) return a nested shape:

```json
{ "success": false, "error": { "code": "FIDO2_DISABLED", "message": "...", "statusCode": 403 } }
```

The RN client's `request()` function in [authApi.ts](../src/api/authApi.ts) handles
both shapes transparently.

---

## 7  Troubleshooting Reference

| Error | Where | Cause | Fix |
|-------|-------|-------|-----|
| Metro 500 — `Unable to resolve module` | Physical device | Metro can't traverse `node_modules` symlink | Verify `metro.config.js` has `watchFolders` + `nodeModulesPaths` pointing to `node_modules.nosync` |
| `EADDRINUSE :::8081` | Mac terminal | Stale Metro process | `lsof -ti :8081 \| xargs kill -9` |
| "development server response error 500" | Device | `adb reverse` not set | `adb reverse tcp:8081 tcp:8081` |
| "An unexpected error occurred" on biometric tap | App | BFF FIDO2 routes blocked | Set `FIDO2_ENABLED=true` in `.env`, restart BFF |
| `FIDO2_UPSTREAM_ERROR` (HTTP 502) | BFF log | Asgardeo returns 403/5xx | Enable progressive enrollment in Asgardeo (see admin guide) |
| `CHALLENGE_EXPIRED` | App | >5 min between start and finish | Restart enrollment — tap "Set Up Biometric" again |
| `COUNTER_MISMATCH` (HTTP 401) | BFF | Sign counter did not increment | Authenticator cloning suspected; re-enroll |
