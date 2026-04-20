# Phase 1: Test Strategy

---

## Testing Pyramid

```
        ┌─────────┐
        │   E2E   │  8+ test scenarios (1 week effort)
        ├─────────┤
        │Integration│  20+ test cases (2 weeks effort)
        ├─────────┤
        │  Unit   │  50+ test cases (1 week effort)
        └─────────┘
```

---

## Unit Tests

**Scope:** Validation functions, PKCE generation, error mapping

**Test Framework:** Jest (React Native + Node.js)  
**Coverage Target:** ≥ 80% line coverage

| Test Case | Function | Input | Expected Output |
|-----------|----------|-------|-----------------|
| TC-P1-001 | validateEmail() | "user@example.com" | undefined (valid) |
| TC-P1-002 | validateEmail() | "invalid" | "Please enter a valid email address." |
| TC-P1-003 | validateEmail() | "" | "Email address is required." |
| TC-P1-004 | validatePassword() | "MyPass123" | undefined (valid) |
| TC-P1-005 | validatePassword() | "short" | "Password must be at least 8 characters." |
| TC-P1-006 | generateVerifier() | — | 64-char base64url string, 48 bytes entropy |
| TC-P1-007 | generateChallenge(verifier) | verifier | base64url(SHA256(verifier)) |
| TC-P1-008 | obfuscateEmail() | "user@example.com" | "user***@exam***.com" (approx) |
| TC-P1-009 | AuthContext reducer | { status: 'unauthenticated' }, action: 'LOGIN_SUCCESS' | { status: 'authenticated', user: {...} } |
| TC-P1-010 | ApiError class | code, message, status | Error instance with properties |

**Run:** `npm test -- unit/`

---

## Integration Tests

**Scope:** BFF routes, session management, Asgardeo mocking

**Test Framework:** Jest + supertest (HTTP request mocking)  
**Coverage Target:** ≥ 70% of auth flow

### Test Scenarios

**TC-P1-020: POST /auth/initiate → Happy Path**
```
Given: Valid email "user@example.com"
When:  POST /auth/initiate { email }
Then:  Response 200 OK
       Body contains { flowId, authenticators }
       Session contains { authFlow: { email, flowId, verifier } }
       Verifier is NOT in response body
```

**TC-P1-021: POST /auth/initiate → Invalid Email**
```
Given: Invalid email "invalid"
When:  POST /auth/initiate { email: "invalid" }
Then:  Response 400 VALIDATION_ERROR
       Body contains error message
```

**TC-P1-022: POST /auth/submit → Happy Path**
```
Given: Session with valid authFlow
When:  POST /auth/submit { email, password: "correct" }
Then:  Response 200 OK
       Body contains { sub, email, displayName, crmId }
       Session.user populated
       Session.authFlow deleted
       Cookies set: connect.sid, id_token (HttpOnly, Secure, SameSite)
```

**TC-P1-023: POST /auth/submit → Invalid Credentials**
```
Given: Session with valid authFlow
When:  POST /auth/submit { email, password: "wrong" }
Then:  Response 401 INVALID_CREDENTIALS
       Body contains error message
```

**TC-P1-024: POST /auth/submit → Email Mismatch (Tampering)**
```
Given: Session with authFlow.email = "user1@example.com"
When:  POST /auth/submit { email: "user2@example.com", password: "..." }
Then:  Response 400 EMAIL_MISMATCH
       Attempt logged as security event
```

**TC-P1-025: GET /auth/session → Valid Session**
```
Given: Valid session cookie with user
When:  GET /auth/session
Then:  Response 200 OK
       Body contains { sub, email, displayName, crmId }
```

**TC-P1-026: GET /auth/session → No Session**
```
Given: No session cookie (or expired)
When:  GET /auth/session
Then:  Response 401 SESSION_EXPIRED
```

**TC-P1-027: POST /auth/logout → Happy Path**
```
Given: Valid session with user
When:  POST /auth/logout
Then:  Response 204 No Content
       Session destroyed
       Cookies cleared (Set-Cookie with Max-Age=0)
       Next GET /auth/session returns 401
```

**TC-P1-028: Session Timeout (8 hours — Phase 1 fixed)**
```
Given: Session created at time T
When:  Session maxAge (8 hours) passes
Then:  Next GET /auth/session returns 401 SESSION_EXPIRED
```

**Phase 2 Note:** Session timeout testing SHALL use `SESSION_DURATION_DAYS=1` (1 day) for accelerated expiry testing. FIDO2 biometric sessions SHALL be tested with the 90-day cap enforced regardless of configuration. See ADR-006 for bounds enforcement.

**TC-P1-029: PKCE Verifier Never Exposed**
```
Given: POST /auth/initiate request
When:  Response received
Then:  Response body does NOT contain verifier
       Session server-side contains verifier (not in client response)
```

**TC-P1-030: Token Non-Exposure**
```
Given: POST /auth/submit (successful)
When:  Response received
Then:  Response body does NOT contain "access_token"
       Response body does NOT contain "id_token"
       Tokens stored server-side in session only
       Transmitted to client via HttpOnly cookie only
```

**Run:** `npm test -- integration/`

---

## End-to-End (E2E) Tests

**Scope:** Mobile app workflow from splash screen to home screen

**Test Framework:** Detox (React Native) or Appium  
**Coverage Target:** Happy path + 5 exception scenarios

### E2E Test Scenarios

**TC-P1-040: Happy Path → Email → Password → Home Screen**
```
1. Launch app
2. Splash screen displays (1.5 seconds)
3. Splash calls GET /auth/session → 401
4. Navigate to LoginScreen
5. Enter email "user@example.com"
6. Tap "Continue"
7. Loading spinner displayed
8. Transition to password step
9. Enter password "TestPass123"
10. Tap "Sign In"
11. Loading spinner displayed
12. Navigate to HomeScreen
13. Display user profile (email, displayName)
→ Verify: Home screen is now visible, user is authenticated
```

**TC-P1-041: Session Restore on App Relaunch**
```
1. Complete TC-P1-040 (user authenticated on home screen)
2. Close app (put in background, clear memory)
3. Relaunch app
4. Splash screen calls GET /auth/session → 200 (session valid)
5. Navigate directly to HomeScreen (skip login)
→ Verify: User stays authenticated, no re-login required
```

**TC-P1-042: Session Expired on App Relaunch**
```
1. Complete TC-P1-040 (user authenticated)
2. Wait 8 hours (simulated)
3. Relaunch app
4. Splash screen calls GET /auth/session → 401 (session expired)
5. Navigate to LoginScreen
→ Verify: User prompted to re-authenticate
```

**TC-P1-043: Invalid Email Format**
```
1. On LoginScreen
2. Enter "notanemail"
3. Tap "Continue"
4. Error displayed: "Please enter a valid email address."
5. Correct to "user@example.com"
6. Error clears automatically
7. Can proceed with "Continue"
→ Verify: Validation works, UX allows correction
```

**TC-P1-044: Invalid Credentials**
```
1. On LoginScreen, enter email → Continue → Password step
2. Enter wrong password
3. Tap "Sign In"
4. Error displayed: "Invalid email or password. Please try again."
5. Password field cleared
6. User can retry or tap "Back to email"
→ Verify: Error message clear, user can recover
```

**TC-P1-045: Network Timeout**
```
1. On LoginScreen, enter email
2. Disconnect network (or mock timeout)
3. Tap "Continue"
4. Error displayed: "Could not reach the server. Check your connection."
5. Reconnect network
6. Tap "Continue" again
7. Flow continues successfully
→ Verify: Graceful failure, user can retry
```

**Run:** `npm run e2e`

---

## Performance Testing

**Tool:** Apache JMeter or k6  
**Load Profile:** 100 concurrent users, 5-minute duration

**Metrics:**
- Response time P95: < 3 seconds
- Error rate: < 0.1%
- Throughput: > 10 requests/second

**Scenarios:**
1. Login flow at scale (100 users concurrent login)
2. Session restore at scale (100 users concurrent session check)
3. Logout at scale

**Run:** `npm run load-test`

---

## Security Testing

**Manual Testing Checklist:**
- [ ] PKCE verifier not exposed in response
- [ ] Tokens not in response body
- [ ] Cookies marked HttpOnly, Secure, SameSite
- [ ] Passwords not logged
- [ ] Emails obfuscated in logs
- [ ] Session terminated on logout
- [ ] Cross-site request forgery (CSRF) prevented via SameSite cookies
- [ ] Email validation accepts only valid formats
- [ ] Email mismatch detected and logged
- [ ] TLS 1.3+ enforced on all BFF → Asgardeo calls (verify via Wireshark / mTLS inspection)

**Phase 2 Security Testing Additions (FIDO2):**
- [ ] `auth.fido2.enabled` feature flag disables all FIDO2 routes when false
- [ ] signCount monotonically increases; assertion rejected if signCount ≤ stored value (COUNTER_MISMATCH)
- [ ] FIDO2 challenge expires after 5 minutes (CHALLENGE_EXPIRED returned on re-use)
- [ ] trustTier=2 session receives maximum 90-day duration even if `SESSION_DURATION_DAYS` > 90
- [ ] Asgardeo attestation verification rejects malformed `attestationObject`

**Tools:**
- Burp Suite (HTTP interception)
- Chrome DevTools (network inspection)
- Log analysis (grep for secrets)

---

## Test Data & Mocking

### Mock Asgardeo Responses

**Mock /authorize endpoint:**
```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440000",
  "nextStep": {
    "stepType": "BASIC_AUTH",
    "authenticators": [
      {
        "authenticatorId": "QmFzaWNBdXRoZW50aWNhdG9y",
        "displayName": "Username/Password"
      }
    ]
  }
}
```

**Mock /authn endpoint (success):**
```json
{
  "flowStatus": "SUCCESS_COMPLETED",
  "authData": {
    "code": "1234567890ABCDEF"
  }
}
```

**Mock /authn endpoint (failure):**
```json
{
  "flowStatus": "INCOMPLETE",
  "nextStep": {
    "stepType": "MFA"
  }
}
```

**Mock JWT ID Token:**
```
eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.
eyJzdWIiOiI1NTBlODQwMC1lMjliLTQxZDQtYTcxNi00NDY2NTU0NDAwMDAiLCJlbWFpbCI6InVzZXJAZXhhbXBsZS5jb20iLCJnaXZlbl9uYW1lIjoiSm9obiIsImZhbWlseV9uYW1lIjoiRG9lIiwiY3JtSWQiOiJDUk0tMTIzNDUifQ.
<signature>
```

### Test User Accounts

| Email | Password | Expected Outcome |
|-------|----------|------------------|
| user@example.com | ValidPass123 | Success |
| admin@example.com | ValidPass123 | Success |
| invalid@test.com | WrongPassword | Invalid Credentials Error |

---

## Continuous Integration (CI/CD)

**Pipeline Stages:**
1. **Lint** (`npm run lint`) — 2 minutes
2. **Type Check** (`npm run type-check`) — 3 minutes
3. **Unit Tests** (`npm test -- unit/`) — 5 minutes
4. **Integration Tests** (`npm test -- integration/`) — 10 minutes
5. **Build** (`npm run build`) — 5 minutes
6. **E2E Tests** (daily nightly run) — 20 minutes
7. **Security Scan** (SAST, dependency check) — 5 minutes

**Total Pipeline Duration:** ~30 minutes (excluding E2E)

**Failure Thresholds:**
- Lint errors: FAIL (zero tolerance)
- Type errors: FAIL (strict mode)
- Unit test failures: FAIL (must pass)
- Integration test failures: FAIL (must pass)
- Coverage < 80%: FAIL (enforced)
- Security vulnerabilities (critical): FAIL

---

## Test Coverage Report

| Component | Unit | Integration | E2E |
|-----------|------|-------------|-----|
| Email validation | ✅ 100% | ✅ | ✅ |
| Password validation | ✅ 100% | ✅ | ✅ |
| PKCE generation | ✅ 100% | ✅ | — |
| Session management | ✅ 95% | ✅ 90% | ✅ |
| Error handling | ✅ 90% | ✅ 85% | ✅ |
| API client | ✅ 85% | ✅ 95% | ✅ |
| AuthContext reducer | ✅ 95% | — | ✅ |
| BFF routes | — | ✅ 90% | ✅ |

**Overall Coverage:** 87% (unit) + 70% (integration) + 100% (E2E happy path)

---

**Document Version:** 1.1  
**Last Updated:** 2026-04-20  
**Status:** Complete (Phase 1 delivered); Phase 2 FIDO2 security test checklist added
