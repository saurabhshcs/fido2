# Phase 2: Technical Specification
## WebAuthn / FIDO2.1 Biometric Authentication

---

## Architecture Overview

Phase 2 extends Phase 1 with FIDO2.1 biometric authentication. The system implements WebAuthn Level 2, with Asgardeo managing credential attestation and assertion verification. All BFF ↔ Asgardeo communications are over TLS 1.3+. The `auth.fido2.enabled` feature flag gates all FIDO2 routes (see ADR-004, FEATURE_FLAG_STRATEGY.md).

```
Mobile App                    BFF                           Asgardeo
  │                            │                                │
  │ Enrollment Flow:           │                                │
  ├─ GET /challenge ──────────>│                                │
  │<── { challenge } ──────────┤                                │
  │                            │                                │
  │ [Platform biometric auth]  │                                │
  │ [Generate key pair]        │                                │
  │ [Collect attestation]      │                                │
  │                            │                                │
  ├─ POST /complete ──────────>│                                │
  │   {attestation}            ├─ POST /fido2/register ───────>│
  │                            │                          [Verify attestation]
  │                            │<─── { credentialId } ──────────┤
  │<── { success } ─────────────┤                                │
  │                            │                                │
  │ Authentication Flow:       │                                │
  ├─ GET /challenge ──────────>│                                │
  │<── { challenge } ──────────┤                                │
  │                            │                                │
  │ [Platform biometric prompt]│                                │
  │ [Generate assertion]       │                                │
  │                            │                                │
  ├─ POST /complete ──────────>│                                │
  │   {assertion}              ├─ POST /fido2/authenticate ───>│
  │                            │                    [Verify assertion]
  │                            │<─── { success } ────────────────┤
  │<── { sessionToken } ────────┤                                │
  │                            │                                │
```

---

## WebAuthn Implementation

### Attestation Flow (Enrollment)

1. **Challenge Generation (BFF)**
   - Generate random challenge (32 bytes, base64url-encoded)
   - Store in session for validation
   - Expire after 5 minutes

2. **Mobile Attestation Collection**
   - Call React Native Passkey API
   - User authenticates with biometric (platform-native prompt)
   - Device generates RSA-2048 or ES-256 public key
   - Collects attestation (packed format, Android SafetyNet, iOS Anonymous)

3. **Attestation Verification (BFF)**
   - Challenge matches session (reject if expired > 5 minutes)
   - Validate attestation format: `packed` (Android SafetyNet/Play Integrity) or `none` (iOS anonymous)
   - Forward to Asgardeo `POST /api/users/v2/me/webauthn/finish-registration` via Bearer access_token
   - Asgardeo verifies attestation signature and stores credential
   - Store returned `credentialId` and initial `signCount: 0` in session

### Assertion Flow (Authentication)

1. **Challenge Generation (BFF)**
   - Generate random challenge
   - List available credentials (from Asgardeo)
   - Return to mobile app

2. **Mobile Assertion Collection**
   - Call React Native Passkey API (assertion mode)
   - User authenticates with biometric
   - Device generates assertion (signature over challenge + client data)
   - Returns assertion response

3. **Assertion Verification (BFF)**
   - Challenge matches session (reject if expired > 5 minutes)
   - Forward to Asgardeo `POST /api/users/v2/me/webauthn/finish-assertion` via Bearer access_token
   - Asgardeo verifies signature using stored public key
   - BFF validates: `assertionResponse.signCount > req.session.fido2SignCount` (FR-P2-008)
   - On success: update `fido2SignCount`, elevate `trustTier` to 2, create session with min(90d, config)

---

## Session Duration Configuration

Session duration is trust-tier-aware (ADR-006). PKCE sessions use the configured value; FIDO2 sessions are bounded at 90 days.

```typescript
// SESSION_DURATION_DAYS: default 15, min 1, max 90 (hard cap for FIDO2 hardware warranty)
function validateSessionDuration(envValue?: string): number {
  const parsed = parseInt(envValue || '15');
  if (isNaN(parsed)) {
    console.warn('[AUTH] Invalid SESSION_DURATION_DAYS; using default 15 days');
    return 15 * 86400000;
  }
  if (parsed < 1 || parsed > 90) {
    console.warn(`[AUTH] SESSION_DURATION_DAYS=${parsed} out of range [1, 90]; clamping`);
  }
  if (parsed > 30) {
    console.warn('[AUTH] SESSION_DURATION_DAYS > 30 days: ensure DPA approval or GDPR risk assessment');
  }
  return Math.max(1, Math.min(parsed, 90)) * 86400000;
}

// Trust-tier-aware maxAge
function getSessionDurationMs(trustTier: 1 | 2): number {
  const configuredMs = validateSessionDuration(process.env.SESSION_DURATION_DAYS);
  return trustTier === 2
    ? Math.min(configuredMs, 90 * 86400000)  // FIDO2: cap at 90 days
    : configuredMs;                           // PKCE: use configured value
}

// Apply to session cookie (cookie name: 'asg-session' in Phase 2)
const durationMs = getSessionDurationMs(req.session.trustTier ?? 1);
res.cookie('asg-session', sessionId, {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  maxAge: durationMs,
});

// Apply to session schema
req.session.expiresAt = Date.now() + durationMs;
req.session.trustTier = authMethod === 'fido2' ? 2 : 1;
req.session.authMethod = authMethod;
```

---

## Device Fingerprinting (Phase 2A Preview)

Device fingerprint computed as:
```
fingerprint = SHA256(
  OS + 
  Model + 
  AppVersion + 
  UniqueDeviceId (ANDROID_ID / IDFA) +
  AppSignature (hash of signing certificate)
)
```

Stored in session and compared on authentication. New device triggers Asgardeo adaptive MFA.

---

## Credential Schema (Asgardeo)

```json
{
  "id": "credential-uuid",
  "credentialId": "base64-encoded-cred-id",
  "publicKey": "base64-encoded-COSE-key",
  "signCount": 42,
  "attestationObject": "base64-encoded-attestation",
  "transports": ["internal"],
  "enrolledAt": "2026-05-15T10:30:00Z",
  "lastUsed": "2026-05-20T14:22:00Z",
  "deviceInfo": {
    "name": "John's iPhone",
    "os": "iOS 17.5",
    "model": "iPhone 15 Pro"
  }
}
```

---

## Error Codes (Phase 2)

| Code | HTTP | Trigger |
|------|------|---------|
| ATTESTATION_FAILED | 400 | Attestation verification failed |
| ASSERTION_FAILED | 401 | Assertion signature invalid |
| CHALLENGE_INVALID | 400 | Challenge mismatch or expired |
| COUNTER_MISMATCH | 401 | Assertion counter indicates cloning |
| NO_CREDENTIALS | 400 | User has no enrolled credentials |
| MFA_REQUIRED | 403 | New device detected, MFA required (Asgardeo) |
| CREDENTIAL_NOT_FOUND | 404 | Credential ID not found |

---

## NFR (Phase 2)

| NFR | Target |
|-----|--------|
| Biometric latency (95th percentile) | < 2 seconds |
| Biometric success rate | > 95% (field test) |
| Attestation failure < | 1% |
| Assertion failure < | 1% |
| Credential enrollment < | 30 seconds |
| Session duration | 15–90 days (configurable) |
| Device fingerprint accuracy | > 99% (correct device detection) |

---

## Feature Flag Guard (BFF Middleware)

All FIDO2 routes SHALL be gated by `auth.fido2.enabled` at the Express router level:

```typescript
// src/middleware/fido2Gate.ts
import { Request, Response, NextFunction } from 'express';

export async function fido2Gate(req: Request, res: Response, next: NextFunction) {
  const fido2Enabled = await featureFlagService.isEnabled('auth.fido2.enabled', {
    country: req.headers['x-country-code'],
  });
  if (!fido2Enabled) {
    return res.status(403).json({
      success: false,
      error: { code: 'FIDO2_DISABLED', message: 'FIDO2 biometric authentication is not enabled', statusCode: 403 },
    });
  }
  next();
}

// Applied to all /auth/fido2/* routes:
router.use('/fido2', fido2Gate);
```

## signCount Validation (Cloning Detection)

```typescript
// In POST /auth/fido2/finish-assertion handler
const storedSignCount = req.session.fido2SignCount ?? 0;
const newSignCount = assertionVerifyResult.signCount;

if (newSignCount <= storedSignCount) {
  logger.error(`[SECURITY] FIDO2 counter mismatch for user ${obfuscateEmail(email)}: ` +
    `stored=${storedSignCount}, received=${newSignCount}. Possible credential cloning.`);
  req.session.destroy(() => {});
  return res.status(401).json({
    success: false,
    error: { code: 'COUNTER_MISMATCH', message: 'Assertion rejected: credential cloning suspected', statusCode: 401 },
  });
}

req.session.fido2SignCount = newSignCount;
```

## Asgardeo FIDO2 Endpoint Reference (ADR-005)

| BFF Action | Asgardeo Endpoint | Auth |
|---|---|---|
| Get enrollment challenge | `POST /api/users/v2/me/webauthn/start-registration` | Bearer access_token |
| Store credential | `POST /api/users/v2/me/webauthn/finish-registration` | Bearer access_token |
| Get assertion challenge | `POST /api/users/v2/me/webauthn/start-assertion` | Public (email param) |
| Verify assertion | `POST /api/users/v2/me/webauthn/finish-assertion` | Bearer access_token |

All Asgardeo calls over TLS 1.3+, `Content-Type: application/json`, `Authorization: Bearer {access_token}`.

## References

- [W3C WebAuthn Level 2 Specification](https://www.w3.org/TR/webauthn-2/)
- [FIDO Alliance FIDO2.1 Specifications](https://fidoalliance.org/fido2-1/)
- [react-native-passkey (npm)](https://www.npmjs.com/package/react-native-passkey)
- [ADR-004: WebAuthn Library Selection](adr/ADR-004-webauthn-library.md)
- [ADR-005: Asgardeo FIDO2.1 Direct API](adr/ADR-005-asgardeo-fido2-direct-api.md)
- [ADR-006: Session Duration Configurability](adr/ADR-006-session-duration.md)
- [WEBAUTHN-ENROLLMENT-SPEC.md](../specs/WEBAUTHN-ENROLLMENT-SPEC.md)

---

**Document Version:** 1.1  
**Last Updated:** 2026-04-20  
**Status:** Phase 2 Planning; updated with correct Asgardeo API paths (ADR-005), signCount validation, trust-tier-aware session duration (ADR-006), feature flag guard (ADR-004), TLS 1.3+
