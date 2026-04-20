# Phase 2: API Specification
## WebAuthn / FIDO2.1 Endpoints

**Naming Convention:** All FIDO2 BFF endpoints use `start-*` (challenge generation) and `finish-*` (verification) to mirror WebAuthn ceremony language. Challenge endpoints use `GET` (idempotent challenge fetch); verification endpoints use `POST` (state-changing assertion/registration). This aligns with ADR-002 (BFF Pattern) and ADR-005 (Asgardeo FIDO2.1 Direct API).

---

## New Endpoints (Phase 2)

### GET /auth/fido2/start-registration
Get attestation options (challenge) for FIDO2 credential enrollment.

**Auth Required:** Yes — `requireSession` middleware (valid PKCE session, trustTier: 1)

**Request**
```
GET /auth/fido2/start-registration HTTP/1.1
Cookie: asg-session=<session-id>
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "challenge": "base64url-encoded-32-byte-challenge",
    "timeout": 60000,
    "rp": {
      "name": "Telecoms FIDO2 App",
      "id": "example.com"
    },
    "user": {
      "id": "base64url-user-handle",
      "name": "user@example.com",
      "displayName": "John Doe"
    },
    "pubKeyCredParams": [
      { "alg": -7, "type": "public-key" },
      { "alg": -257, "type": "public-key" }
    ],
    "attestation": "direct",
    "authenticatorSelection": {
      "userVerification": "preferred",
      "residentKey": "preferred"
    }
  }
}
```

**Server-Side Effects**
- Calls Asgardeo `POST /api/users/v2/me/webauthn/start-registration` via Bearer access_token
- Stores challenge in session with 5-minute expiry
- Returns `PublicKeyCredentialCreationOptions` for `react-native-passkey register()`

**Error Codes**
| Code | HTTP | Trigger |
|------|------|---------|
| FIDO2_DISABLED | 403 | `auth.fido2.enabled` feature flag is false |
| SESSION_EXPIRED | 401 | No valid PKCE session |
| ASGARDEO_CHALLENGE_FAILED | 502 | Asgardeo challenge generation failed |

---

### POST /auth/fido2/finish-registration
Complete FIDO2 credential enrollment with attestation response from `react-native-passkey register()`.

**Auth Required:** Yes — `requireSession` middleware

**Request**
```
POST /auth/fido2/finish-registration HTTP/1.1
Content-Type: application/json
Cookie: asg-session=<session-id>

{
  "id": "credential-id-base64url",
  "rawId": "raw-id-base64url",
  "response": {
    "clientDataJSON": "client-data-base64url",
    "attestationObject": "attestation-base64url"
  },
  "type": "public-key"
}
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "credentialId": "stored-credential-id",
    "signCount": 0,
    "message": "Credential enrolled. You can now authenticate using biometric."
  }
}
```

**Server-Side Effects**
- Validates challenge matches session (rejects if expired or mismatched)
- Forwards attestation to Asgardeo `POST /api/users/v2/me/webauthn/finish-registration`
- Asgardeo verifies attestation format (`packed` for Android, `none` for iOS) and stores credential
- Stores `credentialId` and `signCount: 0` in session
- Elevates session `trustTier` to 2

**Error Codes**
| Code | HTTP | Trigger |
|------|------|---------|
| CHALLENGE_INVALID | 400 | Challenge missing, expired (> 5 min), or mismatched |
| ATTESTATION_FAILED | 400 | Asgardeo attestation verification failed |
| CREDENTIAL_CONFLICT | 409 | Credential already registered for this user |
| ASGARDEO_REGISTRATION_FAILED | 502 | Asgardeo registration endpoint failed |

---

### GET /auth/fido2/start-assertion
Get assertion options (challenge) for FIDO2 biometric authentication.

**Auth Required:** No — user is not yet authenticated; email provided as query parameter.

**Request**
```
GET /auth/fido2/start-assertion?email=user@example.com HTTP/1.1
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "challenge": "base64url-encoded-32-byte-challenge",
    "timeout": 30000,
    "rpId": "example.com",
    "allowCredentials": [
      {
        "id": "credential-id-1-base64url",
        "type": "public-key",
        "transports": ["internal"]
      },
      {
        "id": "credential-id-2-base64url",
        "type": "public-key",
        "transports": ["internal"]
      }
    ],
    "userVerification": "preferred"
  }
}
```

**Server-Side Effects**
- Calls Asgardeo `POST /api/users/v2/me/webauthn/start-assertion` with user email
- Stores challenge in session with 5-minute expiry
- Returns `PublicKeyCredentialRequestOptions` for `react-native-passkey authenticate()`

**Error Codes**
| Code | HTTP | Trigger |
|------|------|---------|
| FIDO2_DISABLED | 403 | `auth.fido2.enabled` feature flag is false |
| NO_CREDENTIALS | 400 | User has no enrolled FIDO2 credentials |
| ASGARDEO_CHALLENGE_FAILED | 502 | Asgardeo assertion challenge failed |

---

### POST /auth/fido2/finish-assertion
Complete FIDO2 biometric authentication with assertion response from `react-native-passkey authenticate()`.

**Auth Required:** No — establishes a new session on success.

**Request**
```
POST /auth/fido2/finish-assertion HTTP/1.1
Content-Type: application/json

{
  "id": "credential-id-base64url",
  "rawId": "raw-id-base64url",
  "response": {
    "clientDataJSON": "client-data-base64url",
    "authenticatorData": "auth-data-base64url",
    "signature": "signature-base64url",
    "userHandle": "user-handle-base64url"
  },
  "type": "public-key"
}
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "sub": "user-subject-id",
    "email": "user@example.com",
    "displayName": "John Doe",
    "crmId": "CRM-12345",
    "trustTier": 2,
    "sessionDuration": 7776000000
  }
}
```

**Response Headers (Success)**
```
Set-Cookie: asg-session=<session-id>; Max-Age=7776000; HttpOnly; Secure; SameSite=Strict
```

**Note:** `Max-Age` = `min(SESSION_DURATION_DAYS, 90) × 86400` seconds. Default 90 days = 7,776,000 seconds.

**Server-Side Effects**
- Validates challenge matches session (rejects if expired)
- Forwards assertion to Asgardeo `POST /api/users/v2/me/webauthn/finish-assertion`
- Asgardeo verifies signature using stored public key
- BFF validates `signCount > storedSignCount` (FR-P2-008 cloning detection)
- Updates `session.fido2SignCount` to new value
- Creates session with `trustTier: 2`, `authMethod: 'fido2'`, `expiresAt: Date.now() + durationMs`
- Returns user profile + trust tier

**Error Codes**
| Code | HTTP | Trigger |
|------|------|---------|
| CHALLENGE_INVALID | 400 | Challenge missing, expired (> 5 min), or mismatched |
| ASSERTION_FAILED | 401 | Asgardeo assertion signature verification failed |
| COUNTER_MISMATCH | 401 | `signCount ≤ storedSignCount`; credential cloning suspected |
| CREDENTIAL_NOT_FOUND | 404 | Credential ID not registered in Asgardeo |

---

### GET /auth/fido2/credentials
List authenticated user's enrolled FIDO2 credentials.

**Auth Required:** Yes — `requireSession` (any trustTier)

**Request**
```
GET /auth/fido2/credentials HTTP/1.1
Cookie: asg-session=<session-id>
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "credentials": [
      {
        "id": "credential-uuid-1",
        "name": "iPhone Touch ID",
        "deviceInfo": {
          "os": "iOS 17.5",
          "model": "iPhone 15 Pro"
        },
        "enrolledAt": "2026-05-15T10:30:00Z",
        "lastUsed": "2026-05-20T14:22:00Z",
        "signCount": 42
      },
      {
        "id": "credential-uuid-2",
        "name": "Pixel Face Unlock",
        "deviceInfo": {
          "os": "Android 14",
          "model": "Pixel 8"
        },
        "enrolledAt": "2026-05-18T09:15:00Z",
        "lastUsed": "2026-05-19T16:45:00Z",
        "signCount": 15
      }
    ]
  }
}
```

---

### POST /auth/fido2/credentials/:id/rename
Rename an enrolled credential.

**Auth Required:** Yes — `requireSession`

**Request**
```json
{ "name": "My Work iPhone" }
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": { "id": "credential-uuid", "name": "My Work iPhone" }
}
```

---

### DELETE /auth/fido2/credentials/:id
Delete an enrolled credential from Asgardeo.

**Auth Required:** Yes — `requireSession`

**Response (204 No Content)**
```
HTTP/1.1 204 No Content
```

**Server-Side Effects**
- Calls Asgardeo `DELETE /api/users/v2/me/webauthn/{credentialId}`
- Subsequent assertions using this credential return 401 CREDENTIAL_NOT_FOUND

---

## Error Codes Summary

| Code | HTTP | Scenario |
|------|------|----------|
| FIDO2_DISABLED | 403 | `auth.fido2.enabled` feature flag is false |
| CHALLENGE_INVALID | 400 | Challenge missing, expired (> 5 min), or mismatched |
| ATTESTATION_FAILED | 400 | Attestation signature invalid or format unsupported |
| ASSERTION_FAILED | 401 | Assertion signature invalid |
| COUNTER_MISMATCH | 401 | signCount indicates credential cloning (FR-P2-008) |
| NO_CREDENTIALS | 400 | User has no enrolled credentials |
| CREDENTIAL_NOT_FOUND | 404 | Credential ID not registered |
| CREDENTIAL_CONFLICT | 409 | Credential already registered for this user |
| MFA_REQUIRED | 403 | New device detected, Asgardeo requires MFA step-up |

---

## Rate Limiting (Phase 2A)

Each FIDO2 endpoint is rate-limited (FR-2A-001):
- Registration: 5 attempts per 15 minutes per authenticated user
- Assertion: 5 failed attempts per 15 minutes per email → 30-minute lockout
- Credential operations: 10 requests per minute per user

---

## Security Headers

All FIDO2 endpoints inherit the BFF security header stack from Phase 1 (HSTS, X-Frame-Options, CSP). Additional Phase 2 header:
```
X-FIDO2-Trust-Tier: 2
```
Returned on successful `POST /auth/fido2/finish-assertion` to allow client-side trust elevation handling.

---

**Document Version:** 1.1
**Last Updated:** 2026-04-20
**Status:** Phase 2 Planning; endpoint naming standardised to `start-*/finish-*` (ADR-002); trustTier and signCount added to contracts (ADR-004, ADR-005, ADR-006); feature flag error codes added (FR-P2-007)
