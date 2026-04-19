# Phase 2: API Specification
## WebAuthn / FIDO2.1 Endpoints

---

## New Endpoints (Phase 2)

### POST /auth/fido2/register/challenge
Get attestation challenge for credential enrollment.

**Request**
```json
{
  "email": "user@example.com"
}
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "challenge": "base64url-encoded-32-byte-challenge",
    "timeout": 60000,
    "attestation": "direct",
    "rp": {
      "name": "FIDO2 App",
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
    ]
  }
}
```

**Server-Side Effects**
- Generate random challenge, store in session with 5-minute expiry
- Return WebAuthn attestation options
- Client will perform platform attestation

---

### POST /auth/fido2/register/complete
Complete credential enrollment with attestation response.

**Request**
```json
{
  "email": "user@example.com",
  "attestationResponse": {
    "id": "credential-id-base64",
    "rawId": "raw-id-base64",
    "response": {
      "clientDataJSON": "client-data-base64",
      "attestationObject": "attestation-base64"
    },
    "type": "public-key"
  }
}
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "credentialId": "stored-credential-id-uuid",
    "credentialPublicKey": "base64-public-key",
    "signCount": 0,
    "message": "Credential enrolled successfully. You can now authenticate using biometric."
  }
}
```

**Error (400 Attestation Failed)**
```json
{
  "success": false,
  "error": {
    "code": "ATTESTATION_FAILED",
    "message": "Attestation verification failed",
    "statusCode": 400
  }
}
```

**Server-Side Effects**
- Validate challenge matches session
- Verify attestation signature
- Call Asgardeo credential registration API
- Store credential ID in session
- Return success to mobile app

---

### POST /auth/fido2/assert/challenge
Get assertion challenge for biometric authentication.

**Request**
```json
{
  "email": "user@example.com"
}
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "challenge": "base64url-encoded-32-byte-challenge",
    "timeout": 30000,
    "allowCredentials": [
      {
        "id": "credential-id-1-base64",
        "type": "public-key",
        "transports": ["internal"]
      },
      {
        "id": "credential-id-2-base64",
        "type": "public-key",
        "transports": ["internal"]
      }
    ]
  }
}
```

**Server-Side Effects**
- Generate challenge, store in session
- Query Asgardeo for user's credentials
- Return assertion options

---

### POST /auth/fido2/assert/complete
Complete biometric authentication with assertion response.

**Request**
```json
{
  "email": "user@example.com",
  "assertionResponse": {
    "id": "credential-id-base64",
    "rawId": "raw-id-base64",
    "response": {
      "clientDataJSON": "client-data-base64",
      "authenticatorData": "auth-data-base64",
      "signature": "signature-base64",
      "userHandle": "user-handle-base64"
    },
    "type": "public-key"
  }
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
    "sessionDuration": 1296000000
  }
}
```

**Response Headers**
```
Set-Cookie: connect.sid=<session-id>; Max-Age=1296000000; HttpOnly; Secure; SameSite=Strict
```

**Error (401 Assertion Failed)**
```json
{
  "success": false,
  "error": {
    "code": "ASSERTION_FAILED",
    "message": "Assertion verification failed",
    "statusCode": 401
  }
}
```

**Server-Side Effects**
- Validate challenge matches session
- Verify assertion signature using public key from Asgardeo
- Check counter to detect cloning
- Establish new session with configured duration
- Return user profile + session duration

---

### GET /auth/fido2/credentials
List authenticated user's enrolled credentials.

**Request**
```
GET /auth/fido2/credentials
Cookie: connect.sid=<session-id>
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "credentials": [
      {
        "id": "credential-uuid-1",
        "name": "iPhone Fingerprint",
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
        "name": "Android Face ID",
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

**Auth Required**
- `requireSession` middleware (401 if not authenticated)

---

### POST /auth/fido2/credentials/:id/rename
Rename an enrolled credential.

**Request**
```json
{
  "name": "My Work iPhone"
}
```

**Response (200 OK)**
```json
{
  "success": true,
  "data": {
    "id": "credential-uuid",
    "name": "My Work iPhone"
  }
}
```

---

### DELETE /auth/fido2/credentials/:id
Delete an enrolled credential.

**Request**
```
DELETE /auth/fido2/credentials/credential-uuid
```

**Response (204 No Content)**
```
HTTP/1.1 204 No Content
```

**Server-Side Effects**
- Remove credential from Asgardeo
- Subsequent assertions with deleted credential return 401 "Credential not found"

---

## Error Codes Summary

| Code | HTTP | Scenario |
|------|------|----------|
| ATTESTATION_FAILED | 400 | Attestation signature invalid or format unsupported |
| ASSERTION_FAILED | 401 | Assertion signature invalid or counter mismatch |
| CHALLENGE_INVALID | 400 | Challenge missing or expired (> 5 min) |
| COUNTER_MISMATCH | 401 | Sign counter indicates credential cloning |
| NO_CREDENTIALS | 400 | User has no enrolled credentials |
| CREDENTIAL_NOT_FOUND | 404 | Credential ID not registered |
| MFA_REQUIRED | 403 | New device detected, Asgardeo requires MFA |

---

## Rate Limiting (Phase 2A)

Each endpoint will be rate-limited:
- Attestation: 5 attempts per 15 minutes per email
- Assertion: 5 failed attempts per 15 minutes per email (then 30-minute lockout)
- Credential operations: 10 requests per minute per user

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Phase 2 Planning
