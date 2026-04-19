# ADR-006: Configurable Session Duration (15–90 Days)

**Status:** Accepted  
**Date:** 2026-04-19  
**Authors:** Architecture Team  
**Decision Drivers:** Security (different trust tiers), GDPR (data retention), operational flexibility  

---

## Context

Phase 1 implements sessions with a fixed 8-hour duration for initial PKCE testing. Phase 2 introduces FIDO2 biometric authentication, which justifies longer sessions due to increased security assurance (hardware-backed keys, anti-spoofing).

Different authentication methods carry different risk profiles:

| Auth Method | Threat Profile | Trust Justification | Proposed Duration |
|---|---|---|---|
| **ROPC (legacy)** | High (plaintext password transmission) | None | 30 days (legacy max, Phase 1 only) |
| **PKCE email+password** | Medium (PKCE-protected, BFF-side tokens) | Password can be guessed / phished | 15 days (default) |
| **FIDO2 biometric** | Low (hardware attestation, anti-spoofing, counter validation) | Hardware-bound, user verified via biometric | 90 days (maximum) |

The question: Should session duration be:
1. **Fixed per method:** Hardcode 15 days for password, 90 days for biometric
2. **Configurable globally:** Single `SESSION_DURATION_DAYS` env var applies to all methods
3. **Configurable per tier:** Separate `SESSION_DURATION_PASSWORD_DAYS` and `SESSION_DURATION_FIDO2_DAYS`

---

## Options Evaluated

### Option A: Fixed Duration (No Configuration)
- PKCE sessions: 15 days (hardcoded)
- FIDO2 sessions: 90 days (hardcoded)
- **Pros:** Simple, clear security intent, no operator error
- **Cons:** Can't adjust for regulatory changes, can't test with shorter durations in dev

### Option B: Global `SESSION_DURATION_DAYS` (Selected)
- Single environment variable `SESSION_DURATION_DAYS` controls all session types
- FIDO2 sessions still capped at 90 days maximum (hardware warranty)
- **Pros:** Single config knob, operators understand duration tradeoff
- **Cons:** Can't independently tune password vs biometric durations

### Option C: Separate Tier Configuration
- `SESSION_DURATION_PASSWORD_DAYS` and `SESSION_DURATION_FIDO2_DAYS`
- Allows independent tuning: password 1–30 days, biometric 15–90 days
- **Pros:** Maximum flexibility for risk management
- **Cons:** Complex, two config knobs, operator confusion

---

## Decision

**We SHALL support configurable session duration via `SESSION_DURATION_DAYS` environment variable.**

**Configuration:**
- **Variable:** `SESSION_DURATION_DAYS`
- **Default:** `15` days
- **Minimum:** `1` day
- **Maximum:** `90` days (hard cap for FIDO2 hardware warranty)
- **Scope:** Applies to both PKCE password and FIDO2 biometric sessions (FIDO2 never exceeds 90)

**Implementation:** BFF SHALL enforce bounds:
```typescript
const durationDays = Math.min(
  parseInt(process.env.SESSION_DURATION_DAYS || '15'),
  90  // FIDO2 hardware warranty cap
);
const durationMs = durationDays * 24 * 60 * 60 * 1000;
```

---

## Rationale

### Security Trade-Off
Longer sessions = users stay logged in longer = less re-authentication friction, but ↑ credential exposure risk if device compromised.

**Risk Profile per Duration:**

| Duration | Password Risk | FIDO2 Risk | Use Case |
|---|---|---|---|
| 1–3 days | Low (short exposure) | Very low | High-security (banking, government) |
| 7–15 days | Medium | Low | Standard (telecom, retail) |
| 30–60 days | Medium-high | Medium | Convenience-focused |
| 90 days | High | Low-medium | Long-lived trusted devices |

Default 15 days balances security (PKCE tokens expire reasonably fast) with UX (users re-auth every 2 weeks).

### GDPR Data Retention Alignment
**Article 5(1)(e)**: Personal data SHALL be kept for no longer than necessary. Shorter sessions = fewer stored sessions = lower data retention burden.

**Guidance for operators:**
- **Default (15 days):** GDPR-safe default; retains sessions 15 days on user inactivity
- **Shorter (1–7 days):** Stricter GDPR compliance; users must re-authenticate weekly
- **Longer (30–90 days):** Higher convenience; requires explicit DPA approval or GDPR risk assessment

Document chosen duration in DPA update (Phase 2A compliance task).

### Operational Flexibility
Different countries/regulations may require different session durations:
- **Denmark (Datatilsynet):** Conservative 7-day default acceptable
- **Germany (BfDI):** May require ≤ 30 days for Postpaid SIM billing accounts
- **UK (ICO):** Standard 15-day default
- **Phishing-prone regions:** Consider shorter durations

Configurable duration avoids per-country code branches; use env vars in deployment.

---

## Consequences

### Positive
1. ✅ **Regulatory Flexibility:** Operators adjust duration per country/risk profile
2. ✅ **Development Convenience:** QA can set shorter durations for testing (1 day = faster iteration)
3. ✅ **GDPR Alignment:** Documentation shows data retention intent per duration choice
4. ✅ **No Code Changes:** Operational change via env var (CI/CD, Helm values, etc.)

### Negative
1. ❌ **Operator Risk:** Misconfigured duration (e.g., 365 days) increases compliance risk
2. ❌ **Debugging Complexity:** Session expiry times vary per environment (staging vs prod)
3. ❌ **Security Drift:** Team may choose overly long durations for convenience

---

## Session Tier Configuration

Although the overall config is single (`SESSION_DURATION_DAYS`), the **implementation** tracks trust tier:

```typescript
// BFF session middleware
app.use(session({
  // Cookie maxAge depends on auth method + duration config
  cookie: {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    maxAge: req.session.trustTier === 2
      ? Math.min(90 * 86400000, getConfiguredDurationMs())  // FIDO2: min(90, config)
      : getConfiguredDurationMs(),                           // PKCE: use config
  },
}));

function getConfiguredDurationMs() {
  const durationDays = Math.min(
    parseInt(process.env.SESSION_DURATION_DAYS || '15'),
    90  // Hard cap
  );
  return durationDays * 24 * 60 * 60 * 1000;
}
```

**Session Schema:**
```typescript
req.session = {
  user: { sub, email, displayName, crmId },
  tokens: { accessToken, idToken, expiresAt },
  trustTier: 1 | 2,  // 1 = PKCE password, 2 = FIDO2 biometric
  authMethod: 'pkce' | 'fido2',
  deviceFingerprint: string,
  fido2SignCount?: number,  // Only for FIDO2 (cloning detection)
  createdAt: timestamp,
  expiresAt: timestamp,  // ISO 8601
};
```

---

## Bounds Enforcement

**Hard Rules:**
```
MIN_DURATION = 1 day   (below this, re-auth friction > security benefit)
MAX_DURATION = 90 days (FIDO2 hardware key validity period)
DEFAULT = 15 days      (balance of security + UX)
```

**Code:**
```typescript
function validateSessionDuration(envValue?: string): number {
  const parsed = parseInt(envValue || '15');
  
  if (isNaN(parsed)) {
    console.warn('Invalid SESSION_DURATION_DAYS; using default 15 days');
    return 15 * 86400000;  // milliseconds
  }
  
  if (parsed < 1 || parsed > 90) {
    console.warn(`SESSION_DURATION_DAYS ${parsed} out of range [1, 90]; clamping`);
  }
  
  const clamped = Math.max(1, Math.min(parsed, 90));
  return clamped * 24 * 60 * 60 * 1000;  // Convert to ms
}
```

**Startup Validation (BFF init):**
```typescript
const durationMs = validateSessionDuration(process.env.SESSION_DURATION_DAYS);
const durationDays = durationMs / (24 * 60 * 60 * 1000);
console.info(`[AUTH] Session duration: ${durationDays} days (${durationMs}ms)`);
```

---

## Session Lifecycle Rules

### Phase 1 (PKCE only, pre-FIDO2):
- Session duration: `SESSION_DURATION_DAYS` (default 15)
- No trust tier tracking
- No signCount validation

### Phase 2 (PKCE + FIDO2):

| Scenario | Session Duration | Trust Tier | Biometric Re-Enrollment |
|----------|---|---|---|
| User logs in with PKCE password | `SESSION_DURATION_DAYS` | 1 | Post-login prompt: "Add Biometric?" |
| User enrolls FIDO2 biometric | Still `SESSION_DURATION_DAYS`(password still used) | 1 → 2 | Credential stored |
| User logs in with FIDO2 biometric | min(90 days, `SESSION_DURATION_DAYS`) | 2 | None needed |
| Session expires (password) | Force re-auth | — | — |
| Session expires (FIDO2 at 90d) | Force re-auth (even if config > 90) | — | — |

### Counter Mismatch (Credential Cloning):
If BFF detects `signCount ≤ storedSignCount`:
- ❌ Assertion rejected
- ⚠️ Alert: Possible credential cloning attempt
- 🔄 User forced to re-authenticate with password (MFA)

---

## GDPR / Compliance Documentation

**When documenting session duration in DPA:**

```markdown
## Session Duration Configuration

- **Configuration Parameter:** SESSION_DURATION_DAYS
- **Current Value:** 15 days
- **Range:** 1–90 days
- **Data Processed:** User ID, email, device fingerprint, session tokens
- **Retention Justification:** Sessions expire after configured duration to limit 
  personal data retention. Short sessions (1–7 days) minimise risk if device is 
  compromised. Longer sessions (30–90 days) reduce re-authentication friction for 
  trusted devices.
- **GDPR Alignment:** Respects Article 5(1)(e) storage limitation principle by 
  automatically expiring and deleting session data.
```

**For countries with strict data retention (e.g., France CNIL):**
- Recommend 7-day default in DPA submission
- Include evidence of automatic session deletion
- Reference counter validation (FIDO2 cloning detection)

---

## Monitoring & Alerting

**Alert:** If `SESSION_DURATION_DAYS` configured > 30 days:
```typescript
const durationDays = Math.min(parseInt(process.env.SESSION_DURATION_DAYS || '15'), 90);
if (durationDays > 30) {
  logger.warn(`[AUTH] SESSION_DURATION_DAYS=${durationDays} exceeds 30 days. 
    Ensure DPA approval or GDPR risk assessment is documented.`);
}
```

**Metrics to track:**
- `session.duration.config`: Current configured duration (days)
- `session.expiry.password.avg`: Average time password sessions are active before expiry
- `session.expiry.fido2.avg`: Average time FIDO2 sessions are active before expiry
- `session.counter_mismatch.rate`: Credential cloning detection rate (should be near 0)

---

## Migration from Phase 1 (Fixed Duration)

Phase 1 sessions are currently fixed 8 hours (very short for testing). Phase 2 introduces:

1. **Phase 1→2 Transition:**
   - Existing in-memory sessions (Phase 1) expire on BFF restart
   - No data migration needed (stateless)
   - New sessions created with `SESSION_DURATION_DAYS` config

2. **Existing Sessions During Phase 2 Rollout:**
   - ROPC sessions: Continue with legacy 30-day duration
   - PKCE sessions: Rebound to `SESSION_DURATION_DAYS` (15 days by default)
   - FIDO2 sessions: New sessions created with extended duration

---

## Related Decisions

- **ADR-001:** App-Native PKCE Flow — session creation after PKCE auth
- **ADR-002:** BFF Pattern — session middleware owns cookie configuration
- **ADR-003:** Session Store — session expiry managed by store (in-memory Phase 1, Redis Phase 2A)
- **ADR-004:** WebAuthn Library — FIDO2 enrollment extends session tier
- **ADR-005:** Asgardeo FIDO2.1 Direct API — FIDO2 assertion creates new session

---

## References

- [GDPR Article 5(1)(e) - Storage Limitation](https://gdpr-info.eu/art-5-gdpr/)
- [OWASP Session Management - Session Timeout](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#session-timeout)
- [RFC 6265 - HTTP State Management Mechanism (Cookies)](https://tools.ietf.org/html/rfc6265#section-4.1)
- [FIDO2.1 Hardware Warranty Period](https://fidoalliance.org/fido2-1/) (90 days typical)
- [MIGRATION_STRATEGY.md](../migration/MIGRATION_STRATEGY.md) — Per-country rollout considerations

---

**Approved By:** [CTO / Arch Lead signature pending]
