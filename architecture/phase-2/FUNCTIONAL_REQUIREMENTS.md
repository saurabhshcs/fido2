# Phase 2: Functional Requirements
## Biometric / WebAuthn FIDO2.1 Authentication

### Overview
Phase 2 introduces passwordless biometric authentication (fingerprint, FaceID) using WebAuthn and FIDO2.1 credential attestation managed by Asgardeo. Users enrol biometric credentials on their device, then authenticate using hardware-backed keys. Sessions extend to 15–90 days (configurable) for improved UX on app-only access.

---

## Key Requirements

### FR-P2-001: Device Attestation & Enrollment
**Priority:** SHALL (must have)  
**ADR References:** ADR-004 (react-native-passkey library), ADR-005 (Asgardeo FIDO2.1 Direct API)

Users SHALL be able to register biometric credentials on their device. First-time login flow SHALL offer biometric enrollment. The `auth.fido2.enabled` feature flag SHALL be true before this flow is presented. System SHALL:
- Call `react-native-passkey` `register()` with options from `GET /auth/fido2/start-registration`
- Generate public/private key pair on device hardware (iOS Secure Enclave, Android StrongBox)
- Collect attestation data from platform (`attestationObject`, `clientDataJSON`)
- Submit attestation response to BFF via `POST /auth/fido2/finish-registration`
- BFF forwards to Asgardeo `POST /api/users/v2/me/webauthn/finish-registration` for attestation verification
- Store credential in Asgardeo credential database; return `credentialId` to BFF
- Session elevated to `trustTier: 2` upon successful enrollment

**Acceptance Criteria:**
- Attestation successful on iOS 16+ (Secure Enclave) and Android API 28+ (StrongBox / TEE)
- Asgardeo attestation verification passes; formats: `packed` (Android), `none` (iOS anonymous)
- Credential stored and retrievable by `credentialId`
- User presented with native platform biometric consent prompt (no custom UI needed)
- `auth.fido2.enabled = false` hides enrollment prompt entirely

---

### FR-P2-002: Biometric Authentication (Assertion)
**Priority:** SHALL (must have)  
**ADR References:** ADR-004 (react-native-passkey), ADR-005 (Asgardeo FIDO2.1 Direct API), ADR-006 (Session Duration)

Users with enrolled credentials SHALL authenticate using biometric (fingerprint/FaceID) instead of password. System SHALL:
- Call `GET /auth/fido2/start-assertion` to obtain challenge + `allowCredentials` list
- Call `react-native-passkey` `authenticate()` to trigger native biometric prompt
- Submit assertion response to `POST /auth/fido2/finish-assertion`
- BFF verifies signature via Asgardeo `POST /api/users/v2/me/webauthn/finish-assertion`
- BFF validates signCount > stored signCount (cloning detection)
- Establish session with `trustTier: 2`, duration = min(90 days, `SESSION_DURATION_DAYS`)

**Acceptance Criteria:**
- Native OS biometric prompt displayed (no custom UI)
- Assertion verified server-side via Asgardeo
- Session established with `trustTier: 2` (90-day maximum)
- User navigates to HomeScreen
- Latency: < 2 seconds (95th percentile)
- Success rate: > 95% in field testing

---

### FR-P2-003: Multi-Device Credential Management
**Priority:** SHALL (must have)

Users SHALL be able to view, rename, and delete credentials across devices. System SHALL:
- Provide `GET /auth/fido2/credentials` to list enrolled credentials
- Provide `POST /auth/fido2/credentials/:id/rename` to rename
- Provide `DELETE /auth/fido2/credentials/:id` to remove
- Display device info per credential (device name, enrollment date, last used)

**Acceptance Criteria:**
- List endpoint returns all credentials with metadata
- Rename/delete operations work correctly
- Deleted credential cannot be used for future authentication
- UI displays credentials clearly

---

### FR-P2-004: Session Duration Configuration
**Priority:** SHALL (must have)  
**ADR References:** ADR-006 (Configurable Session Duration)

Sessions SHALL be configurable from 1 to 90 days. System SHALL:
- Accept `SESSION_DURATION_DAYS` environment variable (default: 15, minimum: 1, maximum: 90)
- Validate and clamp at BFF startup: `Math.max(1, Math.min(parsed, 90))`
- Warn on startup if `SESSION_DURATION_DAYS` > 30 (GDPR risk — DPA approval required)
- Apply duration to session cookie `maxAge` (PKCE sessions: configured value; FIDO2: min(config, 90))
- Log configured duration on startup: `[AUTH] Session duration: {N} days`
- Enforce absolute maximum of 90 days (FIDO2 hardware warranty period)

**Acceptance Criteria:**
- Config clamped at startup (below 1 or above 90 → clamp with warning log)
- `SESSION_DURATION_DAYS=1` → session cookie expires in 86,400 seconds
- `SESSION_DURATION_DAYS=200` → clamped to 90 days (warning logged)
- FIDO2 session (trustTier: 2) receives min(config, 90) regardless of config value
- Session expires after configured duration (verified via cookie inspection)

---

### FR-P2-005: Adaptive MFA on New Device
**Priority:** SHALL (must have)

When a new device is detected, system SHALL trigger Asgardeo adaptive MFA. System SHALL:
- Compute device fingerprint (OS, model, app version, device ID hash)
- Compare against stored device fingerprints in session/Asgardeo
- If mismatch: mark as new device
- Asgardeo SHALL trigger MFA (OTP, push notification, FIDO2 assertion)
- User completes MFA to establish full session

**Acceptance Criteria:**
- Device fingerprinting computed correctly
- New device detection triggers MFA
- User receives MFA prompt (OTP email, push notification)
- Session established after MFA completion
- Legitimate device re-used: no MFA (fingerprint matches)

---

### FR-P2-006: FIDO2.1 Compliance Verification
**Priority:** SHALL (must have)

System SHALL be FIDO2.1-compliant and verified by third-party auditor. Compliance checklist:
- ✅ WebAuthn Level 2 implementation
- ✅ Attestation format support (packed, Android SafetyNet, Apple Anonymous, etc.)
- ✅ Assertion verification (signature validation, counter checks)
- ✅ Nonce/challenge generation (cryptographically random, one-time use)
- ✅ Public key verification against FIDO metadata service
- ✅ Cryptographic algorithm support (ES256, RS256)

**Acceptance Criteria:**
- Third-party FIDO2.1 audit completed and passed
- Attestation validation implemented correctly
- Counter checks prevent replay attacks
- Certificate validation per FIDO2.1 spec

---

### FR-P2-007: FIDO2 Feature Flag Gating
**Priority:** SHALL (must have)  
**ADR References:** ADR-004 (Feature Flag Guard), FEATURE_FLAG_STRATEGY.md (auth.fido2.enabled)

The system SHALL gate all FIDO2 biometric functionality behind the `auth.fido2.enabled` feature flag. System SHALL:
- Evaluate `auth.fido2.enabled` at BFF middleware level before any FIDO2 route handler
- Return HTTP 403 `FIDO2_DISABLED` when flag is false and a FIDO2 endpoint is called
- Mobile app SHALL check `auth.fido2.enabled` before displaying biometric enrollment prompt
- Flag defaults to `false`; activated per country/segment via FEATURE_FLAG_STRATEGY.md

**Acceptance Criteria:**
- `auth.fido2.enabled = false` → `GET /auth/fido2/start-registration` returns 403 FIDO2_DISABLED
- `auth.fido2.enabled = false` → biometric enrollment prompt is not shown in mobile app
- `auth.fido2.enabled = true` → all FIDO2 routes accessible to authenticated users
- Flag change requires no deployment (runtime evaluation)

---

### FR-P2-008: Credential Cloning Detection (signCount Validation)
**Priority:** SHALL (must have)  
**ADR References:** ADR-004 (Counter Validation), ADR-005 (Assertion Verification)

The BFF SHALL detect credential cloning attacks by validating the FIDO2 assertion `signCount`. System SHALL:
- Store `signCount` per user per credential in session after each successful assertion
- On each assertion: reject if `assertionResponse.signCount ≤ storedSignCount`
- Rejection action: return HTTP 401 `COUNTER_MISMATCH`, invalidate current session, log security alert
- Enforce even when Asgardeo returns `signCount = 0` (attestation-level bypass attempt)

**Acceptance Criteria:**
- First assertion (signCount=1) with stored=0 → accepted
- Second assertion (signCount=2) with stored=1 → accepted
- Replayed assertion (signCount=1) with stored=2 → rejected, HTTP 401 COUNTER_MISMATCH
- Security alert logged: `[SECURITY] FIDO2 counter mismatch: possible credential cloning`
- User forced to re-authenticate with PKCE password after counter mismatch

---

## API Endpoints (Phase 2 New)

**Note on naming convention:** BFF endpoints use `start-*/finish-*` to mirror WebAuthn ceremony language and align with ADR-002 BFF route definitions.

### GET /auth/fido2/start-registration
Get attestation options (challenge) for device enrollment. Requires authenticated PKCE session.

**Response:** `PublicKeyCredentialCreationOptions` — `{ challenge, rp, user, pubKeyCredParams, timeout, attestation }`

---

### POST /auth/fido2/finish-registration
Complete device enrollment with attestation response from `react-native-passkey register()`.

**Request:** `{ attestationObject: string, clientDataJSON: string, id: string, rawId: string }`  
**Response:** `{ credentialId: string, signCount: number, message: string }`

---

### GET /auth/fido2/start-assertion
Get assertion options (challenge) for biometric authentication. Does NOT require prior session.

**Request (query):** `email=user@example.com`  
**Response:** `PublicKeyCredentialRequestOptions` — `{ challenge, rpId, allowCredentials, timeout, userVerification }`

---

### POST /auth/fido2/finish-assertion
Complete biometric authentication with assertion response from `react-native-passkey authenticate()`.

**Request:** `{ id, rawId, response: { clientDataJSON, authenticatorData, signature, userHandle } }`  
**Response:** `{ user: { sub, email, displayName, crmId }, trustTier: 2, sessionDuration: number }`

---

### GET /auth/fido2/credentials
List enrolled credentials for authenticated user (requires session).

**Response:** `{ credentials: [{ id, name, deviceInfo, enrolledAt, lastUsed, signCount }] }`

---

### DELETE /auth/fido2/credentials/:id
Remove a credential from Asgardeo (requires session).

**Response:** HTTP 204 No Content

---

## Test Scenarios

**TC-P2-001:** Happy path: PKCE login → `auth.fido2.enabled=true` → enrollment prompt → `GET /start-registration` → `register()` → `POST /finish-registration` → credential stored → trustTier=2

**TC-P2-002:** Happy path: `GET /start-assertion` → `authenticate()` → `POST /finish-assertion` → signCount validated → session established (trustTier=2, 90-day)

**TC-P2-003:** New device detected → MFA triggered → user completes OTP → session established

**TC-P2-004:** List credentials → rename credential → delete credential → deleted credential rejected on next assertion (401 CREDENTIAL_NOT_FOUND)

**TC-P2-005:** `SESSION_DURATION_DAYS=1` → FIDO2 session cookie expires in 86,400 seconds; `SESSION_DURATION_DAYS=200` → clamped to 90 days

**TC-P2-006:** Biometric success rate > 95% (field test with 50+ users)

**TC-P2-007:** `auth.fido2.enabled=false` → `GET /auth/fido2/start-registration` returns 403 FIDO2_DISABLED; enrollment prompt hidden in app

**TC-P2-008:** signCount replay: stored=5, assertion signCount=3 → rejected with 401 COUNTER_MISMATCH; session invalidated

---

**Document Version:** 1.1  
**Last Updated:** 2026-04-20  
**Status:** Phase 2 Planning; updated with FR-P2-007 (feature flag gating), FR-P2-008 (cloning detection), standardised endpoint naming (ADR-002), ADR-004/005/006 cross-references
