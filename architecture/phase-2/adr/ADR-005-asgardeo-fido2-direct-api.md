# ADR-005: Asgardeo FIDO2.1 Direct API Integration (BFF Orchestration)

**Status:** Accepted  
**Date:** 2026-04-19  
**Authors:** Architecture Team  
**Decision Drivers:** Standards compliance, WSO2 Asgardeo feature availability, operational simplicity, minimal SDK dependency  

---

## Context

Phase 2 requires BFF to orchestrate FIDO2.1 biometric authentication with Asgardeo. The BFF must integrate with Asgardeo's FIDO2 credential registration and assertion endpoints.

Two approaches were evaluated:

### Option A: Direct REST API Calls to Asgardeo FIDO2 Endpoints (Selected)
- BFF calls Asgardeo's native FIDO2 REST API under `/api/users/v2/me/webauthn/*`
- Asgardeo handles credential storage, attestation validation, assertion verification
- Authentication: Bearer token (access_token from Phase 1 PKCE session)
- **Pros:** Direct control, no SDK version dependency, future-proof, explicit error handling
- **Cons:** BFF must implement request/response marshalling, no SDK convenience layer

### Option B: Asgardeo Mobile SDK (WebAuthn Adapter)
- Use Asgardeo Mobile SDK's built-in WebAuthn integration
- SDK handles both OIDC and FIDO2 flows
- **Pros:** Convenience, potential SDK improvements align with needs
- **Cons:** SDK dependency, vendor lock-in, potential breaking changes, SDK may lag FIDO2.1 latest

---

## Decision

**BFF SHALL call Asgardeo's FIDO2.1 REST API directly (not via SDK).**

The BFF SHALL make HTTP requests to four Asgardeo endpoints under `/api/users/v2/me/webauthn/` to orchestrate FIDO2 registration and assertion. All calls SHALL be authenticated using the user's access_token from the Phase 1 PKCE session.

---

## Rationale

### Standards Alignment
- Asgardeo exposes native FIDO2 REST API per W3C WebAuthn Level 2 and FIDO2 specifications
- Direct API calls align with FIDO2 spec terminology: `PublicKeyCredentialCreationOptions`, `PublicKeyCredentialRequestOptions`, `attestationObject`, `clientDataJSON`
- No abstraction layer between BFF and FIDO2 spec ensures compliance clarity

### Operational Independence
- BFF controls request/response marshalling; easier to debug and version
- No SDK upgrade pressure; security patches apply only to Asgardeo backend
- Clear separation: BFF orchestrates; Asgardeo validates
- Explicit error messages enable better user feedback

### Future Extensibility
- Direct API calls enable custom validation layers (e.g., risk scoring, step-up MFA)
- Can add Phase 2B features (adaptive MFA, biometric liveness) without SDK constraints
- Easy to implement logging, audit trails, analytics on individual FIDO2 operations

### WSO2 Asgardeo Feature Maturity
- Asgardeo's FIDO2 API is production-ready (v2 stable)
- Attestation validation built-in (SafetyNet, anonymous iOS attestation)
- Counter validation for cloning detection delegated to Asgardeo
- Rate limiting, audit logging available server-side

---

## Consequences

### Positive
1. ✅ **No SDK Dependency:** BFF remains lightweight; no Asgardeo SDK overhead
2. ✅ **Explicit Error Handling:** Clear HTTP status codes and error payloads guide UX
3. ✅ **Future Flexibility:** Easy to add custom logic or Phase 2B features
4. ✅ **Debuggability:** Request/response visible in logs; no SDK-level abstraction
5. ✅ **Spec Compliance:** Terminology maps 1:1 to FIDO2 spec

### Negative
1. ❌ **Manual Marshalling:** BFF implements request/response encoding (vs SDK convenience)
2. ❌ **Error Handling Burden:** BFF must handle all Asgardeo error scenarios
3. ❌ **API Changes:** If Asgardeo changes endpoint paths/fields, BFF updates required
4. ❌ **Validation Duplication:** Some validation logic not automated (vs SDK patterns)

---

## Asgardeo FIDO2.1 API Specification

### Endpoint: Start Registration

**Request:**
```http
POST /api/users/v2/me/webauthn/start-registration
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "displayName": "optional user display name"
}
```

**Response:**
```json
{
  "challenge": "base64url-encoded random bytes",
  "rp": {
    "id": "asgardeo.example.com",
    "name": "Asgardeo"
  },
  "user": {
    "id": "base64url-encoded user ID",
    "name": "user@example.com",
    "displayName": "User Name"
  },
  "pubKeyCredParams": [
    { "type": "public-key", "alg": -7 },      // ES-256 (ECDSA)
    { "type": "public-key", "alg": -257 }     // RS256 (RSA) for older devices
  ],
  "timeout": 60000,
  "attestation": "direct",
  "authenticatorSelection": {
    "authenticatorAttachment": "platform",    // Use device biometric/PIN
    "userVerification": "preferred"
  },
  "signal": "AbortSignal"  // Optional timeout signal
}
```

**HTTP Codes:**
- `200 OK`: Challenge generated successfully
- `401 UNAUTHORIZED`: Access token expired or invalid
- `400 BAD_REQUEST`: Invalid request body
- `500 SERVER_ERROR`: Asgardeo error (log as P2 incident)

---

### Endpoint: Finish Registration

**Request:**
```http
POST /api/users/v2/me/webauthn/finish-registration
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "id": "credential ID from attestation response",
  "rawId": "base64url-encoded raw ID",
  "type": "public-key",
  "response": {
    "attestationObject": "base64url-encoded attestation object",
    "clientDataJSON": "base64url-encoded client data JSON"
  }
}
```

**Response:**
```json
{
  "success": true,
  "credentialId": "stored credential ID in Asgardeo",
  "publicKeyAlgorithm": -7,
  "attestationFormat": "packed|none|android-safetynet",
  "signCount": 0,
  "timestamp": "2026-05-20T10:00:00Z"
}
```

**HTTP Codes:**
- `200 OK`: Credential registered and stored
- `400 BAD_REQUEST`: Invalid attestation object or malformed response
- `409 CONFLICT`: Credential already registered for this user/device
- `401 UNAUTHORIZED`: Access token invalid/expired
- `422 UNPROCESSABLE_ENTITY`: Attestation validation failed (e.g., SafetyNet integrity issue)

**Attestation Validation (Asgardeo Responsibility):**
- ✅ Attestation format validation (`packed`, `none`, `android-safetynet`)
- ✅ Challenge verification (matches challenge sent in start-registration)
- ✅ Origin verification (clientDataJSON.origin == rp.id)
- ✅ SafetyNet token validation (Android) via Google Attestation Service
- ✅ Public key extraction and storage

---

### Endpoint: Start Assertion

**Request:**
```http
POST /api/users/v2/me/webauthn/start-assertion
Authorization: Bearer {access_token}
Content-Type: application/json

{}
```

**Response:**
```json
{
  "challenge": "base64url-encoded random bytes",
  "rpId": "asgardeo.example.com",
  "allowCredentials": [
    {
      "type": "public-key",
      "id": "base64url-encoded credential ID 1"
    },
    {
      "type": "public-key",
      "id": "base64url-encoded credential ID 2"
    }
  ],
  "timeout": 60000,
  "userVerification": "preferred"
}
```

**HTTP Codes:**
- `200 OK`: Assertion challenge generated
- `204 NO_CONTENT`: User has no registered credentials (error case; fallback to password)
- `401 UNAUTHORIZED`: Access token invalid

---

### Endpoint: Finish Assertion

**Request:**
```http
POST /api/users/v2/me/webauthn/finish-assertion
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "id": "credential ID selected by user",
  "rawId": "base64url-encoded raw ID",
  "type": "public-key",
  "response": {
    "clientDataJSON": "base64url-encoded client data JSON",
    "authenticatorData": "base64url-encoded authenticator data",
    "signature": "base64url-encoded assertion signature",
    "userHandle": "base64url-encoded user handle (optional)"
  }
}
```

**Response:**
```json
{
  "success": true,
  "credentialId": "verified credential ID",
  "signCount": 42,
  "timestamp": "2026-05-20T10:00:30Z",
  "sessionToken": "new JWT session token if login flow"
}
```

**HTTP Codes:**
- `200 OK`: Assertion verified, session created
- `400 BAD_REQUEST`: Invalid assertion response
- `401 UNAUTHORIZED`: Assertion signature verification failed (tampered assertion)
- `403 FORBIDDEN`: Challenge mismatch or timeout (expired challenge)
- `422 UNPROCESSABLE_ENTITY`: Counter validation failed (cloning detected)

**Assertion Validation (Asgardeo Responsibility):**
- ✅ Challenge verification (matches challenge from start-assertion)
- ✅ Origin verification (clientDataJSON.origin == rp.id)
- ✅ Signature verification using stored public key
- ✅ Counter validation (signCount > previous value; monotonic increase)
- ✅ Authenticator data parsing and validation

---

## BFF Integration Pattern

### Attestation Flow (Enrollment)

**Step 1: BFF requests challenge from Asgardeo**
```typescript
async function startFido2Registration(req, res) {
  const accessToken = req.session.tokens.accessToken;
  
  const response = await fetch(
    `${ASGARDEO_ISSUER}/api/users/v2/me/webauthn/start-registration`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }
  );

  if (response.status === 401) {
    throw new Error('FIDO2_AUTH_EXPIRED: Access token expired, re-authenticate');
  }
  if (!response.ok) {
    throw new Error(`FIDO2_START_FAILED: ${response.statusText}`);
  }

  const attestationOptions = await response.json();
  res.json(attestationOptions);  // Send to mobile app
}
```

**Step 2: Mobile app collects attestation using react-native-passkey**
```typescript
// Mobile app (see ADR-004)
const attestation = await register(attestationOptions);
```

**Step 3: BFF submits attestation to Asgardeo**
```typescript
async function finishFido2Registration(req, res) {
  const { id, rawId, response } = req.body;
  const accessToken = req.session.tokens.accessToken;

  const asgardeoResponse = await fetch(
    `${ASGARDEO_ISSUER}/api/users/v2/me/webauthn/finish-registration`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id,
        rawId,
        type: 'public-key',
        response: {
          attestationObject: response.attestationObject,
          clientDataJSON: response.clientDataJSON,
        },
      }),
    }
  );

  if (asgardeoResponse.status === 422) {
    throw new Error('FIDO2_ATTESTATION_INVALID: Attestation validation failed');
  }
  if (!asgardeoResponse.ok) {
    throw new Error(`FIDO2_REGISTER_FAILED: ${asgardeoResponse.statusText}`);
  }

  const result = await asgardeoResponse.json();
  req.session.user.fido2CredentialId = result.credentialId;
  req.session.user.fido2SignCount = result.signCount;  // Store for counter validation
  
  await saveSession(req);
  res.json({ success: true, credentialId: result.credentialId });
}
```

### Assertion Flow (Authentication)

**Step 1: BFF requests challenge from Asgardeo (no prior auth needed)**
```typescript
async function startFido2Assertion(req, res) {
  // Note: No access token required here; this is pre-login
  
  const asgardeoResponse = await fetch(
    `${ASGARDEO_ISSUER}/api/users/v2/me/webauthn/start-assertion`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }
  );

  if (!asgardeoResponse.ok) {
    throw new Error(`FIDO2_ASSERTION_START_FAILED`);
  }

  const assertionOptions = await asgardeoResponse.json();
  res.json(assertionOptions);
}
```

**Step 2: Mobile app collects assertion using react-native-passkey**
```typescript
// Mobile app (see ADR-004)
const assertion = await authenticate(assertionOptions);
```

**Step 3: BFF submits assertion to Asgardeo (with email for context)**
```typescript
async function finishFido2Assertion(req, res) {
  const { email, assertion } = req.body;
  
  // BFF authenticates to Asgardeo using a service account token or
  // uses the email parameter to fetch user context (depends on Asgardeo config)
  const asgardeoResponse = await fetch(
    `${ASGARDEO_ISSUER}/api/users/v2/me/webauthn/finish-assertion`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Note: Different auth method for pre-login assertion
        // May require special header or query param (Asgardeo-specific)
      },
      body: JSON.stringify({
        id: assertion.id,
        rawId: assertion.rawId,
        type: 'public-key',
        response: {
          clientDataJSON: assertion.response.clientDataJSON,
          authenticatorData: assertion.response.authenticatorData,
          signature: assertion.response.signature,
          userHandle: assertion.response.userHandle,
        },
      }),
    }
  );

  if (asgardeoResponse.status === 422) {
    throw new Error('FIDO2_COUNTER_MISMATCH: Credential cloning detected');
  }
  if (asgardeoResponse.status === 401) {
    throw new Error('FIDO2_ASSERTION_FAILED: Signature verification failed');
  }
  if (!asgardeoResponse.ok) {
    throw new Error(`FIDO2_ASSERTION_FAILED: ${asgardeoResponse.statusText}`);
  }

  const result = await asgardeoResponse.json();
  
  // Create session with FIDO2-elevated trust tier
  req.session.user = {
    sub: result.userId,
    email: email,
    displayName: result.displayName,
  };
  req.session.tokens = {
    accessToken: result.accessToken,
    idToken: result.idToken,
  };
  req.session.trustTier = 2;  // Biometric (elevated from 1 = password)
  req.session.fido2SignCount = result.signCount;
  
  res.json({ success: true, sessionToken: result.sessionToken });
}
```

---

## Transport Security

**All BFF-Asgardeo communication SHALL:**
- ✅ Use **TLS 1.3+** (no TLS 1.2 or lower)
- ✅ Enforce **certificate pinning** (Phase 2A) to prevent MITM attacks
- ✅ Use **Bearer token** authentication (access_token from Phase 1 PKCE session)
- ✅ Include `Content-Type: application/json` header
- ✅ Validate Asgardeo certificate issuer (must be Asgardeo's CA)
- ✅ Never log access_token or assertion responses in plaintext

**BFF Environment Variables:**
```bash
ASGARDEO_ISSUER=https://api.asgardeo.io/t/{tenant-name}
ASGARDEO_FIDO2_CERT_PIN=<base64-encoded certificate pin>  # Phase 2A
ASGARDEO_REQUEST_TIMEOUT=30000  # milliseconds
```

---

## Error Handling Strategy

| Asgardeo Status | BFF Action | User Experience |
|---|---|---|
| `200 OK` | Return success, create session | Login succeeds |
| `201 CREATED` | Treat as 200 (credential created) | Enrollment succeeds |
| `204 NO_CONTENT` | No credentials registered | Show "No credentials found" → fallback to password |
| `400 BAD_REQUEST` | Log error, return 400 to mobile | Show "Invalid request" (dev error) |
| `401 UNAUTHORIZED` | Refresh access_token, retry once | If retry fails, force re-login |
| `403 FORBIDDEN` | Return 403 (challenge mismatch) | Show "Request expired, try again" |
| `409 CONFLICT` | Return 409 (credential duplicate) | Show "Credential already registered" |
| `422 UNPROCESSABLE_ENTITY` | Return 422 (validation failed) | Show specific error (attestation/counter) |
| `500 SERVER_ERROR` | Log as P2 incident, fallback to ROPC | Show "Service temporarily unavailable" |
| `503 SERVICE_UNAVAILABLE` | Activate `auth.fido2.killswitch` | Fallback all FIDO2 users to PKCE password |

---

## Feature Flag Guard

All FIDO2 API calls SHALL be preceded by feature flag check:

```typescript
async function fido2Middleware(req, res, next) {
  const fido2Enabled = await flags.get('auth.fido2.enabled');
  
  if (!fido2Enabled) {
    return res.status(403).json({
      error: 'FIDO2_NOT_AVAILABLE',
      message: 'FIDO2 authentication is not available yet',
    });
  }
  
  next();
}
```

---

## Related Decisions

- **ADR-001:** App-Native PKCE Flow — Phase 1 foundation (provides access_token for FIDO2)
- **ADR-002:** BFF Pattern — orchestrates these FIDO2 endpoints
- **ADR-003:** Session Store — stores FIDO2 signCount for counter validation
- **ADR-004:** WebAuthn Library Selection — mobile app calls react-native-passkey; BFF submits responses
- **ADR-006:** Session Duration Configurability — FIDO2 sessions have extended duration (90 days)

---

## References

- [Asgardeo FIDO2 API Documentation](https://wso2.com/asgardeo/docs/)
- [W3C WebAuthn Level 2 - Attestation Formats](https://www.w3.org/TR/webauthn-2/#sctn-attestation-formats)
- [W3C WebAuthn Level 2 - Assertion Verification](https://www.w3.org/TR/webauthn-2/#sctn-verifying-assertion)
- [FIDO2.1 Server Verification Procedures](https://fidoalliance.org/fido2-1/)
- [OWASP - FIDO2 Security Considerations](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#fido2)
- [ADR-004: WebAuthn Library Selection](./ADR-004-webauthn-library.md)

---

**Approved By:** [CTO / Arch Lead signature pending]
