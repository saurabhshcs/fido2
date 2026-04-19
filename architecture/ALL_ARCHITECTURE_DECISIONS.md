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
**Status:** Pending Approval | **Date:** 2026-04-19

### Decision
Use react-native-passkey library for FIDO2.1 biometric authentication.

### Options Evaluated
1. **react-native-passkey** (selected) — FIDO2.1 audited, active maintenance, platform support
2. **Custom Expo implementation** — more control but higher development risk
3. **Asgardeo SDK + WebAuthn adapter** — potential vendor lock-in

### Rationale
- Library is FIDO2.1 compliant (audited)
- Platform-native biometric prompts (iOS Secure Enclave, Android StrongBox)
- Active maintenance, community support
- Reduces complexity vs custom implementation

### Consequences
- ✅ FIDO2.1 compliance verified
- ✅ Lower development risk
- ✅ Native biometric UX
- ❌ External dependency (maintenance risk)

---

## ADR-005: Asgardeo-Managed Credentials (Phase 2)
**Status:** Pending Approval | **Date:** 2026-04-19

### Decision
Store FIDO2.1 credentials in Asgardeo credential database (managed service) rather than custom FIDO2 server.

### Rationale
- Eliminates need for custom FIDO2 credential server infrastructure
- Asgardeo attestation verification built-in
- Asgardeo handles credential lifecycle
- Reduces operational complexity and development effort

### Consequences
- ✅ Operational simplicity (managed service)
- ✅ Attestation verification handled by Asgardeo
- ❌ Vendor dependency on Asgardeo
- ❌ Limited credential customization options

---

## ADR-006: Session Duration Policy (Phase 2)
**Status:** Pending Approval | **Date:** 2026-04-19

### Decision
Sessions configurable from 15 to 90 days (default 15 days) via `SESSION_DURATION_DAYS` environment variable.

### Rationale
- **15-day default:** Balances UX (reduces re-auth friction) with security (session window)
- **90-day maximum:** Absolute cap prevents unbounded sessions
- **Configurable:** Supports different risk profiles per deployment
- **Environment-driven:** No code changes required

### Consequences
- ✅ Flexible deployment options
- ✅ Operational control
- ❌ Longer sessions = extended attack window if token stolen
- ✅ Mitigated by Phase 2A device binding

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

| ADR | Phase | Status | Title |
|-----|-------|--------|-------|
| 001 | 1 | ✅ Accepted | App-Native PKCE Flow |
| 002 | 1 | ✅ Accepted | Backend-for-Frontend Pattern |
| 003 | 1 | ✅ Accepted | In-Memory → Redis Session Store |
| 004 | 2 | 🟡 Pending | WebAuthn Library Selection |
| 005 | 2 | 🟡 Pending | Asgardeo-Managed Credentials |
| 006 | 2 | 🟡 Pending | Session Duration Policy (15–90d) |
| 007 | 2A | 🟡 Pending | Redis as Rate-Limiting Store |
| 008 | 2A | 🟡 Pending | Immutable Audit Logging |
| 009 | 2A | 🟡 Pending | Device Fingerprinting Approach |
| 010 | 2B | 🔵 Future | Adaptive MFA Strategy |
| 011 | 2B | 🔵 Future | Liveness Detection Approach |
| 012 | 2B | 🔵 Future | DPoP Token Binding |

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Living Document (updated as decisions are made)
