# Phase 2: Technical Specification
## WebAuthn / FIDO2.1 Biometric Authentication

---

## Architecture Overview

Phase 2 extends Phase 1 with FIDO2.1 biometric authentication. The system implements WebAuthn Level 2, with Asgardeo managing credential attestation and assertion verification.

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
   - Challenge matches session
   - Verify attestation signature
   - Validate public key format
   - Submit to Asgardeo for credential registration
   - Store credential ID in Asgardeo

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
   - Challenge matches session
   - Verify signature using public key (from Asgardeo)
   - Check counter (prevent cloning attacks)
   - Establish session on success

---

## Session Duration Configuration

```typescript
// Environment variable: SESSION_DURATION_DAYS
// Default: 15 days
// Min: 1 day
// Max: 90 days

const sessionDurationMs = Math.min(
  parseInt(process.env.SESSION_DURATION_DAYS || '15') * 24 * 60 * 60 * 1000,
  90 * 24 * 60 * 60 * 1000  // Cap at 90 days
);

// Apply to session cookie
res.cookie('connect.sid', sessionId, {
  maxAge: sessionDurationMs,
  ...
});

// Apply to session.tokens.expiresAt
session.tokens.expiresAt = Date.now() + sessionDurationMs;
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

## References

- [WebAuthn Level 2 Specification](https://www.w3.org/TR/webauthn-2/)
- [FIDO2 Server Implementation Guide](https://fidoalliance.org/)
- [React Native Passkey Library](https://github.com/teamhanko/passkeys-sdk)

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Phase 2 Planning
