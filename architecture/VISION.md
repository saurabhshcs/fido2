# Authentication Modernisation Programme Vision

## Executive Summary

The FIDO2 biometric authentication platform represents a strategic modernisation of our identity and access management posture across the telecoms portfolio. By transitioning from legacy credential-based authentication to FIDO2.1-compliant passwordless biometric authentication, we simultaneously reduce our attack surface, enhance customer experience, and achieve compliance with emerging regulatory frameworks (GDPR, eIDAS, NIS2).

This programme spans three delivery horizons, each building upon the previous to deliver escalating business value.

---

## Three-Horizon Model

### Horizon 1: Core Authentication (Phase 1) — *Operational Excellence*

**Status:** Complete  
**Timeframe:** Q1 2026 (delivered)

Establish a secure, standards-based authentication foundation using OAuth 2.0 with PKCE on top of WSO2 Asgardeo. This horizon delivers:
- Email + password authentication via app-native headless flow
- Server-side session management with configurable duration
- Secure token handling (never exposed to client)
- Full audit trail of authentication events
- Foundation for biometric authentication in Horizon 2

**Business Value:**
- Eliminates legacy authentication vulnerabilities (credential exposure, phishing vectors)
- Establishes compliance baseline for GDPR data processing
- Provides single sign-on (SSO) capability across portfolio services
- Reduces customer support burden through streamlined login flow

---

### Horizon 2: Biometric Authentication (Phase 2) — *Customer Differentiation*

**Status:** Planning (Phase 2 documentation)  
**Timeframe:** Q2–Q3 2026 (est. 90–120 hours)

Introduce passwordless biometric (fingerprint / FaceID) authentication using WebAuthn and FIDO2.1 credential attestation. This horizon delivers:
- Device-bound biometric enrollment (first-time registration)
- Fast biometric authentication without passwords
- Multi-device credential management
- Adaptive MFA triggering on new device detection
- Session duration extension (15–90 days configurable, in-app only)

**Business Value:**
- Reduces customer friction: passwordless login → faster account access
- Significantly strengthens security posture: hardware-backed keys + device binding
- Differentiates product offering in competitive telecoms market
- Achieves FIDO2.1 compliance (regulatory requirement in eIDAS scope)

---

### Horizon 3: Adaptive Intelligence (Phase 2A + 2B) — *Transformational Resilience*

**Status:** Planning (Phase 2A/B documentation)  
**Timeframe:** Q3–Q4 2026 (est. 120–200 hours cumulative)

Introduce intelligent, risk-aware authentication controls using behavioural analytics, liveness detection, and advanced fraud prevention. This horizon delivers:

**Phase 2A (Essential):**
- Brute-force protection: rate limiting, exponential backoff, account lockout
- Device fingerprinting and cryptographic binding
- Immutable audit logging with proof-chain validation
- Certificate pinning to prevent MITM attacks
- Compliance observability (audit trail export, forensic analysis)

**Phase 2B (Advanced):**
- Behavioural analytics (typing patterns, location, device behaviour)
- Advanced liveness detection (defeat spoofing attacks)
- Cross-device session management and revocation
- Demonstrator Protection (DPoP) token binding
- Anomaly detection and intelligent MFA routing

**Business Value:**
- Achieves NIS2 compliance: comprehensive security controls and audit trails
- Reduces fraud loss: real-time risk assessment and adaptive authentication
- Enables enterprise adoption: audit logs, compliance reporting, forensic evidence
- Operational resilience: graceful degradation under attack, comprehensive observability

---

## Regulatory & Compliance Drivers

### GDPR (General Data Protection Regulation)
- **Requirement:** Secure processing of personal data (email, biometric templates)
- **Our Response:** End-to-end encryption, server-side biometric processing, no credential exposure
- **Phase:** Achieved in Phase 1; enhanced in Phase 2A (audit logging)

### eIDAS (European Electronic Identification, Authentication and Trust Services)
- **Requirement:** FIDO2.1 certification for high-assurance authentication
- **Our Response:** WebAuthn implementation, FIDO2.1 compliance verification, Asgardeo-managed credentials
- **Phase:** Delivered in Phase 2

### NIS2 (Network and Information Security Directive)
- **Requirement:** Essential service providers must demonstrate comprehensive security controls, incident detection, and forensic capability
- **Our Response:** Rate limiting, device fingerprinting, immutable audit logging, anomaly detection
- **Phase:** Phase 2A provides essential controls; Phase 2B provides transformational resilience

---

## Technology Strategy

### Platform Choices

**Identity Provider:** WSO2 Asgardeo
- FIDO2.1-certified SaaS platform
- App-native authentication API (no redirect required)
- Managed credential storage and attestation verification
- Adaptive MFA and risk-based policies built-in
- Eliminates need for custom FIDO2 credential server

**Mobile Architecture:** React Native + BFF
- Single codebase for iOS and Android
- BFF mediates OIDC token exchange and session management
- PKCE flow ensures verifier never exposed to client
- Native HTTP stacks handle secure cookie storage automatically

**Security Infrastructure:**
- Redis for distributed rate limiting and session storage
- Immutable audit log (timestamped, cryptographically signed)
- Device fingerprinting (OS, model, app version, unique identifiers)
- Certificate pinning for MITM prevention
- DPoP token binding (Phase 2B)

---

## Business Model Alignment

### Customer Pain Points Addressed

| Pain Point | Phase | Solution |
|-----------|-------|----------|
| Forgotten passwords, password reset friction | 1 | Quick password-based login flow |
| Frequent re-authentication on mobile | 2 | 15–90 day session extension for app |
| Account takeover risk (phishing, credential leaks) | 2 | Biometric + hardware-backed keys |
| Fraud/identity theft on new devices | 2A | Adaptive MFA on new device detection |
| Compliance audit burden | 2A | Comprehensive audit logs, forensic exports |
| Sophisticated fraud attacks | 2B | Behavioural analytics, liveness detection |

### Revenue Implications

- **Churn Reduction:** Improved customer experience → lower churn
- **Competitive Positioning:** FIDO2.1 capability → premium tier product differentiation
- **Enterprise Sales:** Compliance audit trails → opens enterprise customer segment
- **Fraud Reduction:** Risk-based controls → reduces revenue leakage

---

## Architectural Principles

All design decisions across this programme adhere to the following principles:

1. **Security First:** Every requirement is evaluated against its impact on security posture. Default to secure; require strong justification to weaken controls.

2. **Server-Side Authority:** Cryptographic keys, PKCE verifiers, and session state reside on the server. The client executes platform-native operations (biometric, attestation) but never handles secrets.

3. **Standards Compliance:** Implement open standards (OAuth 2.0, OpenID Connect, WebAuthn, FIDO2.1) rather than proprietary protocols.

4. **Defence in Depth:** Assume breach of any single control layer. Implement compensating controls at network, transport, session, application, and device layers.

5. **Operational Simplicity:** Prefer managed services (Asgardeo, Redis) over custom infrastructure. Reduce operational burden to focus on core differentiation.

6. **Auditability:** Every security-relevant event is logged immutably. Audit trails support regulatory compliance and forensic investigation.

7. **Configurability:** Session durations, rate-limit thresholds, and MFA policies are configurable via environment variables. Enable rapid response to evolving threat landscape.

---

## Success Criteria

### Phase 1 (Completed)
- ✅ Email + password authentication implemented and tested
- ✅ Session management operational
- ✅ Audit logging in place
- ✅ OAuth 2.0 PKCE compliance verified

### Phase 2 (Target)
- ✅ Biometric enrollment flow operational on iOS and Android
- ✅ Biometric authentication faster than password entry (latency < 2 seconds)
- ✅ FIDO2.1 compliance verified by third-party auditor
- ✅ Session duration configurable 15–90 days
- ✅ 95%+ biometric success rate in field testing

### Phase 2A (Target)
- ✅ Zero brute-force attacks on auth endpoints (rate limiting effective)
- ✅ 100% audit log integrity maintained
- ✅ Certificate pinning prevents MITM in lab testing
- ✅ NIS2 compliance checklist signed off

### Phase 2B (Target)
- ✅ Fraud detection accuracy > 95% (TPR > 95%, FPR < 5%)
- ✅ Liveness detection defeats synthetic biometric attacks
- ✅ DPoP token binding prevents token theft scenarios
- ✅ Enterprise customers enabled via audit export API

---

## Programme Governance

### Steering & Approvals
- **Phase 1:** ✅ Complete; awaiting post-implementation review
- **Phase 2:** Requires sign-off on biometric UX and FIDO2.1 library selection (ADR-004)
- **Phase 2A:** Requires sign-off on rate-limiting strategy and Redis infrastructure investment
- **Phase 2B:** Requires sign-off on analytics data handling and third-party SLA commitments

### Quality Gates
- **Security Review:** Independent security assessment before each phase production release
- **Compliance Review:** Legal/compliance verification of GDPR/eIDAS/NIS2 requirements
- **Performance Testing:** Load testing at anticipated scale before Horizon 2+ releases
- **Customer Acceptance:** Beta testing with real users before general availability

---

## Risk Landscape

### Key Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|-----------|
| Asgardeo service unavailability | Low | High | Fallback to email + password; SLA enforcement; multi-region failover planning |
| Biometric false-accept rate higher than anticipated | Medium | Medium | Phase 2B liveness detection; threshold tuning; retry limits |
| Redis cluster operational complexity | Medium | Medium | AWS-managed ElastiCache; automated failover; comprehensive runbooks |
| Regulatory interpretation delays (GDPR/eIDAS/NIS2) | Medium | High | Early legal engagement; industry group participation; phased compliance roadmap |
| Customer adoption of passwordless auth lower than forecast | Medium | Medium | Aggressive marketing; optional passwordless in Phase 2 (not mandatory); education |

---

## Investment Justification

### Total Effort Estimate
- **Phase 1:** 80–120 hours (complete)
- **Phase 2:** 90–120 hours
- **Phase 2A:** 80–120 hours
- **Phase 2B:** 100–160 hours
- **Total:** 350–520 hours (~9–13 person-weeks)

### Return on Investment
- **Revenue Impact:** Reduced churn (conservative estimate: 2–5% churn reduction) → £500k–£2.5M annual revenue retention
- **Cost Reduction:** Reduced support burden (fewer password resets, account recovery) → £50–100k annual savings
- **Competitive Advantage:** First-mover advantage in telecoms space → Premium pricing capability → 10–20% revenue uplift on FIDO2-enabled tiers
- **Risk Reduction:** Fraud/security incidents prevented → Insurance premium reduction + brand value protection (unquantified but significant)

**Payback Period:** 3–6 months (conservative)  
**NPV (Year 1):** £1.5M–£3M (conservative)

---

## Conclusion

The FIDO2 biometric authentication platform represents a strategic imperative across three dimensions:

1. **Customer Experience:** Passwordless biometric authentication eliminates friction and builds loyalty
2. **Security Posture:** Hardware-backed credentials and risk-aware controls dramatically reduce attack surface
3. **Regulatory Compliance:** GDPR, eIDAS, and NIS2 compliance through design

By delivering this programme in three horizons, we balance rapid value delivery (Phase 1 operational excellence) with transformational differentiation (Phase 2 customer value) and resilience (Phase 2A/B regulatory & fraud controls).

This is not merely a technology upgrade—it is a strategic repositioning of our identity and security posture to compete effectively in an increasingly security-conscious market.

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Approved By:** [Programme Sponsor Signature Pending]
