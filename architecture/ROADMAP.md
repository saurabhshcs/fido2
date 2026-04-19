# Authentication Modernisation Programme Roadmap

## Programme Overview

This roadmap outlines the phased delivery of the FIDO2 biometric authentication modernisation programme, spanning approximately 9–13 person-weeks of effort across four distinct phases.

---

## Phase 1: Email + Password Authentication (Complete)

### Timeline
- **Status:** ✅ Complete (Q1 2026)
- **Effort:** 80–120 hours
- **Team:** 1–2 engineers, 1 security reviewer

### Deliverables

| Deliverable | Status | Criteria |
|-------------|--------|----------|
| App-native PKCE authentication flow | ✅ Complete | Email → password → token exchange working end-to-end |
| BFF middleware & session management | ✅ Complete | Express.js routes, secure session storage (in-memory) |
| Mobile UI (Splash, Login, Home) | ✅ Complete | React Native screens, responsive iOS/Android |
| OAuth 2.0 / OpenID Connect integration | ✅ Complete | Integration with WSO2 Asgardeo, PKCE verifier protection |
| Basic audit logging | ✅ Complete | Email obfuscation, password never logged |
| Architecture documentation | ✅ In Progress | Technical specs, API contracts, ADRs |

### Go-Live Criteria (Met)
- [ ] ✅ End-to-end authentication flow tested on physical Android device
- [ ] ✅ Session restoration on app relaunch verified
- [ ] ✅ Security review: PKCE implementation, secure cookie handling, token non-exposure
- [ ] ✅ Performance baseline: auth flow < 3 seconds (excluding network)
- [ ] ✅ GDPR data processing agreement signed with Asgardeo

### Post-Implementation Review
- **Planned:** 2026-04-30
- **Reviewers:** Product Lead, Security Lead, Engineering Lead
- **Gate:** Approve Phase 2 kickoff or recommend Phase 1 hardening

---

## Phase 2: Biometric / WebAuthn FIDO2.1 Authentication

### Timeline
- **Status:** 🟡 Planning (target Q2–Q3 2026)
- **Effort:** 90–120 hours
- **Team:** 2–3 engineers, 1 security specialist, 1 QA engineer
- **Dependency:** Phase 1 complete (satisfied)

### Deliverables

| Deliverable | Effort | Criteria |
|-------------|--------|----------|
| react-native-passkey library integration | 20–30h | FIDO2.1-compliant library selected, evaluated in lab |
| Device attestation (enrollment) flow | 25–35h | Attestation challenge → response → credential registration in Asgardeo |
| Biometric assertion (authentication) flow | 25–35h | Assertion challenge → biometric prompt → response verification |
| Multi-device credential management | 10–15h | UI to list, rename, delete credentials per device |
| Session duration configuration | 10–15h | 15–90 day configurable duration, environment variable driven |
| Adaptive MFA triggering (new device) | 15–20h | Asgardeo policy-driven MFA on new device detection |
| Phase 2 documentation | 10–15h | All design artefacts, ADRs, test cases |

**Total Phase 2 Effort:** 115–155 hours

### Key Architectural Decisions

| Decision | Options Evaluated | Selected | Rationale |
|----------|------------------|----------|-----------|
| **Biometric Library** | react-native-passkey vs custom Expo implementation | react-native-passkey | Mature, FIDO2.1 audited, lower risk |
| **Credential Storage** | Local key storage vs Secure Enclave vs Asgardeo-managed | Asgardeo-managed | Simplified client, reduced operational complexity, Asgardeo attestation |
| **Session Extension** | Fixed window vs sliding window renewal | Sliding window (auto-renew on activity) | Better UX, acceptable risk with device fingerprinting |
| **Session Binding** | Device fingerprint only vs additional attestation | Device fingerprint + fallback to password | Balanced UX/security |

**ADRs to be written:**
- ADR-004: WebAuthn library selection rationale
- ADR-005: Credential management approach (Asgardeo vs local)
- ADR-006: Session duration policy (15–90 day configurable window)

### Acceptance Criteria

- [ ] Biometric enrollment completes on both iOS and Android
- [ ] Biometric authentication latency < 2 seconds (95th percentile)
- [ ] Biometric success rate > 95% in field testing (50+ users, diverse biometric types)
- [ ] Session duration configurable via `SESSION_DURATION_DAYS` environment variable (range: 1–90, default: 15)
- [ ] New device detection triggers MFA via Asgardeo adaptive policy
- [ ] FIDO2.1 compliance verified by third-party assessor (Asgardeo attestation validation)
- [ ] Full test coverage: unit (>80%), integration (>70%), E2E (happy path + 5 exception flows)

### Go-Live Gate
- **Date:** 2026-07-15 (target)
- **Reviewers:** Product Lead, Security Lead, Compliance Officer, Customer Advisory Board (1–2 customers)
- **Gate:** Customer acceptance testing sign-off + security approval

---

## Phase 2A: Essential Security Hardening

### Timeline
- **Status:** 🟡 Planning (target Q3 2026, ~4 weeks after Phase 2 launch)
- **Effort:** 80–120 hours
- **Team:** 2–3 engineers (1 focused on security implementation), 1 security specialist, 1 DevOps
- **Dependency:** Phase 2 launched (biometric flow stable)

### Deliverables

| Deliverable | Effort | Criteria |
|-------------|--------|----------|
| Rate limiting middleware (Redis-backed) | 15–20h | express-rate-limit + Redis, 5 attempts/15min per IP/email, 429 response |
| Account lockout + exponential backoff | 15–20h | Max 5 failed attempts, 30-minute lockout, exponential backoff response |
| Device fingerprinting (bind to session) | 20–25h | Hash OS + model + app version + unique device ID, bind to session token |
| Certificate pinning (mobile app) | 10–15h | Public key pinning for BFF endpoint, TLS 1.3 enforcement |
| Immutable audit logging | 20–25h | Timestamp + cryptographic signature, Redis/DynamoDB backend, forensic export API |
| CAPTCHA integration (post-lockout) | 10–15h | Google reCAPTCHA v3 or Cloudflare Turnstile, displayed on rate-limit 429 |
| Phase 2A documentation | 10–15h | Security mitigations matrix, ADRs, threat model update |

**Total Phase 2A Effort:** 100–135 hours

### Key Architectural Decisions

| Decision | Options Evaluated | Selected | Rationale |
|----------|------------------|----------|-----------|
| **Rate Limit Store** | In-memory vs Redis vs DynamoDB | Redis (AWS ElastiCache) | Distributed, persistent, sub-5ms latency, cost-effective for scale |
| **Audit Log Storage** | DynamoDB vs Elasticsearch vs custom ACID DB | DynamoDB (on AWS) | Serverless, immutable via point-in-time recovery, cost scales with usage |
| **Fingerprinting Method** | Device ID only vs OS+Model+App-Version+Unique-ID | Combined hash (SHA-256 of all above) | Defence in depth, harder to spoof than single attribute |
| **Cert Pinning** | Public key pinning vs certificate pinning | Public key pinning | Survives certificate renewal, simpler maintenance |

**ADRs to be written:**
- ADR-007: Rate limiting architecture (Redis store, threshold tuning, fallback strategy)
- ADR-008: Immutable audit logging design (signature algorithm, retention, forensic export)
- ADR-009: Device fingerprinting approach (attributes, hash algorithm, failure modes)

### Attack Vectors Mitigated

| Vector | Prior Risk | Mitigation | Residual Risk |
|--------|-----------|-----------|----------------|
| Brute-force attacks | 9/10 | Rate limiting + exponential backoff + lockout | 2/10 (lockout bypass via IP rotation, mitigated by CAPTCHA) |
| Session hijacking | 8/10 | Device fingerprinting + certificate pinning | 2/10 (device compromise, mitigated by MFA) |
| Man-in-the-Middle (MITM) | 7/10 | Certificate pinning + TLS 1.3 | 1/10 (compromised CA, mitigated by key pinning) |
| Repudiation | 6/10 | Immutable audit logging + cryptographic signing | 1/10 (log tampering w/ root access, mitigated by compliance audit) |
| Replay attacks | 7/10 | Nonce-based assertion, one-time use validation | 1/10 (nonce prediction, mitigated by random generation) |

### Acceptance Criteria

- [ ] Rate limiting active: 5 failed attempts → 30-minute lockout → 429 response with CAPTCHA
- [ ] Device fingerprinting integrated: session token bound to device fingerprint, mismatch triggers re-auth
- [ ] Certificate pinning validated: lab test confirms MITM blocked
- [ ] Audit logging operational: every auth event logged, export API functioning
- [ ] Attack vector scoring improved: from average 7.27/10 to < 2.5/10
- [ ] NIS2 compliance checklist: 90%+ requirements satisfied

### Go-Live Gate
- **Date:** 2026-08-30 (target)
- **Reviewers:** Security Lead, Compliance Officer, Enterprise Customer IT Lead, SOC (if available)
- **Gate:** Penetration test results approved + compliance sign-off

---

## Phase 2B: Advanced Fraud Prevention & Adaptive Controls

### Timeline
- **Status:** 🟡 Planning (target Q4 2026, backlog after Phase 2A stabilises)
- **Effort:** 100–160 hours
- **Team:** 2–3 engineers (1 data scientist for analytics), 1 security specialist
- **Dependency:** Phase 2A complete + 30 days operational data

### Deliverables

| Deliverable | Effort | Criteria |
|-------------|--------|----------|
| Behavioural analytics pipeline | 30–40h | Collect typing patterns, location, time-of-day; feed into risk model |
| Advanced liveness detection | 25–35h | Integration with Asgardeo liveness service or third-party (BioID, etc.) |
| Cross-device session management | 15–20h | Revoke sessions on other devices; sign-out from one device revokes all |
| DPoP token binding | 20–30h | Token bound to device; token theft renders token non-functional |
| Jailbreak / root detection | 10–15h | Detect rooted Android / jailbroken iOS; flag for MFA |
| Risk scoring API | 10–15h | Endpoint for third-party services to query user risk score |
| Anomaly detection dashboard | 10–15h | Internal dashboard: flag high-risk authentications for manual review |
| Phase 2B documentation | 10–15h | ADRs, threat model, ML model card |

**Total Phase 2B Effort:** 130–185 hours

### Key Architectural Decisions

| Decision | Options Evaluated | Selected | Rationale |
|----------|------------------|----------|-----------|
| **Liveness Detection** | Build custom vs integrate third-party vs Asgardeo native | Asgardeo-native + third-party fallback | Reduces complexity, leverages Asgardeo ecosystem |
| **Behavioural Model** | Heuristic rule-based vs ML-based vs ensemble | Ensemble (heuristics + ML) | Better accuracy, explainability for compliance |
| **Token Binding** | DPoP only vs mTLS + DPoP vs custom binding | DPoP (RFC 9449) | Standards-based, broader industry adoption expected |
| **Cross-Device Revocation** | Pull-based (client checks) vs push-based (server notifies) | Push-based via Firebase Cloud Messaging (FCM) | Real-time, better UX |

**ADRs to be written:**
- ADR-010: Adaptive MFA strategy (when to trigger, which method)
- ADR-011: Liveness detection approach (third-party integration, performance budget)
- ADR-012: DPoP token binding implementation (key rotation, recovery)

### Fraud Prevention Target

- **Fraud Detection Accuracy:** > 95% (True Positive Rate > 95%, False Positive Rate < 5%)
- **Liveness Attack Resistance:** > 99% (synthetic biometric spoofing defeated)
- **Token Theft Prevention:** 100% (DPoP binding ensures stolen tokens non-functional)
- **False Positive UX Impact:** < 5% of legitimate users require additional MFA due to anomaly

### Acceptance Criteria

- [ ] Behavioural analytics model trained on 30+ days of data; accuracy baseline established
- [ ] Liveness detection defeats synthetic biometric attacks (lab test with high-quality spoofs)
- [ ] DPoP token binding prevents token theft scenarios (lab test)
- [ ] Risk scoring API returns meaningful scores (0–100) in < 500ms
- [ ] Cross-device session revocation completes within 10 seconds
- [ ] Jailbreak/root detection operational on both iOS and Android

### Go-Live Gate
- **Date:** 2026-11-30 (target)
- **Reviewers:** Enterprise Customer Security Officer, External Security Auditor, Fraud Prevention Lead
- **Gate:** Fraud reduction metrics baseline established, penetration test approved

---

## Phase Timeline Summary

```
Q1 2026        Q2 2026        Q3 2026        Q4 2026
|--Phase 1--|
             |----Phase 2----|
                          |--Phase 2A--|
                                    |------Phase 2B------|
                                    
Timeline:      Complete   Design/Dev    Hardening        Advanced Controls
               8–12wks    12–16wks      10–14wks         14–20wks
               Done       Jun–Jul 15    Aug 30           Nov 30
```

---

## Cross-Cutting Concerns

### Infrastructure & Operations

#### Phase 1
- Minimal: BFF on standard EC2 instance
- Express.js in-memory session store (sufficient for single-instance)

#### Phase 2
- Same as Phase 1; no new infrastructure required

#### Phase 2A
- **New:** AWS ElastiCache (Redis) for rate limiting and audit log buffering
  - Instance type: cache.t3.small (500 MB) sufficient for Phase 2A
  - Estimated cost: £15–25/month
  - Failover: enabled (multi-AZ)

#### Phase 2B
- **New:** DynamoDB for immutable audit log archive
  - Estimated cost: £20–50/month (depending on log volume)
- **New:** Analytics compute (optional: AWS Lambda for batch scoring)
  - Estimated cost: £10–30/month

**Total Infrastructure Incremental Cost:** ~£45–135/month (Phase 2A+B combined)

### Security Reviews & Assessments

| Phase | Security Gate | Assessor | Timeline |
|-------|--------------|----------|----------|
| Phase 1 | Post-implementation review | Internal security team | 2026-04-30 |
| Phase 2 | FIDO2.1 compliance audit | Third-party (TBD) | 2026-07-15 |
| Phase 2A | Penetration test | Third-party (TBD) | 2026-08-30 |
| Phase 2B | Advanced fraud testing | Internal + customer SOC | 2026-11-30 |

### Compliance & Legal Sign-Offs

| Phase | GDPR | eIDAS | NIS2 | DPA Signature |
|-------|------|-------|------|----------------|
| Phase 1 | ✅ | ⏳ (partial) | ⏳ (partial) | ✅ Required before Phase 2 |
| Phase 2 | ✅ | ✅ | ⏳ (partial) | ✅ Refresh if data processing changes |
| Phase 2A | ✅ | ✅ | ✅ | ✅ Refresh (audit logging adds data) |
| Phase 2B | ✅ | ✅ | ✅ | ✅ Refresh (analytics adds data categories) |

---

## Resource Allocation

### Core Team (Recommended)

| Role | Effort | Phase Allocation |
|------|--------|------------------|
| Lead Engineer (full-stack) | 100% | Phase 1: 8–10wks; Phase 2–2B: shared across phases |
| Mobile Engineer | 50% | Phase 1: onramp; Phase 2–2B: primary mobile implementation |
| Backend Engineer | 50% | Phase 1: onramp; Phase 2A/B: rate limiting, audit, fingerprinting |
| Security Specialist | 25% | All phases: threat model, penetration testing, compliance |
| QA Engineer | 30% | Phase 2–2B: biometric testing, security test cases |

**Total FTE:** 2.55–3.0 (2.5–3 person-years distributed across phases)

### Budget Estimate (Inclusive)

| Category | Phase 1 | Phase 2 | Phase 2A | Phase 2B | Total |
|----------|---------|---------|----------|----------|-------|
| Development (salaries) | £15–20k | £18–25k | £15–20k | £18–25k | £66–90k |
| Security reviews | £2–3k | £3–5k | £5–8k | £5–8k | £15–24k |
| Infrastructure | £0k | £0k | £1–2k | £1–2k | £2–4k |
| Third-party services | £0k | £0k | £0k | £2–4k | £2–4k |
| Contingency (20%) | £3–4k | £4–6k | £4–6k | £5–8k | £16–24k |
| **Phase Total** | **£20–27k** | **£25–36k** | **£25–36k** | **£31–47k** | **£101–146k** |

---

## Risk & Contingency Planning

### Schedule Risks

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|-----------|
| Asgardeo API changes (breaking) | Low | High | Monitor Asgardeo release notes; maintain compatibility layer |
| Biometric library instability | Low | High | Thorough lab testing before integration; fallback to password |
| FIDO2.1 compliance discovery delays | Medium | Medium | Early engagement with Asgardeo; third-party auditor lined up |
| Performance issues at scale (Redis) | Low | Medium | Load testing in Phase 2A; auto-scaling configuration |

### Contingency Buffers

- **Phase 2:** +20% (18–24 hours) for biometric testing surprises
- **Phase 2A:** +15% (12–18 hours) for Redis tuning
- **Phase 2B:** +25% (25–40 hours) for ML model training cycles

---

## Success Metrics & Monitoring

### Phase 1 Metrics
- ✅ **Adoption:** 80%+ of eligible users registered
- ✅ **Reliability:** 99.5%+ auth flow success rate
- ✅ **Performance:** Auth flow < 3 seconds (95th percentile)

### Phase 2 Targets
- ✅ **Biometric Success Rate:** > 95%
- ✅ **Biometric Latency:** < 2 seconds (95th percentile)
- ✅ **Adoption:** 70%+ of users enable biometric on first device
- ✅ **FIDO2.1 Compliance:** Third-party audit pass

### Phase 2A Targets
- ✅ **Brute-Force Attacks Blocked:** 100% (rate limiting + lockout effective)
- ✅ **Audit Log Completeness:** 100% (all auth events captured)
- ✅ **Certificate Pinning Effective:** 100% (MITM blocked in lab test)
- ✅ **NIS2 Readiness:** 90%+ of requirements met

### Phase 2B Targets
- ✅ **Fraud Detection Accuracy:** > 95% (TPR > 95%, FPR < 5%)
- ✅ **Liveness Attack Resistance:** > 99%
- ✅ **False Positive Rate:** < 5% of legitimate users

---

## Conclusion

This roadmap provides a phased, risk-managed delivery path to transform authentication from legacy credential-based to modern, standards-compliant FIDO2.1 biometric authentication. By delivering in four phases, we balance rapid value delivery with operational stability and comprehensive security hardening.

**Next Gate:** Phase 1 post-implementation review (2026-04-30). Approval required before Phase 2 commences.

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Next Review Date:** 2026-05-15
