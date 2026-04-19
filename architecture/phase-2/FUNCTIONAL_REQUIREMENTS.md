# Phase 2: Functional Requirements
## Biometric / WebAuthn FIDO2.1 Authentication

### Overview
Phase 2 introduces passwordless biometric authentication (fingerprint, FaceID) using WebAuthn and FIDO2.1 credential attestation managed by Asgardeo. Users enrol biometric credentials on their device, then authenticate using hardware-backed keys. Sessions extend to 15–90 days (configurable) for improved UX on app-only access.

---

## Key Requirements

### FR-P2-001: Device Attestation & Enrollment
**Priority:** SHALL (must have)

Users SHALL be able to register biometric credentials on their device. First-time login flow SHALL offer biometric enrollment. System SHALL:
- Generate public/private key pair on device (hardware-backed if available)
- Collect attestation data from platform
- Submit attestation to Asgardeo for verification
- Store credential in Asgardeo credential database
- Return credential ID to mobile app for future assertions

**Acceptance Criteria:**
- Attestation successful on iOS (Secure Enclave) and Android (StrongBox / TEE)
- Asgardeo attestation verification passes
- Credential stored and retrievable by credential ID
- User prompted with clear biometric consent flow

---

### FR-P2-002: Biometric Authentication (Assertion)
**Priority:** SHALL (must have)

Users with enrolled credentials SHALL authenticate using biometric (fingerprint/FaceID) instead of password. System SHALL:
- Generate assertion challenge on server
- Request biometric from user (native platform prompt)
- Collect assertion response from device
- Submit assertion to Asgardeo for verification
- Establish session on successful verification

**Acceptance Criteria:**
- Biometric prompt appears (native OS fingerprint/FaceID)
- Assertion submitted and verified server-side
- Session established on success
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

Sessions SHALL be configurable from 15 to 90 days. System SHALL:
- Accept `SESSION_DURATION_DAYS` environment variable (default: 15, max: 90)
- Validate at BFF startup (reject invalid values)
- Apply configured duration to session cookie `maxAge`
- Log configured duration on startup
- Enforce absolute maximum of 90 days

**Acceptance Criteria:**
- Config validated on BFF startup
- Session duration applies correctly (verify via cookie inspection)
- Session expires after configured duration
- Sliding window renewal on activity (optional: Phase 2 baseline, standard in 2B)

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

## API Endpoints (Phase 2 New)

### POST /auth/fido2/register/challenge
Get attestation challenge for device enrollment

**Request:** `{ email: string }`  
**Response:** `{ challenge: string, timeout: number, attestation: "direct"|"indirect" }`

---

### POST /auth/fido2/register/complete
Complete device enrollment with attestation response

**Request:** `{ email, attestationResponse }`  
**Response:** `{ credentialId: string, credentialPublicKey: string }`

---

### POST /auth/fido2/assert/challenge
Get assertion challenge for biometric authentication

**Request:** `{ email: string }`  
**Response:** `{ challenge: string, timeout: number, allowCredentials: [...] }`

---

### POST /auth/fido2/assert/complete
Complete biometric authentication with assertion response

**Request:** `{ email, assertionResponse }`  
**Response:** `{ user: { sub, email, displayName, crmId }, sessionDuration: number }`

---

### GET /auth/fido2/credentials
List enrolled credentials for authenticated user

**Response:** `{ credentials: [{ id, name, deviceInfo, enrolledAt, lastUsed }] }`

---

### DELETE /auth/fido2/credentials/:id
Remove a credential

**Response:** `{ success: true }`

---

## Test Scenarios

**TC-P2-001:** Happy path: email → biometric enrollment → confirm → attestation verified → credential stored

**TC-P2-002:** Happy path: email → biometric authentication → assertion verified → session established

**TC-P2-003:** New device detected → MFA triggered → user completes OTP → session established

**TC-P2-004:** List credentials → rename credential → delete credential → verify deletio works

**TC-P2-005:** Session duration 15d → configure to 30d → verify session expires correctly

**TC-P2-006:** Biometric success rate > 95% (field test with 50+ users)

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Phase 2 Planning
