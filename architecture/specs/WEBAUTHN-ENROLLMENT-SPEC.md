# WEBAUTHN-ENROLLMENT-SPEC: Phase 2 Biometric Authentication

**Purpose:** Spec-driven development for WebAuthn biometric enrollment and assertion.  
**Target:** BFF endpoints + Mobile app integration  
**Reference:** ADR-004 (library), ADR-005 (Asgardeo API), ADR-006 (session duration)  

---

## SCOPE

Implement four BFF endpoints to orchestrate FIDO2.1 biometric enrollment and assertion with Asgardeo. Scope does NOT include:
- Phase 1 PKCE flow (existing in Phase 1)
- Feature flag implementation (delegated to infrastructure)
- Rate limiting / device fingerprinting (Phase 2A)
- Adaptive MFA (Phase 2B)

**In scope:**
1. `POST /auth/fido2/start-registration` — Enrollment challenge generation
2. `POST /auth/fido2/finish-registration` — Enrollment completion, credential storage
3. `POST /auth/fido2/start-assertion` — Login challenge generation
4. `POST /auth/fido2/finish-assertion` — Login assertion verification, session creation

---

## PRECONDITIONS

- ✅ Phase 1 PKCE endpoints exist and working (POST /auth/initiate, /auth/submit)
- ✅ Redis session store operational (Phase 2A infrastructure)
- ✅ BFF has access to Asgardeo FIDO2 API endpoints
- ✅ Access tokens available in session (from Phase 1 PKCE auth)
- ✅ `react-native-passkey` library integrated in mobile app
- ✅ Feature flag `auth.fido2.enabled` exists and can be toggled
- ✅ Session schema includes `trustTier`, `fido2SignCount`, `fido2CredentialId` fields

---

## API CONTRACTS

### Endpoint 1: Start Registration

```typescript
// POST /auth/fido2/start-registration
// Purpose: Generate attestation challenge for biometric enrollment

// Request
interface StartRegistrationRequest {
  // Empty body (uses session.user.email)
}

// Response (200 OK)
interface AttestationOptions {
  challenge: string;  // base64url
  rp: {
    id: string;      // "asgardeo.example.com"
    name: string;    // "Asgardeo"
  };
  user: {
    id: string;      // base64url user ID
    name: string;    // "user@example.com"
    displayName: string;
  };
  pubKeyCredParams: Array<{
    type: 'public-key';
    alg: -7 | -257;  // ES-256 or RS256
  }>;
  timeout: number;   // milliseconds
  attestation: 'direct';
  authenticatorSelection: {
    authenticatorAttachment: 'platform';
    userVerification: 'preferred';
  };
}

// Error (401, 400, 500) - see error table below
```

---

### Endpoint 2: Finish Registration

```typescript
// POST /auth/fido2/finish-registration
// Purpose: Submit attestation response, store credential in Asgardeo

// Request
interface FinishRegistrationRequest {
  id: string;              // Credential ID
  rawId: string;           // base64url raw ID
  type: 'public-key';
  response: {
    attestationObject: string;      // base64url
    clientDataJSON: string;         // base64url
  };
}

// Response (200 OK)
interface RegistrationResult {
  success: true;
  credentialId: string;
  publicKeyAlgorithm: -7 | -257;
  attestationFormat: 'packed' | 'none' | 'android-safetynet';
  signCount: number;
  timestamp: string;  // ISO 8601
}

// Error (400 invalid attestation, 409 duplicate credential, 401 auth expired, etc.)
```

---

### Endpoint 3: Start Assertion

```typescript
// GET /auth/fido2/start-assertion
// Purpose: Generate assertion challenge for biometric login

// Request (no body, no auth required - pre-login)
interface StartAssertionRequest {}

// Response (200 OK)
interface AssertionOptions {
  challenge: string;  // base64url
  rpId: string;      // "asgardeo.example.com"
  allowCredentials: Array<{
    type: 'public-key';
    id: string;      // base64url credential ID
  }>;
  timeout: number;   // milliseconds (60000)
  userVerification: 'preferred';
}

// Error (500 if Asgardeo unreachable, 400 if malformed)
```

---

### Endpoint 4: Finish Assertion

```typescript
// POST /auth/fido2/finish-assertion
// Purpose: Verify assertion, create FIDO2-elevated session

// Request
interface FinishAssertionRequest {
  email: string;  // Pre-login context (which user is asserting)
  assertion: {
    id: string;                           // Credential ID
    rawId: string;                        // base64url
    type: 'public-key';
    response: {
      clientDataJSON: string;             // base64url
      authenticatorData: string;          // base64url
      signature: string;                  // base64url
      userHandle: string | null;          // base64url (optional)
    };
  };
}

// Response (200 OK) — Session created with FIDO2 trust tier
interface AssertionResult {
  success: true;
  sessionToken?: string;  // Not usually needed (HTTP-only session cookie set)
  credentialId: string;
  signCount: number;
  user: {
    sub: string;
    email: string;
    displayName: string;
    crmId: string | null;
  };
}

// Error (401 signature mismatch, 422 counter mismatch, 403 challenge expired, etc.)
```

---

## ASGARDEO INTEGRATION

**BFF call pattern for all 4 endpoints:**

```typescript
async function callAsgardeoFido2(
  method: 'POST' | 'GET',
  endpoint: 'start-registration' | 'finish-registration' | 'start-assertion' | 'finish-assertion',
  body?: object,
  accessToken?: string
): Promise<object> {
  const url = `${process.env.ASGARDEO_ISSUER}/api/users/v2/me/webauthn/${endpoint}`;
  
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken && { 'Authorization': `Bearer ${accessToken}` }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new FidoError(endpoint, response.status, error);
  }

  return response.json();
}
```

**Asgardeo Endpoints:**
| Endpoint | Requires Access Token? | Notes |
|----------|---|---|
| `start-registration` | YES (from PKCE session) | Challenge for enrollment |
| `finish-registration` | YES | Attestation validation by Asgardeo |
| `start-assertion` | NO (pre-login) | Challenge for login |
| `finish-assertion` | NO (pre-login) | Signature + counter verification |

---

## ACCEPTANCE CRITERIA

- [ ] **AC-001:** `POST /auth/fido2/start-registration` returns valid `PublicKeyCredentialCreationOptions`
- [ ] **AC-002:** Challenge in response matches session data (5-minute expiry enforced)
- [ ] **AC-003:** `POST /auth/fido2/finish-registration` accepts attestation, stores credential ID
- [ ] **AC-004:** Duplicate credential returns HTTP 409 (credential already registered)
- [ ] **AC-005:** Invalid attestation returns HTTP 400 with error details
- [ ] **AC-006:** `POST /auth/fido2/start-assertion` returns valid `PublicKeyCredentialRequestOptions`
- [ ] **AC-007:** `allowCredentials` list includes all enrolled credentials for user
- [ ] **AC-008:** `POST /auth/fido2/finish-assertion` verifies signature via Asgardeo
- [ ] **AC-009:** Assertion with `signCount ≤ storedSignCount` returns HTTP 422 (cloning detected)
- [ ] **AC-010:** Successful assertion creates session with `trustTier: 2` (FIDO2 elevated)
- [ ] **AC-011:** FIDO2 session duration is 90 days (or clamped to `SESSION_DURATION_DAYS` if lower)
- [ ] **AC-012:** Expired challenges return HTTP 403 (challenge too old)
- [ ] **AC-013:** All endpoints guarded by `auth.fido2.enabled` flag check
- [ ] **AC-014:** All responses include ISO 8601 `timestamp` field
- [ ] **AC-015:** Error responses include machine-readable `error_code` and human-readable `message`

---

## SECURITY CONSTRAINTS

**SHALL (mandatory):**
- [ ] All Asgardeo calls over TLS 1.3+ (no TLS 1.2)
- [ ] Access tokens never logged or exposed in error messages
- [ ] Attestation challenge unique per request (crypto.randomBytes(32))
- [ ] Challenge stored in session with 5-minute expiry
- [ ] signCount validated: `assertionSignCount > storedSignCount` (monotonic increase)
- [ ] Counter mismatch treated as credential cloning attempt (HTTP 422)
- [ ] Session created with `HttpOnly`, `Secure`, `SameSite=Strict` cookie
- [ ] Device fingerprint validated on biometric assertion (if Phase 2A enabled)

**SHOULD (recommended):**
- [ ] Certificate pinning for Asgardeo connection (Phase 2A)
- [ ] Rate limiting on `/finish-assertion` (5 attempts per minute per email)
- [ ] Audit log every FIDO2 operation (enrollment, login success, cloning detection)
- [ ] Alerting on cloning detection (signCount mismatch)
- [ ] Metrics: enrollment success rate, assertion success rate, counter mismatch rate

**MUST NOT:**
- [ ] Log raw attestationObject or assertion signature
- [ ] Expose public key in API responses (Asgardeo stores it server-side)
- [ ] Allow challenge reuse (single-use challenge requirement)
- [ ] Accept assertions older than 5 minutes (challenge must be fresh)

---

## FEATURE FLAG GUARD

```typescript
// All FIDO2 routes SHALL check flag before proceeding
async function fido2GateMiddleware(req, res, next) {
  const fido2Enabled = await featureFlagClient.get('auth.fido2.enabled');
  
  if (!fido2Enabled) {
    return res.status(403).json({
      error: 'FIDO2_DISABLED',
      message: 'FIDO2 authentication is not yet available',
      timestamp: new Date().toISOString(),
    });
  }
  
  next();
}

// Mount gate on all /auth/fido2/* routes
app.use('/auth/fido2', fido2GateMiddleware);
```

---

## IMPLEMENTATION SEQUENCE

**Order of implementation (dependency-sorted):**

1. **Types/Interfaces** — Define TypeScript types (attestation options, assertion options, errors)
   - File: `fido-bff/src/types/webauthn.ts`
   - Includes: `AttestationOptions`, `AssertionOptions`, `RegistrationResult`, `AssertionResult`, `FidoError`

2. **Asgardeo Client** — Wrapper for calling Asgardeo FIDO2 API
   - File: `fido-bff/src/services/asgardeo-fido2.ts`
   - Functions: `startRegistration()`, `finishRegistration()`, `startAssertion()`, `finishAssertion()`
   - Includes: Error handling, TLS enforcement, token management

3. **Session Middleware** — FIDO2 flag gate + trust tier elevation
   - File: `fido-bff/src/middleware/fido2Gate.ts`
   - File: `fido-bff/src/middleware/sessionElevation.ts` (sets `trustTier: 2` on biometric auth)

4. **BFF Routes** — Four endpoints implemented
   - File: `fido-bff/src/routes/fido2.ts`
   - Routes: `POST /auth/fido2/start-registration`, `POST /auth/fido2/finish-registration`, `POST /auth/fido2/start-assertion`, `POST /auth/fido2/finish-assertion`

5. **Mobile App Integration** — Calls react-native-passkey, submits to BFF
   - File: `fido2/src/api/fido2Api.ts` (API client)
   - File: `fido2/src/screens/BiometricEnrollmentScreen.tsx` (UI)

6. **Tests** — Unit + integration tests
   - File: `fido-bff/src/routes/__tests__/fido2.test.ts`
   - File: `fido2/src/api/__tests__/fido2Api.test.ts`

---

## TEST SCENARIOS

### Scenario 1: Happy Path — Enrollment & Login (Biometric Works)
```
✅ User at login screen, taps "Add Biometric"
✅ BFF: POST /auth/fido2/start-registration → Asgardeo returns challenge
✅ Mobile: register() collects biometric, generates attestation
✅ BFF: POST /auth/fido2/finish-registration → Asgardeo validates, stores credential
✅ User: "Biometric added!" prompt closes
✅ Later: User at login, taps "Use Biometric" option
✅ BFF: POST /auth/fido2/start-assertion → Asgardeo returns assertion challenge
✅ Mobile: authenticate() collects biometric, generates assertion
✅ BFF: POST /auth/fido2/finish-assertion → Asgardeo verifies signature, returns OK
✅ Result: Session created with trustTier: 2 (90-day duration), logged in
```

### Scenario 2: Credential Cloning Detection (Counter Mismatch)
```
⚠️ Attacker steals FIDO2 credential, replays old assertion (signCount = 5)
⚠️ Stored signCount = 10 (legitimate user made 5 more assertions)
❌ BFF: POST /auth/fido2/finish-assertion → Asgardeo detects counter mismatch
❌ Response: HTTP 422 UNPROCESSABLE_ENTITY
❌ BFF: Log security alert, increment `fido2.counter_mismatch` metric
❌ User: "Credential verification failed. Try again." (vague error for security)
❌ Result: Session NOT created, attacker blocked
```

### Scenario 3: Challenge Expiration (Slow User)
```
⏱️ User taps "Add Biometric", BFF generates challenge (5-min TTL)
⏱️ User steps away for 6 minutes
🔔 User returns, taps "Scan Fingerprint"
🔔 Mobile: authenticate() collects biometric, sends assertion with old challenge
❌ BFF: POST /auth/fido2/finish-assertion → Asgardeo detects expired challenge
❌ Response: HTTP 403 FORBIDDEN (challenge too old)
❌ User: "Request expired. Please try again." → Back to start
✅ User taps "Add Biometric" again, new challenge generated, succeeds
```

### Scenario 4: Wrong Device (Cross-Device Enrollment Attempt)
```
📱 User enrolls biometric on iPhone (private key in Secure Enclave)
📱 Attacker tries to use same credential on Android phone
❌ Mobile (Android): authenticate() cannot access iPhone's Secure Enclave key
❌ Mobile: Returns error (platform-specific, not signed)
❌ BFF: Rejects unsigned/invalid assertion
❌ Response: HTTP 401 UNAUTHORIZED (signature verification failed)
❌ User: "Biometric verification failed. Try password instead."
```

### Scenario 5: Asgardeo Unreachable (Circuit Breaker)
```
🔌 BFF calls Asgardeo FIDO2 endpoint, but Asgardeo is down (500 error)
❌ BFF: POST /auth/fido2/start-assertion → Connection timeout / 503
⚠️ BFF: Log P2 incident, increment `fido2.asgardeo_unavailable` metric
⚠️ Flag check: Does `auth.fido2.killswitch` activate automatically? (No — manual)
⚠️ User: "Biometric login temporarily unavailable. Use password instead."
✅ User falls back to PKCE email+password login (Phase 1)
```

---

## CLAUDE CODE PROMPTS (Token-Optimized)

### Prompt 1: Types & Asgardeo Client (≈200 tokens)

```markdown
## Task: Implement FIDO2 WebAuthn Types & Asgardeo Client

**Files to create:**
- `fido-bff/src/types/webauthn.ts` — TypeScript interfaces
- `fido-bff/src/services/asgardeo-fido2.ts` — Asgardeo API wrapper

**Requirements:**
1. Define types: `AttestationOptions`, `AttestationResponse`, `AssertionOptions`, `AssertionResponse`
2. Implement async functions:
   - `startRegistration(accessToken)` → calls `POST /api/users/v2/me/webauthn/start-registration`
   - `finishRegistration(attestation, accessToken)` → calls `POST /api/users/v2/me/webauthn/finish-registration`
   - `startAssertion()` → calls `POST /api/users/v2/me/webauthn/start-assertion` (no auth)
   - `finishAssertion(email, assertion)` → calls `POST /api/users/v2/me/webauthn/finish-assertion` (no auth)
3. Error handling: Throw `FidoError(endpoint, status, details)` for HTTP errors
4. TLS enforcement: Enforce TLS 1.3+ in fetch options

**Reference:** ADR-005 for endpoint paths and auth requirements

**Test:** Happy-path curl calls to Asgardeo work (or mock responses)
```

### Prompt 2: BFF Routes Implementation (≈220 tokens)

```markdown
## Task: Implement /auth/fido2/* Endpoints

**Files to create/modify:**
- `fido-bff/src/routes/fido2.ts` — New router with 4 endpoints
- `fido-bff/src/middleware/fido2Gate.ts` — Feature flag check

**Endpoints to implement:**

1. **POST /auth/fido2/start-registration**
   - Guard: Check `auth.fido2.enabled` flag
   - Auth: `requireSession` middleware (user must be logged in via Phase 1 PKCE)
   - Logic: Call `asgardeoFido2.startRegistration(req.session.tokens.accessToken)`
   - Response: Return attestation options to mobile app

2. **POST /auth/fido2/finish-registration**
   - Guard: `fido2Gate`
   - Auth: `requireSession`
   - Logic: Extract attestation from body, call `asgardeoFido2.finishRegistration(...)`
   - Store: Save `credentialId` and `signCount` in session
   - Response: Return success with credentialId

3. **GET /auth/fido2/start-assertion**
   - Guard: `fido2Gate`
   - Auth: None (pre-login)
   - Logic: Call `asgardeoFido2.startAssertion()`
   - Response: Return assertion options

4. **POST /auth/fido2/finish-assertion**
   - Guard: `fido2Gate`
   - Auth: None (pre-login)
   - Input: email (from body), assertion (from body)
   - Logic: Call `asgardeoFido2.finishAssertion(email, assertion)`
   - Session: On success, create session with trustTier=2, signCount from response
   - Response: Return success + user profile

**Error handling:** Return HTTP 401/422/403/400 per spec

**Session config:** FIDO2 sessions have 90-day maxAge (respect SESSION_DURATION_DAYS cap)
```

### Prompt 3: Mobile API Client (≈180 tokens)

```markdown
## Task: Implement Mobile FIDO2 API Client

**Files to create:**
- `fido2/src/api/fido2Api.ts` — HTTP client for BFF endpoints

**Functions:**
1. `initiateEnrollment()` → GET /auth/fido2/start-registration
2. `completeEnrollment(attestation)` → POST /auth/fido2/finish-registration
3. `initiateAssertion()` → GET /auth/fido2/start-assertion
4. `completeAssertion(email, assertion)` → POST /auth/fido2/finish-assertion

**Features:**
- Use existing `request<T>()` helper (from authApi.ts)
- Handle error responses: 401, 403, 422, 400, 500
- Return typed responses (use WebAuthn types)
- Throw `ApiError` with code + message

**Integration with react-native-passkey:**
- `attestation` = result of `register()` call
- `assertion` = result of `authenticate()` call

**Test:** Mock server responses, verify API calls match SPEC contracts
```

### Prompt 4: Biometric Enrollment UI & Session Tests (≈190 tokens)

```markdown
## Task: Biometric Enrollment UI Screen & Session Tests

**Files to create/modify:**
- `fido2/src/screens/BiometricEnrollmentScreen.tsx` — Post-login enrollment prompt
- `fido-bff/src/routes/__tests__/fido2.test.ts` — Unit tests for routes

**BiometricEnrollmentScreen:**
1. Render post-login: "Add Biometric for faster login? [Set Up] [Skip]"
2. On "Set Up": Call `initiateEnrollment()`, then `register()` (react-native-passkey)
3. On success: Call `completeEnrollment()`, show "✓ Biometric added"
4. Error states: Invalid attestation, network error, device doesn't support

**Tests (happy path + failure cases):**
- [ ] Start registration returns challenge (status 200)
- [ ] Finish registration with valid attestation (status 200, credentialId returned)
- [ ] Finish registration with invalid attestation (status 400)
- [ ] Duplicate credential attempt (status 409)
- [ ] Start assertion without pre-login (status 200)
- [ ] Finish assertion with valid signature (status 200, session elevated)
- [ ] Finish assertion with counter mismatch (status 422)
- [ ] Challenge expiry (5 minutes) — simulate with mock timing

**Session verification:**
- [ ] Successful FIDO2 assertion sets `trustTier: 2`
- [ ] FIDO2 session duration is 90 days (verify cookie maxAge)
- [ ] signCount incremented on each assertion
```

---

## VERIFICATION METHOD

### Pre-Implementation
- [ ] Review ADR-004, ADR-005, ADR-006
- [ ] Verify Asgardeo FIDO2 endpoints are production-ready (curl smoke test)
- [ ] Verify react-native-passkey works on iOS/Android emulators

### Post-Implementation
- [ ] All 4 endpoints respond with correct TypeScript types
- [ ] Asgardeo integration: POST calls verify with real Asgardeo tenant
- [ ] Mobile app: Enroll biometric on iOS simulator + Android emulator
- [ ] Mobile app: Login with biometric (assertion flow)
- [ ] Error case: Trigger counter mismatch → HTTP 422
- [ ] Feature flag: Disable `auth.fido2.enabled` → endpoints return 403
- [ ] Session: Biometric session has trustTier=2, 90-day duration

### End-to-End Test Flow
1. Phase 1 PKCE login → session created
2. Post-login, show "Add Biometric?" prompt
3. Tap "Set Up" → mobile app calls `/auth/fido2/start-registration`
4. Biometric prompt → user provides fingerprint
5. Mobile app calls `/auth/fido2/finish-registration` with attestation
6. On next app launch, show "Use Biometric" option at login
7. Tap "Use Biometric" → `/auth/fido2/start-assertion`
8. Biometric prompt → user provides fingerprint
9. Mobile app calls `/auth/fido2/finish-assertion` with assertion
10. BFF returns session token → logged in with FIDO2 biometric

---

**Status:** Ready for implementation  
**Last Updated:** 2026-04-19
