# Session B — Mobile Implementation Prompt
## Phase 2 WebAuthn FIDO2: React Native App (Steps 5–9)

> **Paste this entire file as your first message in a new Claude Code session.**
> **Prerequisite: Session A (BFF) must be complete and `npm run build` + `npm test` passing in `fido-bff/`.**
> Working directory must be the repo root containing both `fido-bff/` and `fido2/`.

---

## Task: Implement Phase 2 WebAuthn FIDO2 — Mobile Layer

### Skill to invoke first
Use the `feature-dev:feature-dev` skill to manage this task.

---

### Scope of this session

Implement the **React Native (mobile) half** of Phase 2 FIDO2.1 biometric authentication.
BFF endpoints are already live (Session A complete). This session wires the mobile app to them.

Deliverables:
- `react-native-passkey` installed and linked (iOS + Android)
- `fido2Api.ts` — typed BFF client for all 4 FIDO2 endpoints
- `AuthContext.tsx` extended with `enrollBiometric()` + `loginBiometric()` functions
- `BiometricEnrollmentScreen.tsx` — post-login enrollment prompt
- `LoginScreen.tsx` — biometric login button wired up
- `AppNavigator.tsx` — navigation updated for enrollment screen
- TypeScript build passing: `npm run build` (or `npx tsc --noEmit`) in `fido2/`

Spec: `fido2/architecture/specs/WEBAUTHN-ENROLLMENT-SPEC.md`
API contracts (what the BFF exposes): `fido2/architecture/phase-2/API_SPECIFICATION.md` (v1.1)

---

### Codebase context — read these 6 files before designing anything

1. `fido2/src/api/authApi.ts` — `request<T>()` helper, `ApiError`, `BFF_BASE_URL`; reuse everything
2. `fido2/src/context/AuthContext.tsx` — reducer state machine; extend, do not rewrite
3. `fido2/src/screens/LoginScreen.tsx` — biometric button TODOs (~lines 61–94)
4. `fido2/src/screens/HomeScreen.tsx` — passkey management tile placeholders
5. `fido2/src/navigation/AppNavigator.tsx` — two-stack pattern; Phase 2 screen stubs in comments
6. `fido2/src/components/NativeAuthFlow.tsx` — multi-step UX flow pattern to emulate

---

### Implementation steps (in dependency order)

#### Step 5 — Install react-native-passkey

```bash
cd fido2
npm install react-native-passkey

# iOS native module linking
cd ios && pod install && cd ..
```

Verify: `node_modules/react-native-passkey` exists and `ios/Podfile.lock` updated.

> **Why this library?** See `fido2/architecture/phase-2/adr/ADR-004-webauthn-library.md`.
> It uses iOS Secure Enclave (iOS 16+) and Android StrongBox (API 28+) — private keys never leave the device.

#### Step 6 — FIDO2 API client

**Create `fido2/src/api/fido2Api.ts`**

Reuse `request<T>()` and `BFF_BASE_URL` from `authApi.ts` (import, don't copy).
Use `ApiError` for all errors — same as `authApi.ts`.

```typescript
import { request } from './authApi';
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from 'react-native-passkey';

// GET /auth/fido2/start-registration
export async function startRegistration(): Promise<PublicKeyCredentialCreationOptionsJSON> { ... }

// POST /auth/fido2/finish-registration
export async function finishRegistration(attestation: object): Promise<{ credentialId: string; signCount: number }> { ... }

// GET /auth/fido2/start-assertion
export async function startAssertion(): Promise<PublicKeyCredentialRequestOptionsJSON> { ... }

// POST /auth/fido2/finish-assertion
export async function finishAssertion(assertion: object): Promise<{
  sub: string; email: string; displayName: string; trustTier: 2; sessionDuration: number;
}> { ... }
```

All functions: `credentials: 'include'` (to send/receive session cookies), throw `ApiError` on non-2xx.

#### Step 7 — Extend AuthContext

**Modify `fido2/src/context/AuthContext.tsx`**

Do NOT rewrite — extend the existing reducer with new action types and new context functions.

**New action types:**
```typescript
| { type: 'FIDO2_ENROLL_START' }
| { type: 'FIDO2_ENROLL_SUCCESS' }
| { type: 'FIDO2_ENROLL_FAIL'; error: string }
| { type: 'FIDO2_ASSERT_START' }
| { type: 'FIDO2_ASSERT_SUCCESS'; user: User }
| { type: 'FIDO2_ASSERT_FAIL'; error: string }
```

**New state fields** (add to existing state shape):
```typescript
biometricEnrolled: boolean;  // persisted to AsyncStorage key 'hasEnrolledBiometric'
```

**New context function: `enrollBiometric()`**
Orchestration:
1. Dispatch `FIDO2_ENROLL_START`
2. Call `startRegistration()` → get `PublicKeyCredentialCreationOptionsJSON`
3. Call `Passkey.register(options)` from `react-native-passkey` → get attestation
4. Call `finishRegistration(attestation)`
5. On success: `await AsyncStorage.setItem('hasEnrolledBiometric', 'true')`, dispatch `FIDO2_ENROLL_SUCCESS`
6. On error: dispatch `FIDO2_ENROLL_FAIL` with error message

**New context function: `loginBiometric(email: string)`**
Orchestration:
1. Dispatch `FIDO2_ASSERT_START`
2. Call `startAssertion()` → get `PublicKeyCredentialRequestOptionsJSON`
3. Call `Passkey.authenticate(options)` from `react-native-passkey` → get assertion
4. Call `finishAssertion(assertion)` → get user profile
5. On success: dispatch `FIDO2_ASSERT_SUCCESS` with user, store session (same as existing login flow)
6. On error: dispatch `FIDO2_ASSERT_FAIL` with error message — do NOT throw, store in `state.error`

#### Step 8 — BiometricEnrollmentScreen

**Create `fido2/src/screens/BiometricEnrollmentScreen.tsx`**

Shown post-PKCE-login if `AsyncStorage.getItem('hasEnrolledBiometric')` is `null` (not yet enrolled).

UX:
- Heading: "Set up biometric login"
- Body: "Use Face ID or fingerprint to sign in faster — no password needed."
- Primary button: "Set Up Biometric" → calls `enrollBiometric()` from context → shows `ActivityIndicator` while loading → on success navigate to HomeScreen
- Secondary link: "Skip for now" → navigate to HomeScreen (no enrollment)
- Error state: show inline error message if `state.error` set

Follow `NativeAuthFlow.tsx` for the loading/error state pattern.

#### Step 9 — Wire LoginScreen + navigation

**Modify `fido2/src/screens/LoginScreen.tsx`**

Replace the biometric TODO block (~lines 61–94) with:
1. In `useEffect` (or on component mount): check `AsyncStorage.getItem('hasEnrolledBiometric')` → set local state `hasBiometric`
2. Conditionally render "Use Biometric" button below the existing password form only if `hasBiometric === true`
3. On "Use Biometric" press: call `loginBiometric(email)` from `useAuth()` context
4. Show `ActivityIndicator` while `state.status === 'loading'`
5. Error message: "Biometric verification failed. Please use your password instead." (shown if `state.error` set after biometric attempt)

**Modify `fido2/src/navigation/AppNavigator.tsx`**

Add `BiometricEnrollmentScreen` to `AppStack`:
- After successful PKCE login (when `state.status === 'authenticated'`), check `AsyncStorage.getItem('hasEnrolledBiometric')`
- If `null`: initial route = `BiometricEnrollmentScreen`
- If `'true'`: initial route = `HomeScreen` (existing behaviour)

Wire the Phase 2 passkey management stubs in `HomeScreen` placeholders to navigate to a `PasskeyListScreen` (stub — can be a placeholder screen for now; full implementation is out of scope for this session).

---

### Hard constraints

1. Use `ApiError` for all mobile API errors — never throw plain `Error` or create a new error class
2. Never log assertion `signature`, `authenticatorData`, or `clientDataJSON` — log only `credentialId` (truncated)
3. `credentials: 'include'` on all fetch calls — session cookie must be sent
4. `Passkey.register()` / `Passkey.authenticate()` calls must be inside try/catch; map platform errors to `ApiError`
5. `AsyncStorage` key for enrollment flag: `'hasEnrolledBiometric'` (exact string — BFF session B checks this)
6. Do NOT dispatch `FIDO2_ASSERT_SUCCESS` until `finishAssertion()` returns successfully (don't optimistically update state)
7. British English in all user-facing strings

---

### Acceptance verification (run before closing session)

```bash
# 1. TypeScript — no type errors
cd fido2 && npx tsc --noEmit

# 2. Confirm react-native-passkey linked
ls fido2/node_modules/react-native-passkey/package.json   # must exist
ls fido2/ios/Pods/Headers/Public/ | grep -i passkey       # iOS pod linked

# 3. Manual smoke test (requires BFF running with FIDO2_ENABLED=true MOCK_AUTH=true)
# - Launch iOS simulator
# - Complete PKCE login → BiometricEnrollmentScreen should appear
# - Tap "Set Up Biometric" → platform biometric prompt → success → HomeScreen
# - Log out → Login screen → "Use Biometric" button visible → tap → HomeScreen
```

---

### Reference documents (do not re-read unless needed)
- `fido2/architecture/specs/WEBAUTHN-ENROLLMENT-SPEC.md` — primary spec, acceptance criteria
- `fido2/architecture/phase-2/API_SPECIFICATION.md` — BFF endpoint contracts (response shapes)
- `fido2/architecture/phase-2/adr/ADR-004-webauthn-library.md` — react-native-passkey API usage
- `fido2/architecture/specs/IMPL-SESSION-A-BFF.md` — BFF contract (what Session A built)
