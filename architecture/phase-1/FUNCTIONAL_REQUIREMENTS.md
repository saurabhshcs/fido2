# Phase 1: Functional Requirements
## Email + Password Authentication

### Overview
Phase 1 establishes the foundational authentication service using app-native OAuth 2.0 with PKCE via WSO2 Asgardeo. The system SHALL deliver a two-step authentication flow (email → password) with secure session management, enabling users to authenticate and maintain sessions across app restarts.

---

## Functional Requirements

### FR-P1-001: Email Validation & Initiation
**Priority:** SHALL (must have)  
**Actor:** End user

The system SHALL accept an email address as input and initiate the Asgardeo authentication flow.

**Acceptance Criteria:**
- User enters email address in the email input field
- System validates email format using RFC 5322 pattern (minimum: local@domain.extension)
- System displays validation error if email is empty or invalid
- User may correct and retry without penalty
- Upon valid email, system calls `POST /auth/initiate` with the email
- System transitions to "authenticating" state whilst the request is in flight
- System disables form inputs during in-flight request

**Error Handling:**
- Empty email → "Email address is required."
- Invalid format → "Please enter a valid email address."
- Network error → "Could not reach the server. Check your connection."
- Server error (5xx) → Display error message from server response

---

### FR-P1-002: PKCE Flow Initiation (BFF)
**Priority:** SHALL (must have)  
**Actor:** BFF `/auth/initiate` endpoint

The BFF SHALL initiate the Asgardeo PKCE authentication flow using the email as a login hint.

**Acceptance Criteria:**
- Endpoint receives `POST /auth/initiate` with `{ email: string }`
- System validates email is non-empty and trimmed
- System generates PKCE verifier (RFC 7636, 48 bytes base64url-encoded)
- System generates PKCE challenge using S256 method (SHA-256 of verifier)
- System calls Asgardeo `/oauth2/authorize` with:
  - `client_id`, `response_type=code`, `redirect_uri`, `scope`
  - `code_challenge`, `code_challenge_method=S256`
  - `response_mode=direct` (headless, no redirect)
  - `login_hint=email`
- System receives flowId and available authenticators from Asgardeo
- System stores in `req.session.authFlow`: `{ email, flowId, verifier, authenticators }`
- System returns `{ success: true, data: { flowId, authenticators } }` to client
- System SHALL NOT transmit PKCE verifier to client

**Error Handling:**
- Email validation fails → HTTP 400 `VALIDATION_ERROR`
- Asgardeo call fails → HTTP 502 `ASGARDEO_INITIATE_FAILED`
- Parse error on Asgardeo response → HTTP 502 `ASGARDEO_PARSE_ERROR`

---

### FR-P1-003: Password Prompt & Submission
**Priority:** SHALL (must have)  
**Actor:** End user

The system SHALL display a password input field after successful email validation and accept password input.

**Acceptance Criteria:**
- Upon successful `/auth/initiate` response, mobile app transitions to "password" step
- Email is displayed read-only: "Email verified: user@example.com"
- Password input field accepts secure text entry (masked characters)
- Password input includes a "show/hide" toggle
- User enters password (minimum 8 characters enforced client-side)
- User taps "Sign In" button
- System calls `POST /auth/submit` with `{ email, password }`
- System transitions to "authenticating" state
- System disables form inputs during in-flight request

**Validation:**
- Empty password → "Password is required."
- Password < 8 characters → "Password must be at least 8 characters."

**Error Handling:**
- Network error → "Could not reach the server. Check your connection."
- Invalid credentials → "Invalid email or password. Please try again."
- Session error → "Authentication session expired. Please start again."

---

### FR-P1-004: Credential Submission to Asgardeo
**Priority:** SHALL (must have)  
**Actor:** BFF `/auth/submit` endpoint

The BFF SHALL exchange the email and password for an authorization code via Asgardeo.

**Acceptance Criteria:**
- Endpoint receives `POST /auth/submit` with `{ email: string, password: string }`
- System validates email and password are non-empty
- System retrieves `req.session.authFlow` (must exist)
- System validates submitted email matches `session.authFlow.email` exactly
- System calls Asgardeo `/oauth2/authn` with:
  - `flowId`, `selectedAuthenticator`, `params: { username, password }`
- System receives `{ flowStatus: "SUCCESS_COMPLETED", authData: { code } }`
- System SHALL NOT log passwords
- System SHALL obfuscate email in logs (e.g., "saur***@yah***.com")

**Error Handling:**
- Missing email or password → HTTP 400 `VALIDATION_ERROR`
- No active `authFlow` → HTTP 400 `FLOW_NOT_INITIATED`
- Email mismatch → HTTP 400 `EMAIL_MISMATCH`
- Invalid credentials (flowStatus ≠ SUCCESS_COMPLETED) → HTTP 401 `INVALID_CREDENTIALS`
- Asgardeo failure → HTTP 502 `ASGARDEO_AUTHN_FAILED`

---

### FR-P1-005: OIDC Token Exchange
**Priority:** SHALL (must have)  
**Actor:** BFF (openid-client library)

The BFF SHALL exchange the authorization code for tokens using the PKCE verifier.

**Acceptance Criteria:**
- System uses openid-client library to call Asgardeo token endpoint
- System provides: `grant_type=authorization_code`, `code`, `code_verifier`, `redirect_uri`, `client_id`
- System receives: `{ access_token, id_token, expires_in }`
- System verifies ID token signature against Asgardeo's JWKS
- System extracts claims: `sub`, `email`, `given_name`, `family_name`, `crmId` (custom)
- System constructs `displayName` from given_name + family_name (fallback: email prefix)

**Error Handling:**
- Code invalid/expired → Asgardeo returns error; HTTP 502 `ASGARDEO_TOKEN_FAILED`
- Signature verification fails → HTTP 502 `TOKEN_VERIFICATION_FAILED`

---

### FR-P1-006: Session Establishment
**Priority:** SHALL (must have)  
**Actor:** BFF `/auth/submit` endpoint (post-token-exchange)

The BFF SHALL establish a secure, server-side session with the authenticated user.

**Acceptance Criteria:**
- System stores in `req.session.user`: `{ sub, email, displayName, crmId }`
- System stores in `req.session.tokens`: `{ accessToken, idToken, expiresAt }`
  - `expiresAt = Date.now() + 8 * 60 * 60 * 1000` (8 hours default)
- System deletes `req.session.authFlow` (no longer needed)
- System persists session to store via `session.save()`
- System sets `connect.sid` cookie:
  - `httpOnly: true`, `secure: true` (production), `sameSite: strict|lax` (based on env)
  - `maxAge: 28,800,000` ms (8 hours)
- System sets `id_token` cookie:
  - `httpOnly: true`, `secure: true` (production)
  - `maxAge: 28,800,000` ms (8 hours)
- System returns `{ success: true, data: { sub, email, displayName, crmId } }` to client

---

### FR-P1-007: Session Validation (GET /auth/session)
**Priority:** SHALL (must have)  
**Actor:** Mobile app (on startup and periodic checks)

The system SHALL provide a mechanism to validate and restore an existing session.

**Acceptance Criteria:**
- Mobile app calls `GET /auth/session` on app startup
- BFF checks `req.session.user` exists and session cookie is valid
- If session valid: return `{ success: true, data: { sub, email, displayName, crmId } }`
- If session absent/expired: return HTTP 401 `{ code: 'SESSION_EXPIRED', message: '...' }`
- Mobile app uses response to restore `AuthContext.state` to "authenticated"
- If 401, mobile app clears local state and navigates to login screen

**Use Cases:**
- App restarts (Splash screen calls GET /auth/session whilst boot animation displays)
- App returns to foreground (AuthContext listener checks session validity)
- Manual session validation (user taps "refresh" button, if implemented)

---

### FR-P1-008: Session Logout
**Priority:** SHALL (must have)  
**Actor:** End user (Home screen logout button)

The system SHALL cleanly destroy the session and revoke tokens.

**Acceptance Criteria:**
- User taps "Logout" button on Home screen
- Mobile app calls `POST /auth/logout`
- BFF requires valid session (`requireSession` middleware)
- BFF calls Asgardeo `POST /oauth2/revoke` with `access_token` (best-effort)
- BFF destroys session via `session.destroy()`
- BFF clears `connect.sid` and `id_token` cookies
- BFF returns HTTP 204 No Content
- Mobile app clears `AuthContext` state and navigates to Login screen

**Error Handling:**
- Revocation fails (server error) → log error, continue with session destruction (best-effort)
- Session not found → return HTTP 401 (user already logged out)

---

### FR-P1-009: Session Timeout & Inactivity
**Priority:** SHOULD (recommended)  
**Actor:** BFF session middleware

The system SHOULD expire sessions after a configurable period of inactivity.

**Acceptance Criteria:**
- Sessions are configured with `maxAge: 8 * 60 * 60 * 1000` (8 hours default)
- Session is automatically destroyed after this duration regardless of activity
- Mobile app detects session expiration on next `GET /auth/session` call (returns 401)
- User is prompted to re-authenticate

**Note:** Phase 1 uses fixed 8-hour timeout. Phase 2 will introduce 15–90 day configurable duration.

---

### FR-P1-010: Error Recovery & Back Navigation
**Priority:** SHOULD (recommended)  
**Actor:** End user (Back button on password step)

The system SHOULD allow users to recover from errors and navigate back to the email step.

**Acceptance Criteria:**
- On password step, "Back to email" link is visible below password input
- User can tap "Back to email" to return to email step
- Mobile app clears password field
- Mobile app clears any error messages
- Mobile app resets `stepType` to "email"
- User can re-enter email and retry

**Note:** Back button is disabled during "authenticating" state (in-flight request).

---

### FR-P1-011: Development Mode Debugging
**Priority:** MAY (optional)  
**Actor:** Developer (local development)

In development mode (`__DEV__`), the system MAY display debugging information.

**Acceptance Criteria:**
- When `__DEV__ === true`, a debug box appears at the bottom of the auth screen
- Debug box displays:
  - Current step: `email | password | authenticating`
  - Email prefix (obfuscated): `user***` or `(empty)`
  - Flow initiation status: `initiated | pending`
- Debug box is hidden in production builds

---

### FR-P1-012: GDPR Compliance - Data Handling
**Priority:** SHALL (must have)  
**Actor:** BFF (all operations)

The system SHALL handle personal data securely in accordance with GDPR.

**Acceptance Criteria:**
- Passwords are never logged or stored
- Emails are obfuscated in all log outputs (e.g., `saur***@yah***.com`)
- Tokens are stored server-side in session; never transmitted to client in response body
- Access token expiry is tracked; tokens are revoked on logout
- User data (email, displayName) is only retained in active session
- Session termination results in immediate data cleanup
- Data Processing Agreement with Asgardeo is signed

---

## Acceptance Test Scenarios

### Happy Path
1. User opens app → Splash screen displays
2. Splash checks session via GET /auth/session → 401 (no session)
3. Navigate to Login screen
4. User enters `user@example.com` → System validates → Calls POST /auth/initiate
5. Response received → Transitions to password step → Displays "Email verified: user@example.com"
6. User enters password → Calls POST /auth/submit
7. Response received → System establishes session → Navigates to Home screen
8. Home screen displays user's displayName and crmId profile data

### Session Restoration
1. App is running, user is on Home screen (authenticated)
2. User receives a call → App moves to background
3. User returns to app after 5 minutes → App returns to foreground
4. AuthContext listener triggers → Calls GET /auth/session
5. Session is valid → AuthContext state remains "authenticated"
6. User stays on Home screen, no re-authentication required

### Invalid Email
1. User enters `invalidemail` (no @ symbol)
2. System displays error: "Please enter a valid email address."
3. Input field remains focused
4. User corrects to `user@example.com` → Error clears → Continues

### Invalid Credentials
1. User enters valid email → Proceeds to password step
2. User enters incorrect password → Calls POST /auth/submit
3. Asgardeo returns `flowStatus` ≠ "SUCCESS_COMPLETED"
4. System returns HTTP 401 `INVALID_CREDENTIALS`
5. Mobile app displays error: "Invalid email or password. Please try again."
6. User taps "Back to email" → Returns to email step → Can retry with different email

### Network Failure During Email Validation
1. User enters valid email → Calls POST /auth/initiate
2. Network timeout (no response)
3. System catches error, displays: "Could not reach the server. Check your connection."
4. User can retry without losing input

### Session Logout
1. User on Home screen (authenticated)
2. User taps "Logout" button
3. Mobile app calls POST /auth/logout
4. BFF destroys session, clears cookies
5. Mobile app navigates to Login screen
6. Next GET /auth/session returns 401

---

## Traceability Matrix

| Requirement | Test Case | VISION Driver | ROADMAP Phase |
|-------------|-----------|---------------|----------------|
| FR-P1-001 | TC-P1-001, TC-P1-004 | Customer Experience | Phase 1 |
| FR-P1-002 | TC-P1-002 | Security (server-side verifier) | Phase 1 |
| FR-P1-003 | TC-P1-001 | Customer Experience | Phase 1 |
| FR-P1-004 | TC-P1-002 | Security (credential exchange) | Phase 1 |
| FR-P1-005 | TC-P1-002 | Security (token exchange) | Phase 1 |
| FR-P1-006 | TC-P1-003 | Security (session management) | Phase 1 |
| FR-P1-007 | TC-P1-005 | Reliability (session restoration) | Phase 1 |
| FR-P1-008 | TC-P1-006 | Security (logout) | Phase 1 |
| FR-P1-009 | TC-P1-007 | Security (session timeout) | Phase 1 |
| FR-P1-010 | TC-P1-004 | UX (error recovery) | Phase 1 |
| FR-P1-011 | TC-P1-008 | Developer Experience | Phase 1 |
| FR-P1-012 | TC-P1-009 | Compliance (GDPR) | Phase 1 |

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Complete (Phase 1 delivered)
