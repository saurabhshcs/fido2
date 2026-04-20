# Phase 1: API Specification
## REST Endpoints & Contracts

---

## Endpoint Summary

| Method | Path | Auth Required | Purpose | Status |
|--------|------|---------------|---------|--------|
| POST | `/auth/initiate` | No | Begin PKCE flow with email | Implemented ✅ |
| POST | `/auth/submit` | Session (authFlow) | Submit credentials, exchange for tokens | Implemented ✅ |
| GET | `/auth/session` | Session (user) | Restore session on app boot | Implemented ✅ |
| POST | `/auth/logout` | Session (user) | Destroy session, revoke tokens | Implemented ✅ |
| GET | `/health` | No | Service health check | Implemented ✅ |

---

## Endpoint Details

### POST /auth/initiate
**Purpose:** Initiate the Asgardeo PKCE authentication flow with an email address.

**Request**
```
POST /auth/initiate HTTP/1.1
Content-Type: application/json

{
  "email": "user@example.com"
}
```

**Request Parameters**
| Parameter | Type | Required | Format | Constraints |
|-----------|------|----------|--------|-------------|
| email | string | Yes | RFC 5322 | Non-empty, valid email format |

**Response (Success: 200 OK)**
```json
{
  "success": true,
  "data": {
    "flowId": "550e8400-e29b-41d4-a716-446655440000",
    "authenticators": [
      {
        "authenticatorId": "QmFzaWNBdXRoZW50aWNhdG9y",
        "displayName": "Username/Password"
      }
    ]
  }
}
```

**Response (Error: 400 Validation Error)**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "email is required",
    "statusCode": 400
  }
}
```

**Response (Error: 502 Asgardeo Failure)**
```json
{
  "success": false,
  "error": {
    "code": "ASGARDEO_INITIATE_FAILED",
    "message": "Failed to reach Asgardeo authorization endpoint",
    "statusCode": 502
  }
}
```

**Server-Side Effects**
- Generates PKCE verifier (48 bytes, base64url-encoded)
- Generates PKCE challenge (SHA-256 of verifier)
- Calls Asgardeo `/oauth2/authorize` endpoint
- Stores `{ email, flowId, verifier, authenticators }` in `req.session.authFlow`
- Persists session to store
- Sets session cookie `connect.sid` (HttpOnly, Secure, SameSite)

**Error Codes**
| Code | HTTP | Trigger |
|------|------|---------|
| VALIDATION_ERROR | 400 | email is empty or invalid format |
| ASGARDEO_INITIATE_FAILED | 502 | Asgardeo API call failed or returned error |
| ASGARDEO_PARSE_ERROR | 502 | Asgardeo response is not valid JSON |

---

### POST /auth/submit
**Purpose:** Submit email + password credentials to complete the authentication flow and obtain tokens.

**Request**
```
POST /auth/submit HTTP/1.1
Content-Type: application/json
Cookie: connect.sid=<session-id>

{
  "email": "user@example.com",
  "password": "MyPassword123"
}
```

**Request Parameters**
| Parameter | Type | Required | Constraints |
|-----------|------|----------|-------------|
| email | string | Yes | Must match email from `/auth/initiate` |
| password | string | Yes | At least 1 character (validated server-side by Asgardeo) |

**Response (Success: 200 OK)**
```json
{
  "success": true,
  "data": {
    "sub": "550e8400-e29b-41d4-a716-446655440000",
    "email": "user@example.com",
    "displayName": "John Doe",
    "crmId": "CRM-12345"
  }
}
```

**Response Headers (Success)**
```
Set-Cookie: connect.sid=<new-session-id>; HttpOnly; Secure; SameSite=Strict; Max-Age=28800
Set-Cookie: id_token=<jwt>; HttpOnly; Secure; SameSite=Strict; Max-Age=28800
```

**Phase 2 Note:** `Max-Age` becomes `SESSION_DURATION_DAYS × 86400` (default 15 days = 1,296,000 seconds). Cookie name changes to `asg-session` in Phase 2 to avoid fingerprinting via the default `connect.sid` name. See ADR-003 and ADR-006.

**Response (Error: 401 Invalid Credentials)**
```json
{
  "success": false,
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Invalid email or password",
    "statusCode": 401
  }
}
```

**Response (Error: 400 Email Mismatch)**
```json
{
  "success": false,
  "error": {
    "code": "EMAIL_MISMATCH",
    "message": "Email does not match initiated flow",
    "statusCode": 400
  }
}
```

**Server-Side Effects**
- Validates email matches `req.session.authFlow.email`
- Calls Asgardeo `/oauth2/authn` with credentials
- Exchanges authorization code for tokens via OIDC token endpoint
- Verifies JWT ID token signature
- Extracts user claims: `sub`, `email`, `given_name`, `family_name`, `crmId`
- Stores `{ sub, email, displayName, crmId }` in `req.session.user`
- Stores `{ accessToken, idToken, expiresAt }` in `req.session.tokens`
- Deletes `req.session.authFlow` (no longer needed)
- Sets `id_token` cookie (HttpOnly, Secure, SameSite, 8-hour expiry)
- Persists session

**Error Codes**
| Code | HTTP | Trigger |
|------|------|---------|
| VALIDATION_ERROR | 400 | email or password missing from body |
| FLOW_NOT_INITIATED | 400 | `req.session.authFlow` does not exist |
| EMAIL_MISMATCH | 400 | Submitted email ≠ `session.authFlow.email` |
| INVALID_CREDENTIALS | 401 | Asgardeo authn returns `flowStatus` ≠ "SUCCESS_COMPLETED" |
| ASGARDEO_AUTHN_FAILED | 502 | Asgardeo `/authn` call failed |
| ASGARDEO_NO_CODE | 502 | Auth code missing from Asgardeo response |
| TOKEN_VERIFICATION_FAILED | 502 | JWT signature verification failed |

---

### GET /auth/session
**Purpose:** Retrieve the current authenticated user's profile; used for session restoration on app boot.

**Request**
```
GET /auth/session HTTP/1.1
Cookie: connect.sid=<session-id>
```

**Query Parameters**
None

**Response (Success: 200 OK)**
```json
{
  "success": true,
  "data": {
    "sub": "550e8400-e29b-41d4-a716-446655440000",
    "email": "user@example.com",
    "displayName": "John Doe",
    "crmId": "CRM-12345"
  }
}
```

**Response (Error: 401 Unauthenticated)**
```json
{
  "success": false,
  "error": {
    "code": "SESSION_EXPIRED",
    "message": "Not authenticated",
    "statusCode": 401
  }
}
```

**Server-Side Effects**
- Middleware `requireSession` checks `req.session.user` exists
- If absent or session cookie expired: return 401
- If present: return user profile from session

**Use Cases**
- SplashScreen calls on app startup to restore session
- AuthContext calls on foreground transition to validate session still active
- Manual refresh (if user taps "Check Session" button)

---

### POST /auth/logout
**Purpose:** Destroy the user's session and revoke tokens.

**Request**
```
POST /auth/logout HTTP/1.1
Cookie: connect.sid=<session-id>
```

**Request Body**
None

**Response (Success: 204 No Content)**
```
HTTP/1.1 204 No Content
Set-Cookie: connect.sid=; Max-Age=0
Set-Cookie: id_token=; Max-Age=0
```

**Response (Error: 401 Unauthenticated)**
```json
{
  "success": false,
  "error": {
    "code": "SESSION_EXPIRED",
    "message": "Not authenticated",
    "statusCode": 401
  }
}
```

**Server-Side Effects**
- Middleware `requireSession` checks authentication
- If authenticated:
  - Calls Asgardeo `POST /oauth2/revoke` with access token (best-effort, errors ignored)
  - Destroys session via `session.destroy()`
  - Clears `connect.sid` cookie
  - Clears `id_token` cookie
  - Returns 204 No Content
- If not authenticated: returns 401

**Note:** Token revocation is best-effort. Logout always succeeds even if revocation fails.

---

### GET /health
**Purpose:** Health check endpoint for load balancers and monitoring.

**Request**
```
GET /health HTTP/1.1
```

**Response (Success: 200 OK)**
```json
{
  "ok": true
}
```

**Server-Side Effects**
None

---

## Common Response Envelope

All authentication endpoints wrap responses in:
```typescript
interface AsgardeoAuthResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    statusCode: number;
  };
}
```

---

## HTTP Status Code Reference

| Code | Meaning | When Used |
|------|---------|-----------|
| 200 | OK | Successful request with payload |
| 204 | No Content | Successful request with no response body (logout) |
| 400 | Bad Request | Validation error, email mismatch, flow not initiated |
| 401 | Unauthorized | Invalid credentials, session expired, not authenticated |
| 502 | Bad Gateway | Upstream service (Asgardeo) failure |
| 500 | Internal Server Error | Unhandled exception in BFF |

---

## Security Headers (All Endpoints)

The following HTTP security headers are applied to all responses:

| Header | Value | Purpose |
|--------|-------|---------|
| Strict-Transport-Security | max-age=31536000 | Enforce HTTPS |
| X-Content-Type-Options | nosniff | Prevent MIME type sniffing |
| X-Frame-Options | DENY | Prevent clickjacking |
| X-XSS-Protection | 1; mode=block | XSS protection (legacy) |
| Content-Security-Policy | default-src 'self' | Restrict resource loading |
| Referrer-Policy | strict-origin-when-cross-origin | Control referrer leakage |

---

## Rate Limiting (Phase 2A)

**Note:** Phase 1 has no rate limiting. Phase 2A introduces:
- 5 failed attempts per 15 minutes per IP
- 5 failed attempts per 15 minutes per email
- Returns HTTP 429 (Too Many Requests) when limit exceeded
- Response includes `Retry-After` header
- Rate limiting applies to both PKCE endpoints (`/auth/initiate`, `/auth/submit`) and FIDO2 endpoints (`/auth/fido2/finish-assertion`) — see FR-2A-001

---

## CORS Policy

**Allowed Origin:** Configured via `CORS_ORIGIN` environment variable (default: `http://localhost:8081`)
**Allowed Methods:** POST, GET
**Allowed Headers:** Content-Type, Accept
**Credentials:** true (cookies included in cross-origin requests)

---

## Request Examples

### Example 1: Successful Authentication Flow

**Step 1: Initiate**
```bash
curl -X POST http://localhost:3001/auth/initiate \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com"}'
```

Response:
```json
{
  "success": true,
  "data": {
    "flowId": "550e8400-e29b-41d4-a716-446655440000",
    "authenticators": [{"authenticatorId": "QmFz...", "displayName": "Username/Password"}]
  }
}
```

**Step 2: Submit**
```bash
curl -X POST http://localhost:3001/auth/submit \
  -H "Content-Type: application/json" \
  -H "Cookie: connect.sid=<session-id>" \
  -d '{"email":"user@example.com","password":"MyPassword123"}'
```

Response:
```json
{
  "success": true,
  "data": {
    "sub": "550e8400-...",
    "email": "user@example.com",
    "displayName": "John Doe",
    "crmId": "CRM-12345"
  }
}
```

### Example 2: Session Validation
```bash
curl -X GET http://localhost:3001/auth/session \
  -H "Cookie: connect.sid=<session-id>"
```

Response:
```json
{
  "success": true,
  "data": {
    "sub": "550e8400-...",
    "email": "user@example.com",
    "displayName": "John Doe",
    "crmId": "CRM-12345"
  }
}
```

---

**Document Version:** 1.1  
**Last Updated:** 2026-04-20  
**Status:** Complete (Phase 1 delivered); updated with Phase 2 session cookie notes (ADR-003, ADR-006)
