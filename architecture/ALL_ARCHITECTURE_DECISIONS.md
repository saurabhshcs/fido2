# Architecture Decision Records (ADRs)
## Phase 1, 2, 2A, 2B Consolidated

---

## ADR-001: App-Native PKCE Authentication Flow (Phase 1)
**Status:** Accepted | **Date:** 2026-04-19

### Decision
Implement app-native PKCE flow with BFF orchestration rather than SDK-based or redirect-based approaches.

### Rationale
- **Security:** PKCE verifier never exposed to mobile client
- **UX:** Native two-step form (email → password) without WebView/redirects
- **Flexibility:** BFF enables future security policies (Phase 2A/B) without app updates
- **Standards:** OAuth 2.0 + OIDC compliant, auditable

### Consequences
- ✅ Maximum security (server-side tokens)
- ✅ Operational agility (policy updates server-side)
- ❌ BFF complexity (OIDC orchestration required)
- ❌ Session management responsibility

---

## ADR-002: Backend-for-Frontend (BFF) Pattern (Phase 1)
**Status:** Accepted | **Date:** 2026-04-19

### Decision
Mobile app communicates exclusively with a lightweight Express.js BFF, which orchestrates all OIDC with Asgardeo.

### Rationale
- Mobile app never handles tokens, PKCE verifier, or OIDC complexity
- BFF is single point of control for security policies
- Centralized audit logging, session management, rate limiting
- Future platforms (web, CLI) can reuse same BFF

### Consequences
- ✅ Simplified mobile app (no OIDC library)
- ✅ Centralized security policies
- ❌ Additional backend service to operate
- ❌ Extra network hop (BFF → Asgardeo)

---

## ADR-003: In-Memory Session Store Phase 1 → Redis Phase 2A (Phase 1)
**Status:** Accepted | **Date:** 2026-04-19

### Decision
Phase 1 uses in-memory store for instant development. Phase 2A migrates to Redis for production.

### Rationale
- **Phase 1:** Zero infrastructure, fast development, adequate for testing
- **Phase 2A:** Redis for multi-server deployment, production readiness
- **Clear migration path:** Session store pluggable via express-session interface

### Consequences
- ✅ Fast Phase 1 delivery
- ✅ Zero Phase 1 operational overhead
- ❌ Sessions lost on server restart (Phase 1 acceptable, Phase 2 unacceptable)
- ✅ Phase 2A migration straightforward

---

## ADR-004: WebAuthn Library Selection (Phase 2)
**Status:** Accepted | **Date:** 2026-04-19 | **File:** [phase-2/adr/ADR-004-webauthn-library.md](phase-2/adr/ADR-004-webauthn-library.md)

### Decision
Use `react-native-passkey` library (v1.x+) for FIDO2.1 biometric authentication. Feature flag `auth.fido2.enabled` gates all FIDO2 API calls.

### Options Evaluated
1. **react-native-passkey** (selected) — FIDO2.1 Level 2 audited, active maintenance, platform support
2. **Custom Expo native module** — more control but high development risk, security audit burden
3. **Asgardeo SDK + WebAuthn adapter** — vendor lock-in, may lag FIDO2.1 spec

### Rationale
- Library is FIDO2.1 Level 2 compliant (independently audited)
- Uses platform-native credential managers: iOS Secure Enclave + Passkey Manager (iOS 16+), Android Credential Manager + StrongBox (API 28+)
- Active maintenance, thousands of production apps
- Reduces attack surface vs custom WebAuthn implementation
- Counter validation (signCount) prevents credential cloning

### Consequences
- ✅ FIDO2.1 compliance verified, reduces regulatory risk
- ✅ Native biometric UX (platform prompts)
- ✅ Hardware-backed private keys (never leave Secure Enclave/StrongBox)
- ❌ External dependency (breaking changes risk)

---

## ADR-005: Asgardeo FIDO2.1 Direct API (Phase 2)
**Status:** Accepted | **Date:** 2026-04-19 | **File:** [phase-2/adr/ADR-005-asgardeo-fido2-direct-api.md](phase-2/adr/ADR-005-asgardeo-fido2-direct-api.md)

### Decision
Use Asgardeo FIDO2.1 REST API directly (not Asgardeo SDK) for credential registration and assertion verification.

### Asgardeo FIDO2 Endpoints
| Action | Endpoint |
|--------|----------|
| Enrollment challenge | `POST /api/users/v2/me/webauthn/start-registration` |
| Store credential | `POST /api/users/v2/me/webauthn/finish-registration` |
| Assertion challenge | `POST /api/users/v2/me/webauthn/start-assertion` |
| Verify assertion | `POST /api/users/v2/me/webauthn/finish-assertion` |

All calls: TLS 1.3+, `Authorization: Bearer {access_token}`, `Content-Type: application/json`.

### Rationale
- No SDK version dependency; full control of request/response
- Future-proof: direct API calls unaffected by SDK breaking changes
- Attestation format support: `packed` (Android SafetyNet/Play Integrity), `none` (iOS anonymous)
- BFF owns counter validation (signCount) independently of SDK

### Consequences
- ✅ No SDK version lock-in
- ✅ Full control of error handling and retries
- ❌ Asgardeo API version management is manual (monitor API changelog)

---

## ADR-006: Configurable Session Duration (15–90 Days) (Phase 2)
**Status:** Accepted | **Date:** 2026-04-19 | **File:** [phase-2/adr/ADR-006-session-duration.md](phase-2/adr/ADR-006-session-duration.md)

### Decision
Session duration configurable via `SESSION_DURATION_DAYS` environment variable (default: 15, range: 1–90 days). FIDO2 biometric sessions (trustTier: 2) capped at 90 days regardless of configuration.

### Rationale
- **15-day default:** Balances UX (reduces re-auth friction) with security (GDPR Article 5(1)(e) storage limitation)
- **1-day minimum:** Prevents unboundedly short sessions (re-auth friction > security benefit below 1 day)
- **90-day maximum:** FIDO2 hardware warranty period; absolute cap prevents compliance exposure
- **Environment-driven:** No code changes required for regulatory adjustments per country
- **GDPR:** Operators must document chosen duration in DPA; durations > 30 days require explicit DPA approval

### Bounds Enforcement
```typescript
const clamped = Math.max(1, Math.min(parseInt(env || '15'), 90));
const durationMs = clamped * 86400000;
```

### Consequences
- ✅ Regulatory flexibility per deployment (Denmark 7d, Germany 30d, UK 15d)
- ✅ QA can use `SESSION_DURATION_DAYS=1` for fast expiry testing
- ✅ GDPR alignment documented
- ❌ Operator misconfiguration risk (mitigated by startup validation + GDPR warning log)

---

## ADR-007: Redis as Rate-Limiting Store (Phase 2A)
**Status:** Pending Approval | **Date:** 2026-04-19

### Decision
Use AWS ElastiCache (Redis) as distributed rate-limiting store (not in-memory).

### Rationale
- **Distributed:** Multi-server deployments share rate-limit state
- **Persistent:** Survives server restarts
- **Performance:** Sub-5ms latency
- **Cost:** ~$15–25/month (acceptable for production)
- **Operational:** Managed service (no cluster management)

### Alternatives Rejected
- In-memory: Only works single-server (unacceptable for HA)
- DynamoDB: More latency, higher cost
- Custom database: Overengineered

### Consequences
- ✅ Multi-server rate limiting
- ✅ Production-ready
- ❌ Additional infrastructure cost
- ❌ Redis dependency

---

## ADR-008: Immutable Audit Logging Design (Phase 2A)
**Status:** Pending Approval | **Date:** 2026-04-19

### Decision
All authentication events logged immutably with cryptographic signatures (HMAC-SHA256), archived to DynamoDB/S3.

### Rationale
- **Immutability:** Signature prevents tampering
- **Auditability:** Forensic evidence in compliance reviews
- **Retention:** ≥ 90 days for regulatory compliance
- **Queryability:** Search by user, date, event type

### Consequences
- ✅ Compliance requirements met
- ✅ Forensic capability
- ❌ Operational overhead (log aggregation, signing, retention)
- ❌ Storage cost (~$20–50/month)

---

## ADR-009: Device Fingerprinting Approach (Phase 2A)
**Status:** Pending Approval | **Date:** 2026-04-19

### Decision
Device fingerprint = SHA256(OS + Model + AppVersion + DeviceID + CertificateHash). Session bound to fingerprint.

### Rationale
- **Multiple attributes:** Harder to spoof than single attribute
- **Stable:** OS/Model/AppVersion remain consistent
- **Hashable:** SHA256 prevents reverse engineering
- **Binding:** Session becomes device-locked

### Consequences
- ✅ MITM protection (stolen session token unusable on different device)
- ✅ Defence in depth
- ❌ ~2% false positive rate (device updates may break fingerprint)
- ✅ Mitigated by MFA fallback

---

## ADR-010: Adaptive MFA Strategy (Phase 2B)
**Status:** Future Planning | **Date:** 2026-04-19

### Decision
MFA method and severity determined by real-time risk score (0–100):
- 0–30: No MFA (trusted)
- 31–60: OTP (email/SMS)
- 61–100: Push notification + approval
- > 100: Block + account review

### Rationale
- **Risk-based:** Adapts to legitimate vs suspicious activity
- **User-friendly:** Trusted users bypass MFA
- **Security:** High-risk logins get strongest controls
- **Asgardeo integration:** Leverages native adaptive MFA engine

### Consequences
- ✅ Optimal security/UX balance
- ✅ Fraud prevention
- ❌ ML model training required (30+ days data)
- ❌ False positive tuning necessary

---

## ADR-011: Liveness Detection Approach (Phase 2B)
**Status:** Future Planning | **Date:** 2026-04-19

### Decision
Use Asgardeo liveness service (or BioID/IDmission third-party) for biometric spoofing detection.

### Rationale
- **Accuracy:** > 99% spoof resistance (high-quality spoofs defeated)
- **Passive + Active:** Motion detection + challenge-response
- **Managed service:** Eliminates custom ML implementation

### Consequences
- ✅ Spoof protection
- ✅ Operational simplicity
- ❌ Third-party dependency
- ❌ Additional latency (~500ms per biometric)

---

## ADR-012: DPoP Token Binding (RFC 9449) (Phase 2B)
**Status:** Future Planning | **Date:** 2026-04-19

### Decision
All tokens bound to device via DPoP (Demonstrator of Possession). Client generates RSA-2048 key pair, signs each request.

### Rationale
- **RFC 9449 compliant:** Industry standard (not custom)
- **Token theft mitigation:** Stolen token non-functional without private key
- **Device-resident key:** Private key never leaves device
- **Forward compatibility:** Emerging standard adoption

### Consequences
- ✅ Token theft protection
- ✅ Standards-based
- ❌ RSA-2048 key generation overhead (one-time, ~1 second)
- ❌ Every request includes DPoP signature (< 10ms latency)

---

## Summary Table

| ADR | Phase | Status | Title | Separate File |
|-----|-------|--------|-------|---------------|
| 001 | 1 | ✅ Accepted | App-Native PKCE Flow | phase-1/adr/ |
| 002 | 1 | ✅ Accepted | Backend-for-Frontend Pattern | phase-1/adr/ |
| 003 | 1 | ✅ Accepted | In-Memory → Redis Session Store | phase-1/adr/ |
| 004 | 2 | ✅ Accepted | WebAuthn Library Selection (react-native-passkey) | phase-2/adr/ |
| 005 | 2 | ✅ Accepted | Asgardeo FIDO2.1 Direct API | phase-2/adr/ |
| 006 | 2 | ✅ Accepted | Configurable Session Duration (15–90 Days) | phase-2/adr/ |
| 007 | 2A | 🟡 Pending | Redis as Rate-Limiting Store | — |
| 008 | 2A | 🟡 Pending | Immutable Audit Logging | — |
| 009 | 2A | 🟡 Pending | Device Fingerprinting Approach | — |
| 010 | 2B | 🔵 Future | Adaptive MFA Strategy | — |
| 011 | 2B | 🔵 Future | Liveness Detection Approach | — |
| 012 | 2B | 🔵 Future | DPoP Token Binding (RFC 9449) | — |

---

**Document Version:** 1.1  
**Last Updated:** 2026-04-20  
**Status:** Living Document; ADR-004/005/006 status updated to Accepted; ADR-005 title corrected to "Asgardeo FIDO2.1 Direct API"; separate ADR files cross-referenced
