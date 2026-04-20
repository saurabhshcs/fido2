# Phase 1: Non-Functional Requirements (SMART Format)

---

## Performance Requirements

### NFR-P1-001: Authentication Flow Latency
**Status:** SHALL (mandatory)  
**SMART Definition:**  
The end-to-end email → password → token exchange authentication flow SHALL complete within **3 seconds at the 95th percentile** under normal network conditions (> 3 Mbps), as measured by the BFF response time (excluding client-side validation), during peak load of 100 concurrent users, by Phase 1 production go-live.

**Measurement:**
- Metric: BFF `/auth/initiate` + `/auth/submit` response time
- Baseline: Measure against production Asgardeo latency + Locus.js execution
- Monitoring: CloudWatch / Datadog percentile tracking

---

### NFR-P1-002: Session Restoration Latency
**Status:** SHALL (mandatory)  
**SMART Definition:**  
Session restoration via `GET /auth/session` SHALL complete within **500 milliseconds at the 95th percentile** on app startup, as measured from request dispatch to response receipt, under normal network conditions, with a target of **99.5% uptime** for the session restoration endpoint, prior to Phase 1 production release.

**Measurement:**
- Metric: GET /auth/session P95 latency
- Baseline: Expected to be < 100ms (local session lookup)
- Alert threshold: > 500ms indicates service degradation

---

### NFR-P1-003: Email & Password Validation Latency
**Status:** SHOULD (recommended)  
**SMART Definition:**  
Client-side email and password validation on the mobile app SHALL complete in **< 100 milliseconds**, blocking the UI for no more than 100ms, to maintain perceived instantaneous validation feedback.

**Measurement:**
- Metric: Mobile app input validation time
- Method: React Native profiler
- Threshold: Alert if > 200ms

---

## Security Requirements

### NFR-P1-004: PKCE Verifier Protection
**Status:** SHALL (mandatory)  
**SMART Definition:**  
The PKCE verifier (RFC 7636) SHALL **never be transmitted to the mobile client** in any form (response body, cookie, header, or log). The verifier SHALL be generated server-side, stored in `req.session.authFlow` server-side only, and deleted immediately after token exchange. This requirement SHALL be verified through code review and automated testing before Phase 1 release.

**Measurement:**
- Method: Code review, grep for "verifier" in client-bound responses
- Test: Assert response body does not contain verifier
- Monitoring: Application log review (weekly)

---

### NFR-P1-005: Token Non-Exposure
**Status:** SHALL (mandatory)  
**SMART Definition:**  
Access tokens and ID tokens SHALL **never appear in HTTP response bodies** sent to the mobile client. Tokens SHALL be stored exclusively in `req.session.tokens` (server-side session) and transmitted to the client **only via HttpOnly cookies** (`connect.sid`, `id_token`). This requirement SHALL be validated through automated response body scanning and code review.

**Measurement:**
- Method: Automated test: scan all auth endpoint responses for token patterns
- Test: POST /auth/submit response must not contain "access_token" or "id_token" in body
- Monitoring: Alert on any response containing token values

---

### NFR-P1-006: Secure Cookie Configuration
**Status:** SHALL (mandatory)  
**SMART Definition:**  
All authentication cookies (`connect.sid`, `id_token`) SHALL be configured with:
- **HttpOnly: true** (prevent JavaScript access)
- **Secure: true** (production) / **false** (development)
- **SameSite: strict** (production) / **lax** (development)
- **MaxAge: 28,800,000 ms** (8 hours — Phase 1 fixed duration)

**Phase 2 Note:** MaxAge SHALL be derived from `SESSION_DURATION_DAYS` environment variable (default 15 days, maximum 90 days). FIDO2 biometric sessions (trustTier: 2) are bounded at 90 days regardless of configuration. Cookie name changes to `asg-session` in Phase 2. See ADR-006.

These configurations SHALL be verified through HTTP response header inspection before Phase 1 go-live.

**Measurement:**
- Method: Automated test: check Set-Cookie headers
- Test: Assert all auth endpoints return correct cookie flags
- Monitoring: Weekly cookie configuration audit

---

### NFR-P1-007: Password Never Logged
**Status:** SHALL (mandatory)  
**SMART Definition:**  
User passwords SHALL **never be logged** in application logs, server logs, or any persistent storage. Passwords received in `POST /auth/submit` body SHALL be used for Asgardeo authentication only and immediately discarded. Log entries must be audited to verify no password leakage.

**Measurement:**
- Method: Grep logs for password patterns (regex scanning)
- Test: Automated log audit on every deployment
- Monitoring: Alert on any log containing "password"

---

### NFR-P1-008: Email Obfuscation in Logs
**Status:** SHOULD (recommended)  
**SMART Definition:**  
User email addresses appearing in application logs SHALL be obfuscated to the format **`local***@domain***.tld`** (e.g., `saur***@yah***.com`) to reduce PII exposure in logs. Every log entry containing an email address should apply the `obfuscateEmail()` function before logging.

**Measurement:**
- Method: Log audit (random sampling of 100 log entries per week)
- Test: Assert obfuscateEmail() is called for all email references
- Monitoring: Manual review, escalate any full emails found in logs

---

### NFR-P1-009: Session Timeout Enforcement
**Status:** SHALL (mandatory)  
**SMART Definition:**  
Sessions SHALL automatically expire **8 hours after creation** (Phase 1 fixed duration, via `maxAge: 28,800,000 ms`). Sessions that exceed this limit SHALL be deleted, and the next API call (e.g., `GET /auth/session`) SHALL return HTTP **401 SESSION_EXPIRED**. Session timeout enforcement SHALL be verified through automated tests.

**Phase 2 Note:** Session duration becomes configurable via `SESSION_DURATION_DAYS` (default 15 days, range 1–90 days). FIDO2 biometric sessions cap at 90 days. Automated tests SHOULD use short durations (e.g., 1 day) to accelerate expiry validation. See ADR-006.

**Measurement:**
- Method: Automated test: create session, wait 8h (simulated clock), verify 401
- Test: POST /auth/submit → GET /auth/session after 8h → expect 401
- Monitoring: Track session expiration events in logs

---

## Reliability Requirements

### NFR-P1-010: Authentication Service Availability
**Status:** SHALL (mandatory)  
**SMART Definition:**  
The BFF authentication service SHALL maintain **≥ 99.5% uptime** (equivalent to ≤ 3.6 hours downtime per month) measured across all HTTP status codes (2xx, 4xx, 5xx where not triggered by client error). This requirement applies to `/auth/initiate`, `/auth/submit`, `/auth/session`, `/auth/logout` endpoints.

**Measurement:**
- Metric: Uptime calculation: (Total Requests - Failed Requests) / Total Requests × 100%
- Baseline: Monitor via CloudWatch alarms
- Alert threshold: < 99.5%

---

### NFR-P1-011: Graceful Error Recovery
**Status:** SHOULD (recommended)  
**SMART Definition:**  
When the BFF or Asgardeo is temporarily unavailable, the mobile app SHALL display a user-friendly error message ("Could not reach the server. Check your connection.") and allow the user to retry without losing input state. The retry attempt SHALL succeed once service is restored.

**Measurement:**
- Method: Manual testing with service simulated down
- Test: Trigger network timeout, verify error display, verify retry succeeds
- Monitoring: Error rate tracking by error code

---

## Compliance & Regulatory Requirements

### NFR-P1-012: GDPR Data Protection
**Status:** SHALL (mandatory)  
**SMART Definition:**  
The BFF and mobile app SHALL comply with GDPR Article 5 (Data Protection Principles):
- **Lawfulness**: Process data only with user consent (explicit email + password entry)
- **Purpose limitation**: Data (email, displayName, crmId) used only for authentication
- **Data minimisation**: Collect minimum necessary fields
- **Integrity & confidentiality**: Secure transport (HTTPS/TLS 1.3+), encryption at rest (session store), HttpOnly cookies
- **Storage limitation** (Article 5(1)(e)): Sessions expire automatically after `SESSION_DURATION_DAYS`; no data retained beyond configured duration

A Data Processing Agreement with WSO2 Asgardeo SHALL be signed before Phase 1 production release.

**Phase 2 Note:** Operators SHALL document chosen session duration in the DPA update. Longer durations (30–90 days) require explicit DPA approval or a GDPR risk assessment. See ADR-006 GDPR Alignment section for per-country guidance (Denmark, Germany, UK).

**Measurement:**
- Method: Compliance audit with Legal/DPO team
- Evidence: DPA signed, privacy policy updated
- Monitoring: Annual GDPR compliance review

---

### NFR-P1-013: Session Revocation on Logout
**Status:** SHALL (mandatory)  
**SMART Definition:**  
When a user calls `POST /auth/logout`, the BFF SHALL:
1. Revoke the access token at Asgardeo (`POST /oauth2/revoke`)
2. Destroy the server-side session (`session.destroy()`)
3. Clear both authentication cookies
4. Return HTTP 204 No Content

A subsequent `GET /auth/session` call with the same session cookie SHALL return HTTP 401 SESSION_EXPIRED, confirming the session is invalid.

**Measurement:**
- Test: POST /auth/logout → GET /auth/session → verify 401
- Monitoring: Token revocation success rate (should be ~100% in normal conditions)

---

## Maintainability Requirements

### NFR-P1-014: TypeScript Strict Mode
**Status:** SHALL (mandatory)  
**SMART Definition:**  
All TypeScript code (mobile app and BFF) SHALL compile with `strict: true` in `tsconfig.json`, ensuring:
- No implicit `any` types
- Strict null checks
- Strict property initialization
- No unchecked index signatures

This ensures type safety and reduces runtime errors.

**Measurement:**
- Method: `npx tsc --noEmit` pre-commit hook
- Test: CI/CD build fails if TypeScript compilation errors detected
- Monitoring: Weekly type coverage report

---

### NFR-P1-015: Error Code Standardization
**Status:** SHALL (mandatory)  
**SMART Definition:**  
All BFF errors SHALL use standardised error codes (VALIDATION_ERROR, INVALID_CREDENTIALS, SESSION_EXPIRED, etc.). Error codes SHALL be documented in the API Specification. Mobile app SHALL map error codes to user-friendly messages, decoupling error codes from UI text.

**Measurement:**
- Method: Code review, grep for error codes
- Test: Assert all errors use documented codes
- Monitoring: Alert on unknown error codes in logs

---

### NFR-P1-016: Code Documentation
**Status:** SHOULD (recommended)  
**SMART Definition:**  
Critical code paths (PKCE flow, session management, token exchange) SHALL include inline comments explaining the "why" (rationale, security implications, RFCs referenced). Architecture Decision Records (ADRs) SHALL document major design decisions.

**Measurement:**
- Method: Code review, check for comments on critical sections
- Test: At least 6 ADRs written covering Phase 1 and Phase 2 architecture (ADR-001 through ADR-006)
- Monitoring: Documentation coverage metrics

---

## Observability & Monitoring Requirements

### NFR-P1-017: Authentication Event Logging
**Status:** SHALL (mandatory)  
**SMART Definition:**  
All authentication events (login, logout, session restore, errors) SHALL be logged with:
- **Timestamp** (ISO 8601)
- **Event type** (login_initiated, login_successful, login_failed, logout, session_restored, session_expired)
- **User identifier** (email, obfuscated or hashed)
- **Status** (success / failure)
- **Error code** (if applicable)
- **Client IP** (if applicable)
- **Latency** (milliseconds)

Logs SHALL be retained for **≥ 90 days** and available for audit and forensic analysis.

**Measurement:**
- Method: Log aggregation (CloudWatch, Datadog, ELK)
- Test: Trigger auth events, verify logs contain required fields
- Monitoring: Alert on missing log entries

---

### NFR-P1-018: Application Performance Monitoring (APM)
**Status:** SHOULD (recommended)  
**SMART Definition:**  
APM instrumentation SHALL track:
- BFF request latency (P50, P95, P99)
- Database query time (session store)
- Asgardeo API call latency
- Error rate by endpoint
- Distributed tracing (request correlation across BFF → Asgardeo)

**Measurement:**
- Tool: DataDog, New Relic, or CloudWatch APM
- Baseline: Establish SLA baselines for each metric
- Alerts: Trigger on P95 > 3s, error rate > 1%

---

## Test Coverage Requirements

### NFR-P1-019: Unit Test Coverage
**Status:** SHALL (mandatory)  
**SMART Definition:**  
Unit tests SHALL cover **≥ 80% of codebase** (lines executed), focusing on:
- Email validation logic
- PKCE verifier/challenge generation
- Session data serialization
- Error handling paths
- Token extraction from JWT claims

**Measurement:**
- Tool: Jest coverage reports
- Baseline: npx jest --coverage
- CI/CD: Fail build if coverage < 80%

---

### NFR-P1-020: Integration Test Coverage
**Status:** SHALL (mandatory)  
**SMART Definition:**  
Integration tests SHALL cover **≥ 70%** of the authentication happy path:
- POST /auth/initiate → POST /auth/submit → GET /auth/session
- Session timeout behavior
- Invalid credentials handling
- Email mismatch detection
- Token revocation on logout

**Measurement:**
- Test framework: Jest + supertest
- Baseline: 20+ integration test cases
- CI/CD: Tests must pass before merge

---

### NFR-P1-021: End-to-End (E2E) Test Coverage
**Status:** SHOULD (recommended)  
**SMART Definition:**  
E2E tests (automated mobile app testing) SHALL cover:
- Happy path: email → password → home screen
- Session restore on app relaunch
- Error messages displayed correctly
- Back button navigation
- Logout and re-authentication

**Measurement:**
- Tool: Detox (React Native) or Appium
- Baseline: 8+ E2E test scenarios
- Execution: Daily on staging environment

---

## Acceptance Criteria Summary

**All Phase 1 NFRs must be satisfied BEFORE production go-live:**

| NFR | Category | Status | Go-Live Gate |
|-----|----------|--------|-------------|
| NFR-P1-001 | Performance | ✅ Measured | Pass auth latency < 3s (p95) |
| NFR-P1-002 | Performance | ✅ Measured | Pass session restore < 500ms (p95) |
| NFR-P1-003 | Performance | ⏳ Tuning | Validation < 100ms |
| NFR-P1-004 | Security | ✅ Code review | Verifier never exposed |
| NFR-P1-005 | Security | ✅ Code review | Tokens never in response body |
| NFR-P1-006 | Security | ✅ Verified | Cookies: HttpOnly, Secure, SameSite |
| NFR-P1-007 | Security | ✅ Verified | No passwords in logs |
| NFR-P1-008 | Security | ✅ Implemented | Emails obfuscated in logs |
| NFR-P1-009 | Security | ✅ Verified | 8-hour session timeout enforced |
| NFR-P1-010 | Reliability | ⏳ Monitoring | 99.5% uptime SLA |
| NFR-P1-011 | Reliability | ✅ Implemented | Graceful error recovery |
| NFR-P1-012 | Compliance | ✅ In progress | GDPR DPA signed |
| NFR-P1-013 | Compliance | ✅ Verified | Session revocation on logout |
| NFR-P1-014 | Maintainability | ✅ Enforced | TypeScript strict mode |
| NFR-P1-015 | Maintainability | ✅ Implemented | Standard error codes |
| NFR-P1-016 | Maintainability | ✅ Planned | 3+ ADRs written |
| NFR-P1-017 | Observability | ✅ Implemented | Auth event logging |
| NFR-P1-018 | Observability | ⏳ Planned | APM instrumentation |
| NFR-P1-019 | Testing | ✅ Enforced | ≥ 80% unit test coverage |
| NFR-P1-020 | Testing | ✅ Enforced | ≥ 70% integration test coverage |
| NFR-P1-021 | Testing | ⏳ Planned | 8+ E2E test scenarios |

---

**Document Version:** 1.1  
**Last Updated:** 2026-04-20  
**Status:** Complete (Phase 1 delivered); updated to align with ADR-006 (session duration) and GDPR guidance
