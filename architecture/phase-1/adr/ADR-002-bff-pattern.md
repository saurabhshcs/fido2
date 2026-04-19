# ADR-002: Backend-for-Frontend (BFF) Pattern

**Status:** Accepted  
**Date:** 2026-04-19  
**Authors:** Architecture Team  
**Decision Drivers:** Security, session management, operational simplicity  

---

## Context

The mobile app requires secure authentication with server-side session management. Three architectural patterns were evaluated:

### Option A: Direct OIDC from Mobile
- Mobile app imports OIDC library (openid-client), calls Asgardeo directly
- **Pros:** Minimal backend, fewer network hops
- **Cons:** Mobile app handles sensitive PKCE verifier, tokens stored on device (insecure), complex OIDC logic on mobile, session management on client (complex)

### Option B: Backend-for-Frontend (BFF) Pattern (Selected)
- Mobile app calls lightweight BFF endpoints
- BFF handles OIDC complexity, token exchange, session management
- BFF is the only service that talks to Asgardeo
- Mobile app never handles tokens or PKCE verifier
- **Pros:** Secure, simple mobile app, centralized session management, operational flexibility
- **Cons:** Additional backend service to operate

### Option C: API Gateway Pattern
- Common API gateway (Kong, AWS API Gateway) sits in front of all services
- Gateway handles OIDC, rate limiting, etc.
- **Pros:** Reusable across services
- **Cons:** Overengineered for single mobile app, overkill in Phase 1

---

## Decision

**We SHALL implement Option B: Backend-for-Frontend (BFF) Pattern.**

A lightweight Express.js backend SHALL be the sole orchestrator of all OIDC communication with Asgardeo. The mobile app SHALL communicate only with the BFF (not directly with Asgardeo). The BFF SHALL manage PKCE, tokens, and sessions server-side.

---

## Rationale

### Security Through Isolation
- Mobile app has zero access to PKCE verifier, access tokens, or ID tokens
- Tokens stored in BFF session (server-side), protected by HttpOnly cookies
- If mobile app is compromised (code injection), attacker cannot access credentials
- Single point of control for security policies (rate limiting, MFA, fraud detection)

### Operational Simplicity
- **Session management:** BFF owns session lifecycle (creation, expiry, invalidation)
- **Token refresh:** BFF handles token refresh without mobile app involvement (Phase 2 enhancement)
- **Policy updates:** New security policies (rate limiting, device fingerprinting) deployed to BFF without mobile app release
- **Monitoring:** All auth events logged server-side, centralized audit trail

### Mobile App Simplicity
- Mobile app knows nothing about OIDC, PKCE, or JWT
- Mobile app makes simple HTTP calls (`POST /auth/initiate`, `POST /auth/submit`)
- No external OIDC library required (smaller app bundle)
- Easier to test (mock BFF endpoints vs mocking OIDC library behavior)

### Future Extensibility
- **Phase 2:** Add `/auth/fido2/*` endpoints for biometric authentication
- **Phase 2A:** Transparent rate limiting, device binding at BFF layer (zero mobile app changes)
- **Phase 2B:** Adaptive MFA routing, behavioral analytics at BFF layer
- **Multi-platform:** Web app, CLI, or other clients can reuse same BFF

---

## Architecture Diagram

```
┌─────────────────────────────────────┐
│   React Native App (iOS/Android)    │
│                                     │
│  - Minimal auth logic               │
│  - Calls BFF endpoints              │
│  - No token handling                │
│  Phase 1: POST /auth/{initiate,..}  │
│  Phase 2: POST /auth/fido2/{..}     │
└──────────┬──────────────────────────┘
           │
      HTTPS / TLS 1.3+
      (Session cookie)
           │
┌──────────▼──────────────────────┐
│   BFF (Express.js)              │
│                                 │
│  - Session management           │
│  - OIDC orchestration           │
│  - PKCE flow handling           │
│  - WebAuthn / FIDO2 handling    │
│  - Token storage                │
│  - Feature flag evaluation      │
│  - Security policies            │
│  Routes (Phase 1):              │
│    POST /auth/initiate          │
│    POST /auth/submit            │
│    POST /auth/login             │
│    POST /auth/logout            │
│    GET /auth/session            │
│  Routes (Phase 2):              │
│    GET /auth/fido2/start-reg    │
│    POST /auth/fido2/finish-reg  │
│    GET /auth/fido2/start-auth   │
│    POST /auth/fido2/finish-auth │
└──────────┬──────────────────────┘
           │
      HTTPS / TLS 1.3+
      (OAuth 2.0 + FIDO2.1)
           │
┌──────────▼──────────────────────────┐
│  WSO2 Asgardeo (OIDC + FIDO2 SaaS) │
│                                     │
│  Phase 1 Endpoints:                 │
│    POST /oauth2/authn               │
│    POST /oauth2/token               │
│    POST /oauth2/revoke              │
│    GET /.well-known/jwks            │
│                                     │
│  Phase 2 Endpoints:                 │
│    GET /api/users/v2/me/webauthn/..─
│    POST /api/users/v2/me/webauthn/..
└─────────────────────────────────────┘
```

---

## Consequences

### Positive
1. **Maximum Security:** Tokens never leave server, mobile app is credential-free
2. **Operational Agility:** Security policies deployed server-side without app updates
3. **Centralized Audit Trail:** All auth events logged server-side
4. **Simplified Mobile Development:** No OIDC library complexity in mobile app
5. **Multi-Platform Support:** Web, CLI, other clients can reuse same BFF

### Negative
1. **Additional Backend Service:** Requires Node.js/Express.js infrastructure
2. **Session State:** BFF maintains session store (in-memory Phase 1, Redis Phase 2)
3. **Operational Overhead:** BFF deployment, monitoring, scaling (small but real)
4. **Latency:** Extra network hop from mobile to BFF to Asgardeo (measured impact: ~100-200ms)

---

## Feature Flag Integration

The BFF SHALL evaluate server-side feature flags at the entry point (middleware layer) before routing to any auth handler. This enables:

**Flag Types:**
- **Country Gates** (`auth.migration.country.{cc}`): Enable/disable PKCE for a specific country
- **Rollout Percentage** (`auth.migration.segment.{cc}`): Route N% of users to PKCE; rest to ROPC
- **Kill Switches** (`auth.pkce.killswitch`, `auth.fido2.killswitch`): Emergency revert to ROPC or fallback
- **FIDO2 Gate** (`auth.fido2.enabled`): Global gate for Phase 2 biometric flows

**Implementation Pattern (BFF Entry Middleware):**
```typescript
async function flagEvaluationMiddleware(req, res, next) {
  const { country } = extractCountryFromRequest(req);
  const countryEnabled = await flags.get(`auth.migration.country.${country}`);
  
  if (!countryEnabled) return handleROPC(req, res);
  
  const segment = await flags.get(`auth.migration.segment.${country}`);
  const userSegment = hash(req.user?.id) % 100;
  if (userSegment >= segment) return handleROPC(req, res);
  
  // New auth stack enabled
  req.authMode = 'pkce'; // or 'fido2' if that flag enabled
  next();
}
```

**Flag Storage & Evaluation:** Redis (Phase 2A) with in-memory cache (30s TTL). See FEATURE_FLAG_STRATEGY.md for detailed flag taxonomy, governance, and lifecycle.

---

## Asgardeo Direct API Endpoints

**Phase 1 (PKCE) — BFF calls these Asgardeo endpoints:**

| Method | Endpoint | Purpose | Authentication |
|--------|----------|---------|-----------------|
| `POST` | `/oauth2/authn` | Authenticate with email + password (custom credentials flow) | None (public endpoint) |
| `POST` | `/oauth2/token` | Exchange authorization code for tokens (PKCE) | Client ID + PKCE verifier |
| `POST` | `/oauth2/revoke` | Revoke access token (logout) | Bearer token |
| `GET` | `/.well-known/jwks` | Fetch JSON Web Key Set (for ID token verification) | None (public) |
| `GET` | `/.well-known/openid-configuration` | Fetch OIDC metadata (issuer, endpoints, algorithms) | None (public) |

**Phase 2 (FIDO2) — BFF calls these Asgardeo endpoints:**

| Method | Endpoint | Purpose | Authentication |
|--------|----------|---------|-----------------|
| `POST` | `/api/users/v2/me/webauthn/start-registration` | Get attestation challenge | Bearer token (access_token) |
| `POST` | `/api/users/v2/me/webauthn/finish-registration` | Submit attestation response, register credential | Bearer token |
| `POST` | `/api/users/v2/me/webauthn/start-assertion` | Get assertion challenge for login | Bearer token |
| `POST` | `/api/users/v2/me/webauthn/finish-assertion` | Submit assertion response, verify & create session | Bearer token |

**Transport Security:** All BFF-Asgardeo calls SHALL use TLS 1.3+ with certificate pinning (Phase 2A).

---

## Comparison: Direct OIDC vs BFF

| Aspect | Direct OIDC | BFF (Selected) |
|--------|-------------|---|
| Security | ❌ Tokens on device | ✅ Tokens server-side |
| Mobile App Complexity | ❌ High (OIDC library) | ✅ Low (simple HTTP) |
| Token Refresh | ❌ Client-side | ✅ Server-side |
| Audit Trail | ❌ Distributed | ✅ Centralized |
| Rate Limiting | ❌ Hard to implement | ✅ Easy (middleware) |
| MFA Routing | ❌ Hard to implement | ✅ Easy (policy engine) |
| Session Timeout | ❌ Client decides | ✅ Server enforces |
| Future Extensibility | ❌ Limited | ✅ High |

---

## Deployment Topology

### Development
```
Developer Laptop:
  - BFF runs on localhost:3001 (npm run dev)
  - Mobile app runs on emulator, calls http://localhost:3001
  - Asgardeo: sandbox tenant
```

### Production
```
AWS / Cloud Infrastructure:
  - BFF runs on EC2 or ECS (auto-scaling group)
  - Session store: Redis (multi-AZ)
  - Asgardeo: production tenant
  - API Gateway / Load Balancer in front of BFF
```

---

## Security Mitigations

This pattern mitigates risks from RISK_ANALYSIS.md:

| Risk | Mitigation |
|------|-----------|
| **RISK-003:** BFF becomes single point of failure | Feature flag fallback to ROPC + kill switch |
| **RISK-004:** BFF overloaded under peak traffic | Rate limiting middleware (Phase 2A) + Redis cluster load distribution |
| **RISK-009:** Redis flag unavailable → inconsistent routing | In-memory cache (30s TTL) + graceful fallback to ROPC |
| **RISK-010:** Asgardeo API endpoint unavailable | BFF returns error + client falls back to ROPC session |
| **RISK-011:** Token leak via BFF logs | Strict logging policy; tokens never logged (Phase 2A audit) |

---

## Related Decisions

- **ADR-001:** App-native PKCE flow (enabled by BFF orchestration)
- **ADR-003:** Session store architecture (BFF owns session lifecycle)
- **ADR-004:** WebAuthn Library Selection (Phase 2) — BFF adds `/auth/fido2/*` endpoints
- **ADR-005:** Asgardeo FIDO2.1 Direct API (Phase 2) — BFF calls Asgardeo FIDO2 endpoints
- **ADR-006:** Session Duration Configurability (Phase 2) — BFF enforces session TTL

---

## References

- [Backend-for-Frontend Pattern (Sam Newman)](https://samnewman.io/patterns/architectural/bff/)
- [OAuth 2.0 for Mobile Apps (RFC 8252)](https://tools.ietf.org/html/rfc8252)
- [FEATURE_FLAG_STRATEGY.md](../migration/FEATURE_FLAG_STRATEGY.md) — Flag architecture, Redis integration
- [RISK_ANALYSIS.md](../migration/RISK_ANALYSIS.md) — BFF-specific risks (RISK-003, RISK-004, RISK-009, etc.)
- [MIGRATION_STRATEGY.md](../migration/MIGRATION_STRATEGY.md) — Dual-stack routing logic

---

**Approved By:** [CTO / Arch Lead signature pending]
