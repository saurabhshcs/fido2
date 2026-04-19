# Authentication Modernisation Architecture Documentation

Welcome to the comprehensive architectural reference for the FIDO2 biometric authentication platform. This documentation suite guides the design, implementation, and operational governance of a three-horizon authentication modernisation programme.

## Quick Navigation

### Programme Vision & Strategy
- **[VISION.md](./VISION.md)** — High-level programme purpose, business drivers, and technology strategy
- **[ROADMAP.md](./ROADMAP.md)** — Phase-by-phase delivery plan with timelines, effort estimates, and go/no-go criteria

### Phase 1: Email + Password Authentication (Complete)
Current state: fully operational. Documentation captures implemented design.

| Document | Purpose |
|----------|---------|
| [Functional Requirements](./phase-1/FUNCTIONAL_REQUIREMENTS.md) | FR-P1-001 through FR-P1-012: user stories and acceptance criteria |
| [Business Flows](./phase-1/BUSINESS_FLOWS.md) | User journeys: login flow, session restoration, session expiration |
| [Technical Specification](./phase-1/TECHNICAL_SPECIFICATION.md) | Architecture, data models, session schema, security controls |
| [API Specification](./phase-1/API_SPECIFICATION.md) | REST endpoints: `/auth/initiate`, `/auth/submit`, `/auth/session`, `/auth/logout` |
| [Non-Functional Requirements](./phase-1/NFR.md) | Performance, security, reliability, maintainability targets (SMART) |
| [Test Strategy](./phase-1/TEST_STRATEGY.md) | Test pyramid, coverage targets, key scenarios |
| [Developer Guide](./phase-1/DEVELOPER_GUIDE.md) | Onboarding, local setup, debugging, conventions |
| [Architecture Decisions](./phase-1/adr/) | ADRs: app-native PKCE flow, BFF pattern, session storage |

### Phase 2: Biometric / WebAuthn FIDO2.1 Authentication (Next)
Introduces passwordless biometric login using platform-native attestation and assertion flows.

| Document | Purpose |
|----------|---------|
| [Functional Requirements](./phase-2/FUNCTIONAL_REQUIREMENTS.md) | FR-P2-001 through FR-P2-018: enrollment, biometric login, MFA triggers |
| [Business Flows](./phase-2/BUSINESS_FLOWS.md) | User journeys: device enrollment, biometric login, new-device MFA, session extension |
| [Technical Specification](./phase-2/TECHNICAL_SPECIFICATION.md) | WebAuthn attestation/assertion flows, session duration policy (15-90d) |
| [API Specification](./phase-2/API_SPECIFICATION.md) | 6 new endpoints: challenge/complete patterns for registration and assertion |
| [Non-Functional Requirements](./phase-2/NFR.md) | Biometric authentication latency, session duration configurability |
| [Test Strategy](./phase-2/TEST_STRATEGY.md) | Attestation simulation, assertion mocking, FIDO2 compliance validation |
| [Developer Guide](./phase-2/DEVELOPER_GUIDE.md) | react-native-passkey setup, Asgardeo configuration, local testing |
| [Architecture Decisions](./phase-2/adr/) | ADRs: WebAuthn library selection, Asgardeo credential management, session duration policy |

### Phase 2A: Essential Security Hardening (Follow-on)
Introduces rate limiting, account lockout, device binding, certificate pinning, and immutable audit logging.

| Document | Purpose |
|----------|---------|
| [Functional Requirements](./phase-2a/FUNCTIONAL_REQUIREMENTS.md) | FR-2A-001 through FR-2A-015: rate limiting, lockout, audit logging, device binding |
| [Business Flows](./phase-2a/BUSINESS_FLOWS.md) | User journeys: rate-limit triggers, lockout recovery, audit trail observation |
| [Technical Specification](./phase-2a/TECHNICAL_SPECIFICATION.md) | Rate limiting store (Redis), lockout policies, fingerprinting algorithm, cert pinning config |
| [Security Mitigations](./phase-2a/SECURITY_MITIGATIONS.md) | Attack vector → control mapping: session hijacking, MITM, replay attacks, brute-force, biometric spoofing |
| [API Specification](./phase-2a/API_SPECIFICATION.md) | Rate limiting response codes, new endpoints: `/auth/device/fingerprint`, `/audit/login-history` |
| [Non-Functional Requirements](./phase-2a/NFR.md) | Security posture, attack surface reduction, audit log immutability, DevOps observability |
| [Test Strategy](./phase-2a/TEST_STRATEGY.md) | Adversarial testing: brute-force simulation, MITM scenarios, replay injection |
| [Developer Guide](./phase-2a/DEVELOPER_GUIDE.md) | Redis setup, cert pinning configuration, audit log deployment |
| [Architecture Decisions](./phase-2a/adr/) | ADRs: Redis as distributed rate-limit store, immutable audit logging design, device fingerprinting approach |

### Phase 2B: Advanced Fraud Prevention & Adaptive Controls (Future)
Introduces behavioural analytics, advanced liveness detection, cross-device session management, and DPoP token binding.

| Document | Purpose |
|----------|---------|
| [Functional Requirements](./phase-2b/FUNCTIONAL_REQUIREMENTS.md) | FR-2B-001 through FR-2B-012: risk scoring, adaptive MFA, liveness checks, session revocation |
| [Business Flows](./phase-2b/BUSINESS_FLOWS.md) | User journeys: risk-based authentication, liveness challenge, cross-device revocation |
| [Technical Specification](./phase-2b/TECHNICAL_SPECIFICATION.md) | Behavioural analytics pipeline, liveness detection, DPoP implementation, jailbreak detection |
| [API Specification](./phase-2b/API_SPECIFICATION.md) | Risk assessment endpoint, session revocation, DPoP-bound token endpoints |
| [Non-Functional Requirements](./phase-2b/NFR.md) | Fraud detection accuracy, false-positive rate, liveness latency |
| [Test Strategy](./phase-2b/TEST_STRATEGY.md) | Chaos testing, adversarial attack simulations, analytics validation |
| [Developer Guide](./phase-2b/DEVELOPER_GUIDE.md) | Behavioural analytics setup, Asgardeo adaptive policy configuration, DPoP client implementation |
| [Architecture Decisions](./phase-2b/adr/) | ADRs: adaptive MFA strategy, liveness detection approach, DPoP token binding, jailbreak detection |

---

## How to Use This Documentation

### For product managers & stakeholders
1. Start with **VISION.md** for business context
2. Review **ROADMAP.md** for delivery timeline and resourcing
3. Scan **Functional Requirements** per phase for feature scope

### For architects & technical leads
1. Begin with the **Technical Specification** for the phase you're designing
2. Review **Architecture Decisions** (ADRs) to understand trade-offs
3. Consult **API Specification** for integration contracts
4. Reference **Test Strategy** for quality gates

### For developers & engineers
1. Read the **Developer Guide** for your phase
2. Follow the **BUSINESS_FLOWS.md** to understand the happy path
3. Use **API Specification** as your contract with the BFF
4. Refer to **NFR.md** for performance and security baselines

### For security & audit teams
1. Review **Security Mitigations** (Phase 2A) for attack surface analysis
2. Examine **NFR.md** across all phases for security baselines
3. Check **Test Strategy** for security testing coverage
4. Audit **ADRs** for security-critical design decisions

---

## Document Standards

All documentation in this suite adheres to the following standards:

**Language & Tone:**
- British English spelling and vocabulary throughout
- Security architect register: precise, confident, declarative
- RFC 2119 language for requirements: SHALL (mandatory), SHOULD (recommended), MAY (optional)

**Identifier Format:**
- Functional Requirements: `FR-P{phase}-{number}` (e.g., FR-P1-001, FR-P2-012)
- Non-Functional Requirements: `NFR-P{phase}-{number}` (e.g., NFR-P1-003, NFR-2A-007)
- Architecture Decision Records: `ADR-{number}` (e.g., ADR-001, ADR-010)
- API Endpoints documented in `/resource/{id}/action` format
- Test Cases: `TC-P{phase}-{number}` (e.g., TC-P1-001)

**Non-Functional Requirement Format (SMART):**
All NFRs are specified using the SMART criteria:
- **Specific:** Clear, unambiguous definition
- **Measurable:** Quantifiable acceptance criteria
- **Achievable:** Realistic within technical constraints
- **Relevant:** Aligned to business drivers
- **Time-bound:** Target deadline for achievement

Example:
> "The authentication flow SHALL complete end-to-end within 3 seconds at the 95th percentile under a simulated concurrent load of 100 active users, as measured by the BFF response time on the `/auth/submit` endpoint, prior to Phase 1 go-live."

---

## Feedback & Corrections

If you identify ambiguities, inconsistencies, or opportunities to enhance this documentation, please raise an issue or submit a pull request. All documentation is versioned alongside the codebase.

---

**Last Updated:** 2026-04-19  
**Version:** 1.0 (Planning & Requirements)  
**Status:** Ready for Phase 1 review; Phase 2/2A/2B under active development
