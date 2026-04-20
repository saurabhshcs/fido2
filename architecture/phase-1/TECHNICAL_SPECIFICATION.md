# Phase 1: Technical Specification
## Email + Password Authentication Architecture

---

## System Architecture Overview

The Phase 1 authentication system implements a secure, standards-compliant OAuth 2.0 PKCE flow using WSO2 Asgardeo as the identity provider. The architecture adheres to the Backend-for-Frontend (BFF) pattern, ensuring cryptographic secrets (PKCE verifier, tokens) remain server-side.

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      React Native App (iOS / Android)       │
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐       │
│  │ SplashScreen │  │ LoginScreen  │  │ HomeScreen   │       │
│  │ (Session     │  │ (Email +     │  │ (Dashboard   │       │
│  │  Check)      │  │  Password)   │  │  / Logout)   │       │
│  └──────────────┘  └──────────────┘  └──────────────┘       │
│         │                  │                  │              │
│         └──────────────────┴──────────────────┘              │
│                       │                                       │
│                   AuthContext                                │
│               (State Machine, Redux-like)                    │
│                                                               │
│         ┌─────────────────────────────────┐                  │
│         │   authApi (HTTP client layer)   │                  │
│         │                                 │                  │
│         │  - initiateAuthFlow()           │                  │
│         │  - submitCredentialsToFlow()    │                  │
│         │  - getSession()                 │                  │
│         │  - logout()                     │                  │
│         │                                 │                  │
│         │  Credentials: 'include'         │                  │
│         │  (auto-replay session cookie)   │                  │
│         └──────────────┬──────────────────┘                  │
│                        │                                      │
└────────────────────────┼──────────────────────────────────────┘
                         │
                  HTTPS / TLS 1.3+
                         │
┌────────────────────────┼──────────────────────────────────────┐
│                        ▼                                       │
│  ┌──────────────────────────────────────────────────────┐    │
│  │        BFF (Express.js, Node.js 18+)                │    │
│  │                                                      │    │
│  │  ┌─────────────────────────────────────────────┐   │    │
│  │  │  Middleware Stack                          │   │    │
│  │  │  ┌────────────────────────────────────────┐│   │    │
│  │  │  │ helmet() — HTTP security headers      ││   │    │
│  │  │  │ cors() — CORS + credentials           ││   │    │
│  │  │  │ express.json()                        ││   │    │
│  │  │  │ sessionMiddleware (express-session)   ││   │    │
│  │  │  │   ├─ Store: in-memory (Phase 1)       ││   │    │
│  │  │  │   ├─ Cookie: httpOnly, secure, samesite││  │    │
│  │  │  │   └─ Data: user, tokens, authFlow    ││   │    │
│  │  │  │ errorHandler                         ││   │    │
│  │  │  └────────────────────────────────────────┘│   │    │
│  │  └─────────────────────────────────────────────┘   │    │
│  │                                                      │    │
│  │  ┌─────────────────────────────────────────────┐   │    │
│  │  │  Routes (routes/auth.ts)                   │   │    │
│  │  │                                             │   │    │
│  │  │  POST /auth/initiate                       │   │    │
│  │  │   ├─ Input: { email }                      │   │    │
│  │  │   ├─ Generate PKCE: verifier + challenge  │   │    │
│  │  │   ├─ Call Asgardeo /authorize              │   │    │
│  │  │   ├─ Store: session.authFlow               │   │    │
│  │  │   └─ Output: { flowId, authenticators }   │   │    │
│  │  │                                             │   │    │
│  │  │  POST /auth/submit                        │   │    │
│  │  │   ├─ Input: { email, password }           │   │    │
│  │  │   ├─ Validate: email matches authFlow     │   │    │
│  │  │   ├─ Call Asgardeo /authn                 │   │    │
│  │  │   ├─ Token exchange via openid-client     │   │    │
│  │  │   ├─ Verify JWT signature                 │   │    │
│  │  │   ├─ Store: session.user, session.tokens  │   │    │
│  │  │   └─ Output: { sub, email, displayName,   │   │    │
│  │  │            crmId }                         │   │    │
│  │  │                                             │   │    │
│  │  │  GET /auth/session                        │   │    │
│  │  │   ├─ requireSession middleware check       │   │    │
│  │  │   └─ Output: user profile or 401          │   │    │
│  │  │                                             │   │    │
│  │  │  POST /auth/logout                        │   │    │
│  │  │   ├─ Call Asgardeo /oauth2/revoke         │   │    │
│  │  │   ├─ Destroy session                      │   │    │
│  │  │   └─ Clear cookies                        │   │    │
│  │  │                                             │   │    │
│  │  └─────────────────────────────────────────────┘   │    │
│  │                                                      │    │
│  │  ┌─────────────────────────────────────────────┐   │    │
│  │  │  Services (services/asgardeo.ts)           │   │    │
│  │  │                                             │   │    │
│  │  │  initiateAuthFlow(email)                   │   │    │
│  │  │   └─ Call Asgardeo /oauth2/authorize       │   │    │
│  │  │                                             │   │    │
│  │  │  submitCredentials(flowId, email, pwd)    │   │    │
│  │  │   └─ Call Asgardeo /oauth2/authn           │   │    │
│  │  │                                             │   │    │
│  │  │  exchangeCodeForSession(code, verifier)   │   │    │
│  │  │   ├─ Call Asgardeo token endpoint          │   │    │
│  │  │   ├─ Verify JWT signature                  │   │    │
│  │  │   └─ Extract claims                        │   │    │
│  │  │                                             │   │    │
│  │  │  revokeToken(accessToken)                 │   │    │
│  │  │   └─ Call Asgardeo /oauth2/revoke          │   │    │
│  │  │                                             │   │    │
│  │  └─────────────────────────────────────────────┘   │    │
│  │                                                      │    │
│  │  Session Store: Express-session (in-memory)        │    │
│  │   ├─ Production Phase 2: migrate to Redis         │    │
│  │   ├─ Data: { user, tokens, authFlow }             │    │
│  │   └─ Destroyed on logout / expiry                 │    │
│  │                                                      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
└───────────────────────────┬────────────────────────────────────┘
                            │
                     HTTPS / TLS 1.3+
                            │
        ┌───────────────────┴───────────────────┐
        │                                       │
        ▼                                       ▼
   ┌──────────────────┐              ┌──────────────────┐
   │  WSO2 Asgardeo   │              │  OIDC Issuer     │
   │  (SaaS)          │              │  (JWKS, Token    │
   │                  │              │   Endpoint,      │
   │  • /authorize    │              │   Revocation)    │
   │  • /authn        │              └──────────────────┘
   │  • /token        │
   │  • /revoke       │
   │  • /.well-known  │
   │    /jwks         │
   └──────────────────┘
```

---

## Session Management

### Session Data Schema

```typescript
// express-session.SessionData augmentation
interface SessionData {
  user?: {
    sub: string;                    // OpenID Connect subject claim (unique ID)
    email: string;                  // User email from ID token
    displayName: string;            // Full name (given_name + family_name or email prefix)
    crmId: string | null;          // Custom claim (internal CRM ID)
  };
  
  tokens?: {
    accessToken: string;            // OAuth 2.0 access token (for API calls)
    idToken: string;                // OpenID Connect ID token (JWT with user info)
    expiresAt: number;              // Absolute expiry timestamp (milliseconds)
  };
  
  authFlow?: {
    email: string;                  // Email entered in step 1
    flowId: string;                 // Asgardeo flow identifier
    verifier: string;               // PKCE verifier (server-side only, never to client)
    authenticators: Authenticator[];// Available auth methods for this flow
  };

  // Phase 2 extension fields (FIDO2 biometric — see ADR-004, ADR-006)
  trustTier?: 1 | 2;               // 1 = PKCE password, 2 = FIDO2 biometric (ADR-006)
  authMethod?: 'pkce' | 'fido2';  // Auth method used to create this session
  deviceFingerprint?: string;      // SHA256(OS+Model+AppVersion+DeviceID) for device binding
  fido2SignCount?: number;         // Monotonic counter for credential cloning detection (ADR-004)
  createdAt?: number;              // Session creation timestamp (ms)
  expiresAt?: number;              // Absolute expiry (ms); drives cookie maxAge
}
```

### Cookie Configuration

**Session Cookie (connect.sid)**
```
Name:         connect.sid
Value:        Express-session generated ID
HttpOnly:     true             (JavaScript cannot access)
Secure:       false (dev), true (production)
SameSite:     lax (dev), strict (production)
MaxAge:       28,800,000 ms (8 hours)
Path:         /
Domain:       (not set, uses request origin)
```

**ID Token Cookie**
```
Name:         id_token
Value:        Asgardeo JWT ID token
HttpOnly:     true
Secure:       false (dev), true (production)
SameSite:     lax (dev), strict (production)
MaxAge:       28,800,000 ms (8 hours)
Path:         /
```

**Rationale:**
- `HttpOnly`: Prevents XSS attacks from accessing tokens
- `Secure`: Prevents transmission over plaintext HTTP
- `SameSite`: Prevents CSRF attacks on authenticated requests

### Session Lifetime

```
Time 0: POST /auth/submit (login) → Session created
        expiresAt = Date.now() + 8 hours

Time T (0 < T < 8h): GET /auth/session → Session valid, user authenticated

Time 8h: Session expires (cookie maxAge reached)
         Next GET /auth/session → 401 SESSION_EXPIRED
         Mobile app → Dispatch LOGOUT_SUCCESS → Navigate to Login
```

**Note:** Phase 1 uses a fixed 8-hour timeout. Phase 2 introduces configurable 15–90 day sessions via the `SESSION_DURATION_DAYS` environment variable (see ADR-006). FIDO2 biometric sessions (trustTier: 2) receive a maximum of 90 days regardless of configuration.

---

## PKCE Flow Details

### PKCE (RFC 7636) Implementation

```
Verifier Generation:
  verifier = base64url(randomBytes(48))
  // Example: "E9Mz3t9YVm2QVf6fmR9T3q7VmZ5bH2J4kL6oN8sP1qR2t"
  // (64 characters, 48 bytes entropy)

Challenge Generation:
  challenge = base64url(SHA256(verifier))
  // Cannot reverse back to verifier (one-way hash)

Authorization Request:
  POST /authorize HTTP/1.1
  {
    client_id: "...",
    response_type: "code",
    redirect_uri: "...",
    scope: "openid email profile",
    code_challenge: challenge,
    code_challenge_method: "S256",
    response_mode: "direct",
    login_hint: email
  }

Authorization Response:
  {
    flowId: "...",
    nextStep: {
      stepType: "BASIC_AUTH",
      authenticators: [...]
    }
  }

Token Exchange Request:
  POST /token HTTP/1.1
  {
    grant_type: "authorization_code",
    code: "...",
    code_verifier: verifier,          // ← Must match SHA256(verifier) = challenge
    client_id: "...",
    redirect_uri: "..."
  }

Asgardeo Verification:
  If SHA256(verifier) ≠ challenge → Reject (token exchange fails)
  If matching → Issue tokens
```

**Security Guarantee:** Even if the authorization code is intercepted, the attacker cannot exchange it for tokens without the verifier. The verifier was never transmitted over the network.

---

## Error Handling

### BFF Error Response Format

```typescript
interface ErrorResponse {
  success: false;
  error?: {
    code: string;              // Machine-readable error code
    message: string;           // Human-readable error message
    statusCode: number;        // HTTP status code
  };
}
```

### HTTP Status Codes

| Code | Scenario | BFF Handling |
|------|----------|--------------|
| 200 | Successful request | Return success response + payload |
| 204 | Logout successful | Return empty body, no content |
| 400 | Validation error (email, password) | Respond with VALIDATION_ERROR |
| 400 | Email mismatch (tampering attempt) | Respond with EMAIL_MISMATCH |
| 401 | Session invalid/expired | Respond with SESSION_EXPIRED |
| 401 | Invalid credentials | Respond with INVALID_CREDENTIALS |
| 401 | No active authFlow | Respond with FLOW_NOT_INITIATED |
| 502 | Asgardeo service error | Respond with ASGARDEO_* error code |
| 500 | Unhandled exception | Respond with INTERNAL_ERROR |

---

## Security Controls

### Transport Security
- All communications via HTTPS (TLS 1.3+, per FIDO2.1 transport binding requirements)
- HSTS header enforced (production): `max-age=31536000; includeSubDomains`
- No credentials over HTTP
- Certificate pinning enforced in mobile app from Phase 2A (see FR-2A-004)

### Credential Protection
- Passwords never logged
- Tokens stored server-side only
- Tokens never in response body
- Email obfuscated in logs (saur***@yah***.com)

### Session Security
- HttpOnly cookies prevent JavaScript access
- Secure flag prevents transmission over HTTP
- SameSite attribute prevents CSRF
- PKCE verifier never exposed to client

### OIDC Compliance
- JWT signature verified against Asgardeo JWKS
- Token expiry checked
- Issuer claim validated

---

## Performance Targets

| Metric | Target | Measurement |
|--------|--------|-------------|
| Auth flow latency (95th percentile) | < 3 seconds | BFF response time (excluding client network) |
| Session restoration latency | < 500 ms | GET /auth/session end-to-end |
| Token exchange | < 1 second | openid-client grant() call |
| Email validation | < 100 ms | Local validation on mobile |
| Password validation | < 100 ms | Local validation on mobile |

---

## Scalability & Limits

### Concurrent Sessions
- Phase 1 (in-memory): ~1000 concurrent sessions per BFF instance
- Phase 2 (Redis): ~100,000+ concurrent sessions per Redis node

### Request Rate
- No rate limiting in Phase 1
- Phase 2A introduces rate limiting: 5 attempts per 15-minute window per IP/email

---

## Deployment Considerations

### Environment Variables Required
- `SESSION_SECRET`: Express-session signing key (strong random string, >32 chars)
- `ASGARDEO_BASE_URL`: Asgardeo tenant URL
- `ASGARDEO_CLIENT_ID`: OAuth2 client ID
- `ASGARDEO_REDIRECT_URI`: Registered redirect URI (not actually redirected to in headless flow)
- `ASGARDEO_SCOPES`: Requested OAuth scopes (e.g., "openid email profile")
- `CORS_ORIGIN`: Mobile app origin (e.g., http://localhost:8081)

### Database / Persistence
- **Phase 1:** None (in-memory session store, sessions lost on restart)
- **Phase 2:** Redis for distributed session store

### External Dependencies
- WSO2 Asgardeo (SaaS)
- openid-client library (npm, pre-installed)
- Express.js (npm, pre-installed)

---

## Monitoring & Observability

### Metrics to Track
- Auth success rate (%)
- Auth latency (p50, p95, p99)
- Session active count
- Session error rate by error code
- Asgardeo API call latency
- Session creation/destruction rate

### Logs to Monitor
- All auth endpoints (method, path, status, latency)
- Errors (code, message, stack trace)
- Security events (email mismatch, session tampering)
- Asgardeo API calls (request, response, latency)

---

## Security Mitigations (RISK_ANALYSIS.md Cross-Reference)

| Risk ID | Risk | Mitigation in This Spec |
|---------|------|-------------------------|
| RISK-001 | ROPC→PKCE race condition | BFF gates on `auth.pkce.enabled` flag; PKCE flow is default |
| RISK-005 | Auth code interception | PKCE S256 challenge: attacker cannot exchange code without verifier |
| RISK-006 | Token exposure in transit | Tokens stored server-side in session; HttpOnly cookies only |
| RISK-007 | Device fingerprint mismatch | Phase 2A: SHA256 device binding enforced (FR-2A-003) |
| RISK-012 | Session fixation | crypto.randomUUID() for session ID; session regenerated post-auth |

See [RISK_ANALYSIS.md](../migration/RISK_ANALYSIS.md) for full risk register.

---

**Document Version:** 1.1  
**Last Updated:** 2026-04-20  
**Status:** Complete (Phase 1 delivered); updated to align with ADR-002, ADR-004, ADR-006
