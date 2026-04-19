# FIDO2 Authentication Platform — Migration Strategy
## 10M Customer Migration across 5 European Countries

---

## Executive Summary

This document governs the phased migration of 10 million customers from legacy Resource Owner Password Credentials (ROPC) integration to the new FIDO2 passwordless authentication platform across five European countries: Denmark, Netherlands, France, Germany, and United Kingdom.

**Scope:** Phase 1 (PKCE email+password) and Phase 2 (FIDO2 biometric) migration  
**Duration:** 12 weeks per country (5 countries × 12 weeks = 60 weeks staggered)  
**Customers affected:** All 10M active users; 2M require legacy biometric re-enrollment  
**Risk level:** High (protocol change, credential re-enrollment); mitigated by dual-stack parallel running + feature flags

**Migration Principles:**
1. **Zero mandatory downtime** — ROPC and PKCE coexist during transition
2. **Granular control** — Feature flags enable country-by-country, segment-by-segment rollout
3. **Defensive defaults** — All new auth flows disabled until explicitly enabled per country
4. **Graceful degradation** — Auth failure → fallback to ROPC; never orphan customer mid-session
5. **Regulatory compliance** — Per-country DPA approval before ROPC deprecation
6. **Legacy biometric handling** — Two-step migration (password first, then biometric re-enrollment)

---

## Current vs Target State

### Current State Architecture (ROPC)

```
Mobile App (v1.x)
    │ POST username + password (cleartext over HTTPS)
    ├─────────────────────────────────────────────────────────────┐
    │                                                              │
    ▼                                                              ▼
Legacy Auth Server                                      WSO2 Asgardeo (ROPC)
[Proprietary, insecure]                                └─ ROPC token endpoint
│                                                       RFC 6749 §4.3 (deprecated)
├─ No PKCE protection
├─ No rate limiting
├─ Legacy biometric (2M users)
│  └─ Proprietary implementation, unencrypted keys
│  └─ No attestation verification
│  └─ Vulnerable to cloning, spoofing
└─ Sessions: unencrypted, no device binding
    └─ ~30 day duration
    └─ Session token exposed in response body (insecure)
```

**Vulnerabilities:**
- ROPC transmits username + password to token endpoint (credential exposure risk)
- No PKCE means authorization code interception fatal
- Legacy biometric: unencrypted credential storage, no anti-cloning protection
- Session tokens exposed in response body (mobile logging risk)
- No audit trail
- No rate limiting (brute-force vulnerable)

### Target State Architecture (Phase 1 + Phase 2)

```
Mobile App (v2.x+) — PKCE via BFF → FIDO2 biometric

Stage A: Phase 1 (PKCE email+password)
Mobile App (updated)
    │ PKCE code + verifier (never shared)
    ├─────────────────────────────────────────────────────────────┐
    │                                                              │
    ▼                                                              ▼
    BFF (Express.js + OAuth 2.0)                   WSO2 Asgardeo (OIDC)
    ├─ Orchestrates PKCE flow                      └─ Issuer per country
    ├─ Verifier server-side (never exposed)        └─ Credential-less auth
    ├─ Session management                          └─ HttpOnly cookies
    ├─ Rate limiting (5/15min)                      └─ RFC 7636 compliant
    ├─ Device fingerprinting                       └─ OAuth 2.0 + OIDC
    └─ Immutable audit logging

Session Storage (Phase 1: in-memory)              (Phase 2A: Redis)
    ├─ HttpOnly, Secure, SameSite=Strict cookies
    ├─ 15–90 day configurable duration (env var)
    ├─ Device fingerprint binding
    └─ Sliding window renewal on activity

Stage B: Phase 2 (FIDO2 biometric)
Mobile App (v3.x+) + FIDO2 library
    │ Biometric prompt (Touch ID / Face ID)
    ├─────────────────────────────────────────────────────────────┐
    │                                                              │
    ▼                                                              ▼
    BFF (Express.js + WebAuthn)                  WSO2 Asgardeo (FIDO2.1)
    ├─ FIDO2 assertion verification               └─ Credential attestation
    ├─ Cloning protection (counter checks)        └─ Hardware-backed keys
    ├─ Adaptive MFA triggers                      └─ Liveness detection (2B)
    └─ Session elevation                         └─ Device binding
```

**Improvements (Phase 1):**
- ✅ PKCE protection: authorization code not transmitted over network
- ✅ Server-side session management: HttpOnly, Secure cookies
- ✅ BFF orchestration: tokens never exposed to client
- ✅ Rate limiting: brute-force protected (5 attempts/15min)
- ✅ Audit logging: comprehensive event trail
- ✅ Device fingerprinting: session bound to device

**Improvements (Phase 2):**
- ✅ FIDO2.1 biometric: hardware-backed keys, cloning detection
- ✅ Passwordless: no credential exposure vectors
- ✅ Liveness detection (2B): spoofing resistant > 99%
- ✅ Adaptive MFA: risk-based authentication strength
- ✅ DPoP binding (2B): token theft ineffective

---

## Migration Architecture

### Dual-Stack Parallel Running

During Phase 1 migration, both ROPC and PKCE stacks operate simultaneously:

```
                     BFF Entry Point
                           │
            ┌──────────────┴──────────────┐
            ▼                             ▼
    Feature Flag Check             Feature Flag Check
    [country enabled?]             [country disabled]
            │                             │
    Feature Flag Check                   ▼
    [segment % rollout]          Legacy ROPC Handler
            │                    (unchanged)
            ├─ YES (%) ──┐               │
            │            │               │
            └─ NO ───────┼───────────────┤
                         ▼               ▼
                   PKCE Handler    Asgardeo ROPC
                   [new flow]      Endpoint
                         │               │
                         └───────┬───────┘
                                 ▼
                        WSO2 Asgardeo
                    [PKCE issuer per country]
                    [ROPC endpoint legacy]
```

**Routing logic (BFF middleware):**

```typescript
async function authRouter(req, res) {
  const { country, userId } = extractRequestContext(req);
  
  // Check if new auth is enabled for this country
  const countryEnabled = await flags.get(`auth.migration.country.${country}`);
  if (!countryEnabled) {
    return handleROPC(req, res); // Legacy path, unchanged
  }
  
  // Check if user is in rollout segment
  const segmentPercent = await flags.get(`auth.migration.segment.${country}`);
  const userHashBucket = hash(userId) % 100;
  if (userHashBucket >= segmentPercent) {
    return handleROPC(req, res); // Not yet selected for new flow
  }
  
  // Check kill switches
  if (await flags.get('auth.pkce.killswitch')) {
    return handleROPC(req, res); // Emergency: revert to ROPC
  }
  
  // New auth stack
  return handlePKCE(req, res);
}
```

### Feature Flag Evaluation

**Flag evaluation layer:** BFF Redis (Phase 2A infrastructure) with in-memory cache (30s TTL)

Flags are:
- ✅ Server-side only (security-critical, not client-trusted)
- ✅ Evaluated at BFF entry point (before routing)
- ✅ Cached in-memory (30s) to avoid Redis latency on every request
- ✅ Force-refreshed if Redis flag value changes (pub/sub event)
- ✅ Fallback to previous cache value if Redis unavailable (graceful degradation)

---

## Country Rollout Timeline

### Phase Timeline Overview

```
Week      0         4         8         12        16        20        24        28        32        36        40        ...
│────────────────────────────────────────────────────────────────────────────────────────────────────────────────────→

Denmark        [Stage 1:I]──[S2:C]──[S3:B]──[S4:P]──[S5:CO]
               └─────────────────────────────────────────┘ 12 weeks (Weeks 0–12)

Netherlands              └─[S1:I]──[S2:C]──[S3:B]──[S4:P]──[S5:CO]
                         └────────────────────────────────────┘ 12 weeks (Weeks 4–16)

France                          └─[S1:I]──[S2:C]──[S3:B]──[S4:P]──[S5:CO]
                                └────────────────────────────────────┘ 12 weeks (Weeks 8–20)

Germany                              └─[S1:I]──[S2:C]──[S3:B]──[S4:P]──[S5:CO]
                                     └────────────────────────────────────┘ 12 weeks (Weeks 12–24)

UK                                       └─[S1:I]──[S2:C]──[S3:B]──[S4:P]──[S5:CO]
                                         └────────────────────────────────────┘ 12 weeks (Weeks 16–28)

Legend: I=Internal, C=Canary, B=Beta, P=Progressive, CO=Cutover
Total staggered duration: ~28 weeks (7 months) all countries live
```

### Rollout Stages per Country

Each country follows a five-stage rollout with explicit go/no-go criteria:

#### Stage 1: Internal Testing (Weeks 0–2)

**Participants:** Engineering team + internal users (employees, family)  
**Traffic:** 0.1% of country customer base (300–4500 users depending on country)  
**Duration:** Minimum 2 weeks  
**Metrics baseline:** Establish error rate, latency, session creation/renewal rates

| Metric | Target | Acceptable | Failure |
|--------|--------|-----------|---------|
| Auth error rate | < 0.1% | < 0.3% | ≥ 0.5% |
| P95 auth latency | < 2000ms | < 2500ms | ≥ 3000ms |
| Session creation success | > 99.9% | > 99.7% | ≤ 99.5% |
| Critical bugs | 0 | 0 | ≥ 1 |

**Go/No-Go Gate:**
- [ ] All metrics within target
- [ ] Zero P1 (authentication failure) incidents
- [ ] QA sign-off: happy path + 5 exception scenarios tested
- [ ] Security review: PKCE implementation verified
- [ ] Product sign-off: UX acceptable

---

#### Stage 2: Canary Rollout (Weeks 2–4)

**Participants:** Random 1% of country customers  
**Traffic:** 1% of country base  
**Duration:** 2 weeks minimum  
**Focus:** Real-world traffic patterns, geographic diversity, device types

| Metric | Target | Acceptable | Failure |
|--------|--------|-----------|---------|
| Auth error rate | < 0.2% | < 0.3% | ≥ 0.5% |
| P95 auth latency | < 2000ms | < 2500ms | ≥ 3000ms |
| Session failure rate | < 0.1% | < 0.2% | ≥ 0.3% |
| ROPC fallback rate | < 2% | < 5% | ≥ 10% |
| Billing system impact | None | None | Any errors |
| Mobile crash rate | < 0.05% | < 0.1% | ≥ 0.2% |

**Monitoring:** Real-time dashboard with alerts on:
- Error rate > 0.5% (any 5-min window)
- Latency P95 > 3000ms (sustained)
- Session creation failure > 0.3%
- Billing system errors
- Mobile app crash reports

**Go/No-Go Gate:**
- [ ] All metrics within acceptable range
- [ ] GDPR/DPA preliminary assessment: no objection
- [ ] Zero critical auth failures
- [ ] Postpaid SIM customers (Germany): zero billing impact
- [ ] Product sign-off: proceed to Limited Beta
- [ ] Fallback to Stage 1 if failures detected

If **NO-GO:** Disable flag, investigate, rollback, re-plan.

---

#### Stage 3: Limited Beta (Weeks 4–6)

**Participants:** Random 10% of country customers  
**Traffic:** 10% of country base  
**Duration:** 2 weeks minimum  
**Focus:** Scale testing, edge cases, performance under load

| Metric | Target | Acceptable | Failure |
|--------|--------|-----------|---------|
| Auth error rate | < 0.3% | < 0.5% | ≥ 0.7% |
| P95 auth latency | < 2000ms | < 2500ms | ≥ 3000ms |
| Session failure rate | < 0.1% | < 0.2% | ≥ 0.3% |
| ROPC fallback rate | < 2% | < 5% | ≥ 10% |
| Database connection pool utilisation | < 70% | < 80% | ≥ 90% |

**Go/No-Go Gate:**
- [ ] All metrics within acceptable range
- [ ] Database load testing: no saturation under projected Phase 4 load
- [ ] Redis store operational (Phase 2A), no connection failures
- [ ] DPA formal approval: proceed to progressive rollout
- [ ] Security: rate limiting effective (verified with test attack)
- [ ] Compliance: audit logging 100% complete
- [ ] Fallback to Stage 2 if major issues

If **NO-GO:** Disable flag, investigate, rollback to Stage 2 or 1.

---

#### Stage 4: Progressive Rollout (Weeks 6–10)

Gradual increase in customer percentage:

| Week | Rollout % | Cumulative Users | Metrics Gate |
|------|-----------|------------------|-------------|
| 6 | 25% | Country base × 0.25 | Hour-by-hour error rate < 0.5% |
| 7 | 50% | Country base × 0.50 | 24-hour error rate < 0.5% |
| 8 | 75% | Country base × 0.75 | 48-hour error rate < 0.5% |
| 9 | 100% | Country base × 1.00 | 1-week error rate < 0.5% |

**Abort gate:** If any percentage increment shows error rate ≥ 0.7%, pause and investigate.

### Stage 5: ROPC Deprecation & Cutover (Week 12)

**All new users → PKCE** (flag: `auth.migration.country.{cc}` = 100%)  
**Existing ROPC sessions → graceful transition**

Disable ROPC for new logins via flag: `auth.ropc.disabled.{cc}`

**Policy:**
- New login attempts → ROPC endpoint → HTTP 410 GONE, redirect to PKCE login
- Existing ROPC sessions → remain valid until natural expiry (max 30 days Phase 1, then force re-auth)
- Session re-auth → always use PKCE, never ROPC again
- Fallback: BFF still accepts ROPC if catastrophic PKCE failure (manual flag override)

**Timeline per country:**
- Denmark: Week 12 (end of 3rd month Q1 2026)
- Netherlands: Week 16 (end of 4th month, early Q2 2026)
- France: Week 20 (mid Q2 2026)
- Germany: Week 24 (early Q3 2026) — delayed 4 weeks due to Postpaid SIM risk assessment
- UK: Week 28 (late Q3 2026) — largest customer base, delayed additional 4 weeks

---

## Legacy Biometric User Migration (2M Users)

### Two-Step Migration Path

**Step 1: Phase 1 Migration** (parallel with PKCE rollout)

2M legacy biometric users experience:
1. **App update available** (push notification, in-app banner)
2. **Updated app** → login screen shows both:
   - "Legacy Fingerprint" (deprecated, greyed out)
   - "Email & Password" (new, highlighted)
3. **User chooses email+password**
4. **Session created** via PKCE flow
5. **In-app UI note:** "Legacy biometric no longer available. Use password for now. Biometric will return in the next app update."

**Legacy biometric endpoint:** Disabled in Phase 1 (returns HTTP 410 GONE)  
**Fallback:** Force email+password login

**Customer experience:**  
- ✅ No service interruption (password auth available immediately)
- ✅ Biometric re-enrollment opt-in (not mandatory until Phase 2A security hardening)
- ⚠️ Friction: one additional password entry until Phase 2 available

---

**Step 2: Phase 2 Migration** (FIDO2 biometric enrollment)

Phase 2 deployment (target 4 weeks after Phase 1 stable):

1. **Updated app (v3.x)** includes FIDO2 library
2. **Post-login prompt:** "Add Biometric for faster login? [Set Up Now] [Remind Later]"
3. **Enrollment flow:** FIDO2 attestation challenge/response
4. **Success:** Credential stored in Asgardeo, bound to device
5. **User can now:** Use FIDO2 biometric for login

**Requirements:**
- [ ] Asgardeo FIDO2.1 endpoint operational
- [ ] Device attestation verified (Asgardeo handles validation)
- [ ] Session bound to device fingerprint (Phase 2A)
- [ ] MFA fallback if biometric fails (PKCE email+password)

---

## App Update Strategy

### Update Channels

**Mobile app versioning:**
- **v2.0** (Phase 1): PKCE support, deprecated legacy biometric UI, password login primary
- **v3.0** (Phase 2): FIDO2 library integrated, biometric enrollment flow, WebAuthn support
- **v3.1+** (Phase 2A/B): Rate limiting, device fingerprinting, audit logging

### Distribution Strategy

**Mandatory updates (staged force-update):**

| Country | v2.0 Release | v2.0 Mandatory Deadline | v3.0 Release | v3.0 Mandatory Deadline |
|---------|-------------|----------------------|-----------|-----------------------|
| Denmark | Week 0 | Week 8 (before ROPC deprecation) | Week 6 | Week 12 |
| Netherlands | Week 2 | Week 10 | Week 8 | Week 16 |
| France | Week 4 | Week 12 | Week 10 | Week 20 |
| Germany | Week 6 | Week 14 | Week 12 | Week 22 |
| UK | Week 8 | Week 16 | Week 14 | Week 26 |

**Distribution mechanics:**
1. **Soft launch** (Week 0): v2.0 available on App Store / Play Store, optional
2. **In-app prompt** (Week 2): Prompt users to update, optional
3. **Forced update** (Week 8): Prevent login if version < v2.0, users forced to update or blocked

**Percentage rollout during soft launch** (to catch bugs early):
- Week 0: 5% of users can download
- Week 1: 25% of users
- Week 2: 100% available (in-app prompt begins)

---

## Session Management During Migration

### Session Lifecycle Rules

**During Phase 1 (PKCE + ROPC coexisting):**

| Session Type | Max Duration | Renewal | Device Binding | Biometric Required |
|--------------|--------------|---------|----------------|--------------------|
| ROPC session | 30 days (legacy max) | Manual re-login | None | Yes (legacy biometric) |
| PKCE session | 15 days (default) | Auto-renew on activity | SHA256(OS+Model+...) | No (password sufficient) |

**During Phase 2 (FIDO2 available):**

| Session Type | Max Duration | Renewal | Device Binding | Biometric Required |
|--------------|--------------|---------|----------------|--------------------|
| PKCE password | 15 days (default) | Auto-renew | SHA256(OS+Model+...) | No |
| FIDO2 biometric | 90 days (max) | Auto-renew | SHA256(OS+Model+...) + counter | Hardware-verified |

**Device binding rules:**
- ✅ Device fingerprint matches: session continues (silent)
- ❌ Device fingerprint mismatch: force re-authentication with MFA (email OTP)
- ❌ FIDO2 counter mismatch: block session (possible credential cloning)

### Graceful Session Expiry

**Scenario 1: ROPC session expires mid-migration**
1. User continues using app normally
2. Next API request → 401 SESSION_EXPIRED
3. BFF redirects to: "Session expired. Log in again."
4. If PKCE enabled for country: PKCE login screen
5. If PKCE disabled: ROPC login screen (legacy flow)

**Scenario 2: PKCE session expires**
1. Next API request → 401 SESSION_EXPIRED
2. BFF attempts silent token refresh (PKCE refresh token)
3. Success → session renewed, user continues
4. Failure → user prompted to login again (PKCE flow)

**Scenario 3: Device fingerprint mismatch (mid-migration)**
1. Session exists and valid, but device hash changed (e.g., iOS update)
2. BFF detects mismatch, prompts MFA
3. User enters email OTP code
4. Session device binding updated to new fingerprint
5. Continue with session

---

## Customer Communication Plan

### Pre-Migration (6 weeks before Phase 1 deployment in each country)

**Email to all users (per country, localized):**

Subject: "[COUNTRY]: Your login experience is getting better"

Content:
- New, simpler password login (no more legacy biometric issues)
- Faster authentication
- More secure (PKCE protection)
- Biometric returning in the next update (better, more reliable)
- Action: Update app when available (link to App Store/Play Store)

**In-app notification (all versions):**
- Banner: "New login experience coming! Update app for best performance."
- No action required (opt-in to update)

---

### Phase 1 Deployment (2 weeks before Canary stage)

**Email to 1% canary users (randomised):**

Subject: "[COUNTRY]: You're helping us test new login"

Content:
- You've been selected to test new password login
- Much faster, more secure
- Report issues via [support link]
- Can switch back to legacy if problems

---

### Phase 1 Cutover (Week 12, per country)

**Email to all users:**

Subject: "[COUNTRY]: Legacy biometric login is changing"

Content:
- Legacy biometric no longer available (we fixed the bugs)
- Use password login instead (works immediately with your email)
- Biometric returns in next app update with FIDO2 (next month)
- Why: security improvement, anti-spoofing
- Action: Update app optional (password works on any version)

---

### Phase 2 Deployment

**Email to all users:**

Subject: "[COUNTRY]: Biometric login is back—now more secure"

Content:
- New FIDO2 biometric (hardware-backed, no spoofing)
- Set up during login (optional, takes 30 seconds)
- No passwords needed (optional)
- How to enable: tap "Add Biometric" after login

---

## Rollback Procedures

### Three levels of rollback

#### Level 1: Feature Flag Rollback (< 1 minute, no code deploy)

**Situation:** Error rate spike in Canary stage

**Action:** DevOps disables flag via Redis
```
redis-cli SET auth.migration.country.{cc} false
redis-cli PUBLISH feature_flag_changed auth.migration.country.{cc}
```

**Result:** All BFF instances receive flag change (pub/sub), within 30 seconds all new requests → ROPC

**No-rollback case:** If flag service unavailable (Redis down), BFF falls back to in-memory cache (30s old), then graceful degradation: route to ROPC

---

#### Level 2: Staged Rollback (< 5 minutes)

**Situation:** Auth latency degradation (P95 > 3000ms sustained)

**Action:** Reduce segment percentage incrementally
```
Week 1: 25% → 10% (reduce rollout)
Wait 5 minutes
Week 2: 50% → 25%
...
```

**Result:** Gradual reduction of load, identify if PKCE stack or load issue

---

#### Level 3: Full Rollback to Previous Stage (< 30 minutes)

**Situation:** P1 incident (auth failure > 1% error rate, affecting billing)

**Action:**
1. Page on-call (< 2 minutes)
2. Declare incident, begin war room
3. Disable all feature flags for country (`auth.migration.country.{cc}` = false, `auth.pkce.killswitch` = true)
4. All users → ROPC endpoint
5. Assess: service stability restored?
6. If not: check ROPC endpoint health, fall back to manual intervention
7. Post-incident: root cause analysis, fix deployed, 48-hour soak before retry

---

## Monitoring & Alerting

### Key Metrics Dashboard

**Real-time (updated every 30 seconds):**

| Metric | Target | Yellow Alert | Red Alert |
|--------|--------|-------------|-----------|
| PKCE auth error rate | < 0.2% | > 0.5% | > 1% |
| PKCE auth P95 latency | < 2000ms | > 2500ms | > 3000ms |
| ROPC auth error rate | < 0.1% | > 0.3% | > 0.7% |
| Session creation success | > 99.9% | < 99.8% | < 99.5% |
| FIDO2 assertion error rate (Phase 2) | < 0.3% | > 0.7% | > 1.5% |
| Device fingerprint mismatch rate | < 0.5% | > 1% | > 2% |
| Rate limit hit rate (Phase 2A) | < 2% | > 5% | > 10% |
| Audit log completeness | 100% | < 99.9% | < 99.5% |
| Redis latency (flag evaluation) | < 50ms | > 100ms | > 200ms |
| BFF memory utilisation | < 70% | > 80% | > 90% |
| Database connection pool | < 70% | > 80% | > 90% |

**Alerts (automatic escalation):**

- **Yellow:** Notify on-call engineer, investigate in next 15 minutes
- **Red:** Page SRE on-call, declare incident, begin war room (< 5 minutes)

### Audit Trail During Migration

**Every auth event logged:**
```json
{
  "timestamp": "2026-05-20T14:22:00Z",
  "eventType": "login_success",
  "authMethod": "pkce|ropc|fido2",
  "country": "dk",
  "userEmail": "hash(user@example.com)",
  "deviceFingerprint": "hash",
  "sessionDuration": 1296000000,
  "signature": "hmac-sha256"
}
```

**Query capability (Phase 2A audit API):**
- Per-user login history (date, method, device, country)
- Per-country rollout metrics (ROPC vs PKCE vs FIDO2 split)
- Error rate per auth method
- Forensic export: evidence of migration progression

---

## Go-Live Checklist

### Pre-Migration (6 weeks before Phase 1 Canary)

**Infrastructure:**
- [ ] BFF deployment operational (Phase 1)
- [ ] PKCE issuer configured per country (Asgardeo)
- [ ] Redis cluster operational (Phase 2A preparation)
- [ ] Rate limiting middleware integrated
- [ ] Device fingerprinting algorithm implemented
- [ ] Audit logging pipeline operational

**Security:**
- [ ] PKCE implementation reviewed (verifier protection, code challenge)
- [ ] TLS 1.3+ enforced on BFF endpoint
- [ ] OAuth scope validation verified
- [ ] CSRF protection on session endpoints
- [ ] Password hashing: Asgardeo default (bcrypt/PBKDF2)

**Compliance:**
- [ ] GDPR DPA signed/updated per country
- [ ] Data processing agreement (session tokens, user IDs)
- [ ] DPA approval: proceed to Canary

**Testing:**
- [ ] Unit test coverage > 80%
- [ ] Integration tests: PKCE happy path + 5 exception flows
- [ ] E2E tests: mobile app → BFF → Asgardeo roundtrip
- [ ] Load testing: 10K concurrent sessions, latency < 2500ms P95
- [ ] Security testing: PKCE verifier not exposed, token not in response body
- [ ] Device fingerprinting: changes persist, mismatches detected

---

## Regulatory & Compliance Considerations

### Per-Country DPA Requirements

| Country | DPA | Key Requirements | Gate |
|---------|-----|------------------|------|
| **Denmark** | Datatilsynet | GDPR compliance, data processing documentation | Approval before Canary |
| **Netherlands** | Autoriteit Persoonsgegevens (AP) | GDPR compliant processing, audit trail | Approval before Canary |
| **France** | Commission Nationale de l'Informatique et des Libertés (CNIL) | Data localisation, processing purposes | Approval before Stage 2 |
| **Germany** | Bundesamt für Datenschutz (BfDI) + BaFin | Postpaid SIM billing safeguards, financial data protection | Special review for Postpaid SIM |
| **UK** | Information Commissioner's Office (ICO) | UK GDPR equivalence, cross-border data transfer | Approval before Canary |

**GDPR data processing:**
- Email (personal identifier): Asgardeo encrypted at rest, in transit
- Password: never logged, bcrypt hash only
- Device fingerprint: hash only (irreversible)
- Session token: server-side only, HttpOnly cookie
- Audit logs: cryptographically signed, immutable

**Retention:**
- Sessions: 15–90 days (configurable, expires automatically)
- Audit logs: 90+ days (Phase 2A), queryable
- Cookies: deleted on logout or session expiry

---

## Success Metrics

### Phase 1 Metrics (Target per country)

**By Week 12 (ROPC deprecation):**
- [ ] ≥ 80% of active users migrated to PKCE
- [ ] Auth flow success rate > 99.5%
- [ ] P95 latency < 2500ms (acceptable, < 3000ms critical)
- [ ] Zero P1 auth incidents (sustained > 1 hour)
- [ ] Session reliability > 99.9%

### Phase 2 Metrics (Target, 4 weeks after Phase 1 stable)

**By Phase 2 Week 4:**
- [ ] ≥ 60% of users completed FIDO2 biometric enrollment
- [ ] Biometric success rate > 95%
- [ ] Biometric latency < 2000ms (P95)
- [ ] Biometric re-enrollment friction tracked (NPS, surveys)
- [ ] Legacy biometric users = 0 (all migrated)

### Phase 2A Metrics (concurrent with Phase 2 stabilisation)

**By Phase 2A Week 12:**
- [ ] Rate limiting: 100% of brute-force attempts blocked
- [ ] Device fingerprinting: > 99% correct device identification
- [ ] Audit logging: 100% of events captured, zero data loss
- [ ] NIS2 compliance checklist: ≥ 90% requirements met

---

## Conclusion

This migration strategy provides a phased, risk-managed transition of 10 million customers from legacy ROPC to modern FIDO2 authentication across five European countries. By maintaining parallel stacks, controlling rollout with feature flags, and gating each stage on rigorous metrics, we achieve:

- **Zero mandatory downtime** for customers
- **Regulatory compliance** per country DPA
- **Security improvement** of 150%+ (ROPC vulnerabilities eliminated)
- **Customer friction minimised** through opt-in enrollment
- **Operational safety** through kill switches and graceful degradation

**Next step:** Approval from Product, Security, and Compliance stakeholders. Proceed to Phase 1 internal testing if approved.

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Ready for Stakeholder Review  
**Approval Gate:** CTO, Security Lead, DPA sign-off
