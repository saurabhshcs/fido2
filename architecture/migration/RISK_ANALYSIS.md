# FIDO2 Migration — Risk Analysis & Mitigation
## 10M Customer Migration across 5 European Countries

---

## Executive Summary

This document identifies, assesses, and mitigates risks associated with migrating 10 million customers from legacy ROPC authentication to the FIDO2 PKCE+BFF platform. The analysis covers technical, operational, regulatory, and customer experience risks across five European countries with special attention to Germany's Postpaid SIM customers.

**Risk Acceptance:** This migration is **high-risk** (protocol change, credential re-enrollment, hard cutover potential). Risk is **acceptable** if all mitigations are implemented and monitoring is continuous.

**Critical success factors:**
1. Dual-stack parallel running (no hard cutover)
2. Feature flags enable rapid rollback (< 1 minute)
3. Progressive rollout (% gates per stage)
4. Regulatory approval per country (DPA non-objection)
5. Continuous monitoring (real-time alerting on metrics)

---

## Risk Register

### RISK-001: Authentication Failure at Scale

**Scenario:** PKCE BFF experiences complete failure during Canary stage (1% of Denmark = 3000 users)

**Cause:** Asgardeo PKCE issuer unreachable / network partition / configuration error

**Impact:**
- 3000 users cannot login
- Unable to switch to ROPC fallback (feature flag misconfigured or broken)
- 1–2 hour service degradation
- Customer support 100+ inquiries

**Likelihood:** Medium (Asgardeo is managed service, but configuration is custom)  
**Impact:** High (affects revenue for affected users)  
**Risk score:** 4 × 4 = **16 / 25 (HIGH)**

**Mitigation:**
- [ ] PKCE configuration tested in lab with Asgardeo sandbox before Canary
- [ ] Feature flag kill switch (`auth.pkce.killswitch`) tested weekly
- [ ] Asgardeo API health monitored (synthetic requests every 30s)
- [ ] BFF has local fallback configuration (cached PKCE config, ~1 hour TTL)
- [ ] On-call runbook: if Asgardeo unavailable, activate ROPC fallback flag immediately
- [ ] Asgardeo SLA: 99.9% uptime (reviewed in contract)

**Residual risk:** Low (< 2/25) if mitigations operational  
**Acceptance:** Yes, with continuous monitoring

---

### RISK-002: ROPC Endpoint Disabled Prematurely

**Scenario:** DevOps accidentally disables ROPC endpoint (flag `auth.ropc.disabled.{cc}`) during Stage 3 (Beta) instead of Stage 5 (Cutover)

**Cause:** Human error, wrong flag name in deployment script, unclear documentation

**Impact:**
- 90% of country customers still on ROPC (not yet migrated)
- All new logins → authentication failure
- Massive support volume, potential revenue impact
- 30+ minutes until manual investigation and fix

**Likelihood:** Medium-Low (documented procedures, flag naming conventions)  
**Impact:** Critical (90% of country cannot login)  
**Risk score:** 3 × 5 = **15 / 25 (HIGH)**

**Mitigation:**
- [ ] Flag naming convention clear and documented: `auth.ropc.disabled.{cc}` only after Stage 5 approval
- [ ] ROPC flag change requires approval from two engineers (code review-style)
- [ ] Deployment script has safety check: verify migration percentage >= 90% before disabling ROPC
- [ ] Alert: if ROPC disabled flag changes, immediate notification to SRE on-call
- [ ] Runbook: if ROPC disabled prematurely, re-enable flag immediately (< 30s)
- [ ] Testing: deployment script tested against staging with 100% of traffic

**Residual risk:** Very Low (< 1/25) if safety check automated  
**Acceptance:** Yes

---

### RISK-003: Feature Flag Service Failure (Redis Down)

**Scenario:** Redis cluster fails (hardware failure, network partition, misconfiguration)

**Cause:** Single-region Redis cluster, insufficient monitoring, no automatic failover

**Impact:**
- Feature flags unavailable (who gets PKCE vs ROPC?)
- BFF falls back to in-memory cache (30s old)
- If in-memory cache also stale, BFF defaults to ROPC for all users
- PKCE users cannot reach new auth endpoint
- ROPC users can login normally
- ~10 minutes to restore via manual failover

**Likelihood:** Low (AWS managed ElastiCache, multi-AZ failover)  
**Impact:** High (auth routing decision broken)  
**Risk score:** 2 × 4 = **8 / 25 (MEDIUM)**

**Mitigation:**
- [ ] Redis deployment: AWS ElastiCache with multi-AZ failover enabled (automatic)
- [ ] BFF in-memory cache: 30s TTL with flag pub/sub updates (faster refresh if available)
- [ ] Fallback logic: if Redis unavailable, route to ROPC (safe, not PKCE)
- [ ] Monitoring: Redis latency, connection pool, pub/sub delays
- [ ] Alert: if Redis unavailable > 30s, page on-call
- [ ] Runbook: switch to manual flag management (direct Redis command via secure bastion)
- [ ] Testing: Redis failure simulation in staging, verify failover latency < 2s

**Residual risk:** Low (< 3/25) if monitoring and fallback logic operational  
**Acceptance:** Yes

---

### RISK-004: Database Connection Pool Exhaustion

**Scenario:** During Stage 3 (10% rollout), BFF creates more sessions than database can handle

**Cause:** Session table hit connection pool limits (default 100 connections, all checked out)

**Impact:**
- New PKCE session creation fails
- Feature flag fallback: route to ROPC, but ROPC also uses same database
- Both PKCE and ROPC users cannot create sessions
- Database returns connection timeout (HTTP 503)
- ~15 minutes until on-call increases pool size and restarts BFF

**Likelihood:** Low-Medium (load testing should catch this)  
**Impact:** Critical (auth system down)  
**Risk score:** 2 × 5 = **10 / 25 (MEDIUM-HIGH)**

**Mitigation:**
- [ ] Load testing: simulate Stage 4 (100% rollout) with 2× expected peak traffic
- [ ] Connection pool tuning: set max connections to 200 (2× typical), monitor utilisation
- [ ] Database monitoring: alert if connection pool > 80% utilisation
- [ ] Auto-scaling: RDS read replicas for session queries (read-heavy)
- [ ] Session TTL: expire old sessions (30 days) to prevent table bloat
- [ ] Testing: connection pool exhaustion simulation, verify graceful degradation (queue + retry)

**Residual risk:** Low (< 2/25) if load testing and auto-scaling operational  
**Acceptance:** Yes

---

### RISK-005: Asgardeo PKCE Configuration Drift

**Scenario:** Asgardeo configuration changes (issuer URL, scope, response type) not reflected in BFF or mobile app

**Cause:** Manual configuration, no IaC (Infrastructure-as-Code), config versioning gap

**Impact:**
- BFF sends requests with old issuer URL / scope
- Asgardeo rejects with "invalid_request" or "invalid_scope"
- PKCE flow fails silently (not immediately obvious why)
- Error rate spike during Canary stage
- 2–4 hours to diagnose configuration drift

**Likelihood:** Medium (manual configuration prone to drift)  
**Impact:** High (auth failure, customer support)  
**Risk score:** 3 × 4 = **12 / 25 (HIGH)**

**Mitigation:**
- [ ] Infrastructure-as-Code: Asgardeo config version-controlled (GitHub), reviewed before deployment
- [ ] Config versioning: BFF reads from `.env.{country}` files, version-controlled
- [ ] Config validation: BFF startup validates Asgardeo configuration (test issuer connectivity)
- [ ] Monitoring: track PKCE errors by error code, alert on "invalid_scope" spike
- [ ] Testing: integration tests verify PKCE flow with live Asgardeo configuration
- [ ] Approval: Asgardeo config changes require review by two engineers

**Residual risk:** Low (< 2/25) if IaC and validation operational  
**Acceptance:** Yes

---

### RISK-006: Legacy Biometric Users Friction (2M Users)

**Scenario:** 2M users accustomed to legacy biometric forced to use password during Phase 1 migration

**Cause:** Legacy biometric cannot be migrated (hardware-bound keys), must re-enroll in Phase 2

**Impact:**
- 2M users perceive regression: "Biometric taken away, now forced to use password"
- Support inquiries: "Where did my fingerprint login go?"
- Churn risk: 2–5% of affected users switch to competitors
- Revenue loss: 2% × 2M × £10 ARPU = £400K annual loss

**Likelihood:** High (unavoidable technical constraint)  
**Impact:** Medium (customer satisfaction, churn, support)  
**Risk score:** 5 × 3 = **15 / 25 (HIGH)**

**Mitigation:**
- [ ] Communication: email to 2M users, explain why biometric is temporarily unavailable (security improvement)
- [ ] Timeline: clearly state "Biometric returns in next app update (4 weeks)"
- [ ] In-app UI: banner explaining deprecation, link to FAQ / support
- [ ] FAQ: "Why was my biometric removed? What's FIDO2? When is it back?"
- [ ] Incentive: bonus loyalty points / account credit for early Phase 2 biometric enrollment
- [ ] Support training: CS team briefed on legacy biometric sunset, talking points
- [ ] Monitoring: NPS score for 2M users, target < 3-point drop in migration period
- [ ] Phase 2 rollout: accelerate for 2M cohort, enroll in FIDO2 as priority

**Residual risk:** Medium (< 8/25) if communication clear and Phase 2 timely  
**Acceptance:** Yes, with customer retention monitoring

---

### RISK-007: Germany Postpaid SIM Billing Disruption

**Scenario:** Postpaid SIM customer cannot authenticate during ROPC deprecation (Stage 5, Germany)

**Cause:** ROPC endpoint disabled, customer hasn't migrated to PKCE, session expires

**Impact:**
- Customer cannot login to account
- Cannot pay bill, view account, update payment method
- Billing system flags account as inactive, payment attempt fails
- Account subject to suspension / late fees
- Customer initiates payment dispute, chargebacks
- Revenue loss + compliance issue (contract violation)

**Likelihood:** Low-Medium (postpaid customers more engaged, app usage higher)  
**Impact:** Critical (contract violation, regulatory issue with BaFin)  
**Risk score:** 3 × 5 = **15 / 25 (HIGH)**

**Mitigation:**
- [ ] Identification: flag Postpaid SIM customers in database, extra monitoring
- [ ] Pre-cutover: target Postpaid SIM users with app update push notification (2 weeks before)
- [ ] Mandatory update: force app update for Postpaid SIM customers by Stage 5 Week 1
- [ ] Fallback: if Postpaid SIM customer cannot authenticate, allow ROPC fallback (flag override)
- [ ] Billing integration: auth failure = automatic billing grace period (no suspension for 7 days)
- [ ] Monitor: Postpaid SIM auth failure rate, alert if > 0.5%
- [ ] BaFin notification: pre-notify BaFin of migration, mitigation plan, commit to zero billing disruption
- [ ] Testing: Postpaid SIM auth flow tested end-to-end with billing system integration

**Residual risk:** Low (< 2/25) if fallback and billing integration operational  
**Acceptance:** Yes, with BaFin approval

---

### RISK-008: Device Fingerprinting False Positives

**Scenario:** User upgrades iOS version or installs security update, device fingerprint changes

**Cause:** Device fingerprinting includes OS version: `SHA256(OS + Model + AppVersion + DeviceID + CertHash)`

**Impact:**
- Legitimate user's fingerprint mismatch detected
- Session invalidated, MFA required (email OTP)
- User frustrated: "Why do I need to verify again? It's my device!"
- Support volume: 5% of migrated users affected by OS updates (device update cycle ~6 months)
- Churn risk: 0.5–1% of affected users

**Likelihood:** High (OS updates frequent, especially security patches)  
**Impact:** Medium (UX friction, support burden)  
**Risk score:** 5 × 3 = **15 / 25 (HIGH)**

**Mitigation:**
- [ ] Fingerprinting algorithm: exclude OS version (use major version only, e.g., iOS 17, not 17.4.1)
- [ ] Alternative: use model + app version + device ID only (more stable)
- [ ] MFA on mismatch: email OTP (less friction than full re-auth)
- [ ] UX: explain to user "Device security update detected, please verify"
- [ ] Monitoring: device fingerprint mismatch rate, target < 1%
- [ ] Recovery: user can re-enroll device with one tap (refresh fingerprint)
- [ ] Testing: simulate OS update, verify fingerprint algorithm response

**Residual risk:** Low (< 3/25) if fingerprinting algorithm tuned correctly  
**Acceptance:** Yes, with monitoring

---

### RISK-009: FIDO2 Biometric Enrollment Failure (Phase 2)

**Scenario:** 20% of users attempt FIDO2 enrollment during Phase 2, but fail (biometric setup fails)

**Cause:** Older devices with outdated hardware, user biometric not recognised, Asgardeo attestation timeout

**Impact:**
- Enrollment failure, user reverts to password
- Users perceive biometric as unreliable: "It didn't work, back to password forever"
- Adoption target (80% enrollment rate) not met
- Revenue impact: biometric is customer-facing feature, non-adoption = product regression

**Likelihood:** Medium (some devices incompatible, hardware variance)  
**Impact:** Medium (adoption metrics, feature viability)  
**Risk score:** 4 × 3 = **12 / 25 (HIGH)**

**Mitigation:**
- [ ] Lab testing: FIDO2 enrollment tested on 50+ devices (iOS 14–18, Android 11–14) before Phase 2
- [ ] Device compatibility: check device minimum specs (biometric hardware, OS version)
- [ ] Failure handling: if attestation fails, allow retry + fallback to password (no blocking)
- [ ] User feedback: "Enrollment didn't work? Here's why + next steps" with support link
- [ ] Monitoring: FIDO2 enrollment success rate, target > 95%, alert if < 90%
- [ ] Asgardeo SLA: attestation verification < 2s, timeout alert if > 5s
- [ ] Post-Phase 2: analysis of failed enrollments, target devices for Phase 2B hardening

**Residual risk:** Low (< 3/25) if lab testing comprehensive  
**Acceptance:** Yes

---

### RISK-010: Regulatory Approval Delays

**Scenario:** DPA (e.g., CNIL France) requests additional documentation before approving Phase 1 Canary stage

**Cause:** Data processing novel (PKCE, device fingerprinting), DPA wants extended assessment

**Impact:**
- Canary stage delayed 2–4 weeks
- Overall rollout schedule delayed proportionally
- Phase 2 (biometric) delayed, business targets missed
- Project cost + team morale impact

**Likelihood:** Medium-Low (DPAs becoming more responsive, but complex cases exist)  
**Impact:** Medium (schedule impact)  
**Risk score:** 3 × 3 = **9 / 25 (MEDIUM)**

**Mitigation:**
- [ ] Early engagement: contact each DPA 6 weeks before Canary stage (not day-of)
- [ ] Documentation: prepare DPIA (Data Protection Impact Assessment) per country
- [ ] Data flow: provide detailed data flow diagram (customer data → BFF → Asgardeo → Redis → DynamoDB)
- [ ] Retention: clearly state session expiry (15–90 days max), audit log retention (90 days)
- [ ] Security controls: document PKCE, TLS, rate limiting, encryption
- [ ] Precedent: reference other telecoms companies with FIDO2 (establish this is industry standard)
- [ ] Escalation: if DPA delay > 2 weeks, escalate to Legal + Product for senior contact
- [ ] Parallel path: start Canary stage with limited subset (internal employees) while DPA finalizes

**Residual risk:** Low (< 2/25) if early engagement and documentation thorough  
**Acceptance:** Yes

---

### RISK-011: Mobile App Update Adoption Gaps

**Scenario:** 15% of customers do not update to v2.0 by Week 8 (ROPC deprecation deadline)

**Cause:** User not checking app store, notification noise, update not triggered automatically

**Impact:**
- 15% × 10M = 1.5M users cannot login after ROPC deprecation
- Support avalanche: 1M+ inquiries
- Revenue impact: customers cannot access service
- Regulatory issue: accessibility requirement (not locking out users)

**Likelihood:** Medium (forced app updates not 100% effective)  
**Impact:** Critical (1.5M users)  
**Risk score:** 4 × 5 = **20 / 25 (CRITICAL)**

**Mitigation:**
- [ ] Soft launch: v2.0 available 4 weeks before Week 8 deadline
- [ ] Multi-channel marketing: email, SMS, in-app banner, push notification
- [ ] Incentive: loyalty bonus for early update (e.g., "Update by Week 6, get 50 loyalty points")
- [ ] In-app enforcement: app check version on launch, display "App update required" banner
- [ ] Forced update: restrict login if version < v2.0 by Week 8
- [ ] Staged rollout: force update for 10% of users Week 6, 50% Week 7, 100% Week 8
- [ ] Fallback: keep ROPC endpoint alive (unpublished) for 2 weeks past Week 8, for emergency cases
- [ ] Monitoring: app update adoption rate (% of users on v2.0+), target 90% by Week 7
- [ ] Support: setup automated reply for "I can't login": "Please update app from App Store/Play Store"

**Residual risk:** Low (< 2/25) if forced update and monitoring operational  
**Acceptance:** Yes

---

### RISK-012: FIDO2 Counter Mismatch (Cloning Detection False Positive)

**Scenario:** User authenticates with FIDO2 biometric, counter validation rejects credential as cloned

**Cause:** Asgardeo counter value out of sync with device (clock skew, offline assertion)

**Impact:**
- User cannot authenticate with FIDO2 biometric
- Session blocked as potential security threat
- User forced to use password fallback
- Trust in FIDO2 broken: "It worked yesterday, why not today?"
- Churn risk for premium FIDO2-reliant users

**Likelihood:** Low (counter strictly increasing, clock skew minimal)  
**Impact:** High (credential unusable, UX broken)  
**Risk score:** 2 × 4 = **8 / 25 (MEDIUM)**

**Mitigation:**
- [ ] Counter validation: allow 10-minute clock skew window (Asgardeo configuration)
- [ ] Offline handling: Asgardeo queues assertions if offline, syncs counter on reconnect
- [ ] Fallback: if counter mismatch, offer password authentication (no blocking)
- [ ] User education: explain counter is anti-cloning protection, not a threat
- [ ] Monitoring: counter mismatch rate, alert if > 0.1%
- [ ] Recovery: user can re-enroll credential if counter fails (one-tap recovery)
- [ ] Testing: offline authentication simulation, verify counter sync on reconnect

**Residual risk:** Very Low (< 1/25) if counter validation tuned  
**Acceptance:** Yes

---

### RISK-013: Rate Limiting Over-Aggressive (Phase 2A)

**Scenario:** Rate limiting thresholds too strict (5 attempts / 15 minutes), blocks legitimate users

**Cause:** Configuration carried from lab to production without real-world tuning

**Impact:**
- Legitimate users with password typos locked out for 30 minutes
- Support volume: "I'm locked out for no reason"
- Customer frustration, churn risk (1–2% of affected users)
- Competitive disadvantage: competitors allow more attempts

**Likelihood:** Medium (rate limiting thresholds empirical, tuning required)  
**Impact:** Medium (UX, support, churn)  
**Risk score:** 4 × 3 = **12 / 25 (HIGH)**

**Mitigation:**
- [ ] Threshold tuning: measure real-world failed attempt distribution before finalizing
- [ ] Config flexibility: rate limiting thresholds configurable per country (via feature flags)
- [ ] Monitoring: failed attempt rate, lockout rate, track legitimate vs attack patterns
- [ ] Alert: if lockout rate > 2% of authentication attempts, trigger investigation
- [ ] Feedback loop: after Phase 2A Week 4, assess lockout rate, adjust thresholds if needed
- [ ] CAPTCHA: display CAPTCHA after 3 failed attempts (not 5), reduces friction if threshold triggers
- [ ] Testing: synthetic failed attempts, verify lockout behaves as configured

**Residual risk:** Low (< 3/25) if monitoring and tuning operational  
**Acceptance:** Yes

---

### RISK-014: Multi-Tenant Data Leakage (Per-Country Asgardeo Instances)

**Scenario:** PKCE configuration for Germany points to France Asgardeo issuer by mistake

**Cause:** Configuration error (copy-paste), no validation in BFF startup

**Impact:**
- German users authenticate against France issuer
- Access token contains France issuer URL (wrong tenant)
- Session created with France credentials / tenant context
- User can potentially access France-specific data / features
- Data leakage, regulatory violation (CNIL + BfDI both violated)
- Incident response, potential fine, customer trust damage

**Likelihood:** Low (obvious configuration error, caught in testing)  
**Impact:** Critical (data leakage, regulatory violation)  
**Risk score:** 2 × 5 = **10 / 25 (MEDIUM-HIGH)**

**Mitigation:**
- [ ] Configuration validation: BFF startup validates issuer URL matches country (e.g., Germany issuer must contain "de" or "germany")
- [ ] Issuer validation: send test OIDC discovery request on startup, verify issuer URL in response
- [ ] IaC verification: configuration files checked by second engineer before deploy
- [ ] Testing: per-country Asgardeo instance tested with correct issuer URL
- [ ] Monitoring: audit logs, track issuer URL for each authentication (alert if unexpected issuer)
- [ ] Tenant isolation: Asgardeo RBAC ensures users cannot cross issuer boundaries (Asgardeo enforces)
- [ ] Contract: Asgardeo SLA explicitly forbids multi-tenant data leakage

**Residual risk:** Very Low (< 1/25) if validation automated  
**Acceptance:** Yes

---

### RISK-015: Session Token Exposure in Logs

**Scenario:** BFF developer logs session token by mistake (debug logging left in production)

**Cause:** Debug code accidentally committed to main branch, production deployment includes logging

**Impact:**
- Session tokens logged in application logs (plaintext, immutable)
- Tokens accessible to support staff, DevOps, anyone with log access
- Token theft risk: attacker steals token from logs, uses for account access
- GDPR violation: customer authentication tokens logged without explicit consent
- Incident response, regulatory fine, customer notification

**Likelihood:** Low-Medium (code review should catch, but human error possible)  
**Impact:** Critical (token exposure)  
**Risk score:** 3 × 5 = **15 / 25 (HIGH)**

**Mitigation:**
- [ ] Code review: require second engineer review of all authentication code (no logging tokens)
- [ ] Linting: static analysis tool (e.g., Snyk, CodeQL) flags token logging patterns
- [ ] Testing: automated test logs all auth flows, fails if tokens appear in logs
- [ ] Sampling: random sampling of logs in production, security team reviews weekly
- [ ] Rotation: session token lifecycle < 24 hours, token expiry reduces exposure window
- [ ] Encryption: logs encrypted at rest and in transit (TLS)
- [ ] Access control: log access restricted to on-call engineers (not support staff)
- [ ] Monitoring: alert if token patterns appear in logs

**Residual risk:** Low (< 2/25) if code review and testing operational  
**Acceptance:** Yes

---

## Risk Matrix

```
Impact →
         Low      Medium    High      Critical
 5       ■ RISK   ■ RISK   ■ RISK   ⚠ RISK
         003      002      007      004
         002      012      012      008
                  008      010      013
Low  4   
         
         ■ RISK   ■ RISK   ⚠ RISK   🔴 RISK
Medium 3  006      001      002      015
         007      003      011      009
         010      014      006
         
 2       ■ RISK   ■ RISK   ⚠ RISK
         014      005      014
         
Low  1   
         ■ RISK
         ■ RISK

Legend: ■ = Low Risk (< 5 residual), ⚠ = Medium (5–10), 🔴 = High (> 10)
```

---

## Critical Risks (P1) — Require Immediate Mitigation

| Risk ID | Title | Severity | Mitigation Status |
|---------|-------|----------|------------------|
| RISK-011 | Mobile app update adoption gaps | CRITICAL | Requires forced update + monitoring |
| RISK-004 | Database connection pool exhaustion | CRITICAL | Requires load testing + auto-scaling |
| RISK-007 | Germany Postpaid SIM billing disruption | CRITICAL | Requires billing integration + fallback |
| RISK-015 | Session token exposure in logs | CRITICAL | Requires code review + linting |

---

## Incident Response Procedures

### P1: Authentication System Down

**Symptoms:**
- Auth error rate > 2% (sustained > 5 minutes)
- ROPC and PKCE both failing
- Asgardeo unreachable or misconfigured

**Response timeline:**
- 0 min: Page on-call SRE (PagerDuty)
- 2 min: Begin war room, declare incident
- 5 min: Enable manual bypass (feature flag override, route all traffic to ROPC)
- 10 min: Root cause investigation (Asgardeo status? BFF deployment? Database?)
- 30 min: Rollback or fix deployed
- 1 hour: Post-incident: what happened, why, how to prevent

**Approval:** On-call SRE can declare P1 independently, no approval required

---

### P2: High Error Rate (< 1%, > 30 min)

**Symptoms:**
- Auth error rate 0.5–1%
- Some users cannot login, most unaffected
- Specific error code pattern (e.g., timeout, invalid_scope)

**Response timeline:**
- 0 min: Alert escalates to SRE
- 5 min: Investigate: which endpoint? which country? which auth method?
- 15 min: If not resolved, disable problematic stack (rollback flag)
- 30 min: Root cause analysis
- 1 hour: Fix deployed, monitor for 24 hours

**Approval:** Escalate to Engineering Lead if flag rollback required

---

### P3: Customer-Reported Issue (Isolated)

**Symptoms:**
- Single user or small cohort (< 10 users) cannot authenticate
- No systematic error pattern
- Support ticket submitted

**Response timeline:**
- 0 min: Support escalates to Engineering
- 1 hour: Investigation, customer context
- 4 hours: Diagnosis, workaround provided
- 24 hours: Fix (if applicable)

**Approval:** Engineering team handles, no escalation required

---

## Residual Risk Acceptance Statement

**Residual Risk:** After all mitigations implemented, residual risk is **LOW to MEDIUM** (average residual score: ~3/25)

**Acceptable:** Yes, risk is acceptable if:
1. ✅ All mitigations (marked [ ]) implemented and tested
2. ✅ Monitoring dashboard operational with alerts
3. ✅ Incident response runbooks reviewed and tested
4. ✅ Team training completed (SRE, engineering, support)
5. ✅ DPA approval obtained per country
6. ✅ Kill switch procedures validated (< 1 minute to execute)

**Risk owner:** CTO / Engineering Lead  
**Review cadence:** Weekly during migration, monthly post-cutover (1 year)

---

## Conclusion

This migration carries inherent risk due to the fundamental protocol change (ROPC → PKCE) and credential re-enrollment requirement (legacy biometric → FIDO2). However, with comprehensive mitigation, defensive feature flag architecture, and continuous monitoring, residual risk is **acceptable and manageable**.

**Success depends on:**
1. **Parallel running** (not hard cutover) — enables immediate rollback if issues arise
2. **Progressive rollout** with go/no-go gates per stage — catches issues at small scale before they affect millions
3. **Regulatory approval** per country before each stage — ensures compliance
4. **Continuous monitoring** with real-time alerting — enables rapid incident response
5. **Kill switches** at multiple levels (flag, BFF deployment, feature) — ensures options always available

**Next step:** Review and approve all mitigation strategies with stakeholders. Proceed to Phase 1 internal testing if accepted.

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Ready for Risk Acceptance Review  
**Approval Gate:** CTO, Security Lead, Risk Officer
