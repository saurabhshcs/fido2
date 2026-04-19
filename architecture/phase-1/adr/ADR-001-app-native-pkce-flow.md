# ADR-001: App-Native PKCE Authentication Flow

**Status:** Accepted  
**Date:** 2026-04-19  
**Authors:** Architecture Team  
**Decision Drivers:** Security, simplicity, mobile UX  

---

## Context

The FIDO2 biometric platform requires an authentication flow for mobile apps that is:
1. Secure (protecting credentials, tokens, PKCE verifier)
2. User-friendly (minimal redirects, native UI)
3. Standards-compliant (OAuth 2.0, OIDC)
4. Implementable without third-party libraries (BFF handles complexity)

Three main authentication flow patterns were considered:

### Option A: Redirect-Based Flow
- Mobile app → opens WebView → redirects to Asgardeo login → redirects back to app
- **Pros:** Standard OAuth 2.0, widely understood
- **Cons:** WebView is heavy, redirect UX is jarring, browser-based login feels non-native

### Option B: SDK-Based Flow
- Use Asgardeo React Native SDK (Ory/React-Native-App-Auth)
- **Pros:** Library handles PKCE, token management
- **Cons:** SDK as external dependency, updates required, potential vendor lock-in, SDK may not support all Asgardeo features

### Option C: App-Native Direct API + BFF (Selected)
- Mobile app calls BFF endpoints (POST /auth/initiate, /auth/submit)
- BFF orchestrates PKCE flow directly with Asgardeo (headless, no redirect)
- BFF stores PKCE verifier and tokens server-side
- Mobile app receives user profile only, no tokens exposed
- **Pros:** Native UX, full control, maximum security, no SDK dependency
- **Cons:** BFF complexity, session management responsibility

---

## Decision

**We SHALL implement Option C: App-Native Direct API with BFF orchestration.**

The mobile app SHALL call custom BFF endpoints (`POST /auth/initiate` and `POST /auth/submit`) rather than implementing OAuth 2.0 flows directly or using an SDK. The BFF SHALL handle all Asgardeo communication, PKCE flow orchestration, and token management.

---

## Rationale

### Security Advantage
- PKCE verifier is generated server-side and **never transmitted to the client**
- Access tokens and ID tokens are stored server-side in session, **never in app local storage**
- Only session cookie is sent to mobile app (HttpOnly, preventing JavaScript access even if app is compromised)
- Reduces client-side attack surface by eliminating token storage on device

### User Experience
- Native UI (no WebView, no redirects)
- Two-step form (email → password) feels natural
- Progress indication (loading spinners) feels responsive
- Back button navigation between steps is intuitive

### Operational Flexibility
- BFF acts as intermediary, allowing us to:
  - Add rate limiting in Phase 2A
  - Add device fingerprinting in Phase 2A
  - Implement adaptive MFA routing in Phase 2B
  - Add audit logging without mobile app changes
- All policy changes are BFF-side, zero mobile app deployment required

### Standards Compliance
- Implements OAuth 2.0 PKCE (RFC 7636) correctly
- Implements OpenID Connect token exchange (RFC 6749)
- Passes security audits and regulatory compliance

---

## Consequences

### Positive
1. **Maximum Security:** Server-side token storage, no client exposure
2. **Native UX:** No WebView, no redirects, smooth two-step form
3. **Operational Agility:** Security policies changed server-side without app deployment
4. **Future Flexibility:** Phase 2 (biometric), Phase 2A (rate limiting), Phase 2B (adaptive MFA) are all BFF-layer additions

### Negative
1. **BFF Complexity:** BFF must handle PKCE, session management, error handling
2. **Session Dependency:** App relies on BFF session state; multi-server deployments require Redis/sticky sessions
3. **OIDC Discovery:** BFF must call Asgardeo's OIDC discovery endpoint to fetch JWKS (adds network latency)
4. **Development Effort:** Custom BFF endpoints require testing, documentation, monitoring

---

## Alternatives Rejected

### Redirect-Based Flow
**Rejected because:** Heavy WebView, jarring user experience, mobile users expect native interfaces. Browser-based login feels foreign in a mobile app.

### SDK-Based Flow (Asgardeo React Native SDK or Ory)
**Rejected because:**
- Introduces external dependency (SDK maintenance, updates, breaking changes)
- SDKs may not support all Asgardeo features (app-native FIDO2 flows)
- Client-side token storage still occurs in SDK (less secure than BFF-side storage)
- Harder to intercept and add policy logic (rate limiting, adaptive MFA)

---

## Migration Path / Phasing

**Phase 1 (Complete):** Implement app-native PKCE flow with basic email/password
**Phase 2:** Add biometric (WebAuthn) endpoints following same pattern
**Phase 2A:** Add rate limiting, device fingerprinting (BFF middleware)
**Phase 2B:** Add adaptive MFA, risk scoring (BFF logic)

No migration from current decision is anticipated. If major limitations emerge, we can evaluate WebView-based fallback for edge cases (e.g., complex MFA scenarios), but primary flow remains app-native.

---

## Related Decisions

- **ADR-002:** Backend-for-Frontend (BFF) pattern
- **ADR-003:** In-memory session store (Phase 1), migrate to Redis (Phase 2)

---

## Migration Integration

This ADR is fundamental to the FIDO2 migration programme (see MIGRATION_STRATEGY.md). The PKCE flow enables:

1. **Dual-Stack Parallel Running:** BFF routes requests to PKCE or ROPC based on feature flags (`auth.pkce.enabled`, `auth.migration.country.{cc}`)
2. **Gradual Rollout:** Feature flag `auth.migration.segment.{cc}` controls percentage of users per country
3. **Kill Switch:** Emergency flag `auth.pkce.killswitch` reverts all users to ROPC instantly (< 30 seconds)
4. **Phase 2 Extension:** Phase 2 adds `/auth/fido2/*` endpoints alongside this PKCE foundation (see ADR-004, ADR-005, ADR-006)

For detailed rollout stages, go/no-go gates, and per-country timelines, see MIGRATION_STRATEGY.md Sections "Rollout Stages per Country" and "Country Rollout Timeline."

---

## Standards Alignment

**OAuth 2.0 / OIDC Compliance:**
- ✅ RFC 7636 (PKCE) — Authorization code protection via code_challenge / code_verifier
- ✅ RFC 6749 (OAuth 2.0) — Authorization Code Grant with PKCE extension
- ✅ RFC 8252 (OAuth 2.0 for Mobile & Native Apps) — Recommended pattern for mobile
- ✅ OAuth 2.1 (Draft) — PKCE now mandatory for public clients; no implicit flow; no ROPC
- ✅ OpenID Connect 1.0 Core — ID Token issuance, UserInfo endpoint

**Asgardeo WSO2 Direct API:**
- BFF calls Asgardeo App-Native Authentication REST API:
  - `POST /oauth2/authn` — Authenticate user with email + password (Asgardeo-side PKCE)
  - `POST /oauth2/token` — Exchange authorization code for tokens (PKCE code_verifier validation)
  - `GET /.well-known/jwks` — Fetch JWKS for ID token verification
  - `GET /.well-known/openid-configuration` — Fetch issuer metadata

---

## Security Mitigations

This decision mitigates several critical risks from RISK_ANALYSIS.md:

| Risk | Mitigation |
|------|-----------|
| **RISK-001:** ROPC→PKCE race (users caught between versions) | Feature flags enable staged rollout; no version clash |
| **RISK-005:** PKCE code interception | Verifier never exposed to mobile; BFF-side generation + validation |
| **RISK-006:** Token exposure in response body | Tokens stored server-side (session cookie only); app never sees tokens |
| **RISK-007:** Device fingerprint mismatch during migration | Captured at PKCE flow start; can trigger optional MFA on mismatch |
| **RISK-008:** Session fixation attacks | Session ID generated server-side; HttpOnly, Secure, SameSite=Strict |

---

## Related Decisions

- **ADR-002:** Backend-for-Frontend (BFF) pattern — enables this PKCE orchestration
- **ADR-003:** In-Memory Session Store → Redis (Phase 2A) — stores PKCE state and session
- **ADR-004:** WebAuthn Library Selection (Phase 2) — extends this PKCE foundation
- **ADR-005:** Asgardeo FIDO2.1 Direct API (Phase 2) — adds biometric endpoint
- **ADR-006:** Session Duration Configurability (Phase 2) — applies to PKCE and biometric sessions

---

## References

- [RFC 7636 - PKCE (Proof Key for Code Exchange)](https://tools.ietf.org/html/rfc7636)
- [RFC 6749 - OAuth 2.0 Authorization Framework](https://tools.ietf.org/html/rfc6749)
- [RFC 8252 - OAuth 2.0 for Mobile & Native Apps](https://tools.ietf.org/html/rfc8252)
- [OAuth 2.1 (Draft) - Current Best Practices](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1)
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)
- [Asgardeo App-Native Authentication API](https://wso2.com/asgardeo/docs/)
- [MIGRATION_STRATEGY.md](../migration/MIGRATION_STRATEGY.md) — Dual-stack rollout, go/no-go gates
- [RISK_ANALYSIS.md](../migration/RISK_ANALYSIS.md) — Security risks and mitigations

---

**Approved By:** [CTO / Arch Lead signature pending]
