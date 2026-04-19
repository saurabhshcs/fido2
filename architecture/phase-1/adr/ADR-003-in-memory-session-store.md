# ADR-003: In-Memory Session Store (Phase 1)

**Status:** Accepted  
**Date:** 2026-04-19  
**Authors:** Architecture Team  
**Decision Drivers:** Time-to-market, operational simplicity (Phase 1), Redis migration (Phase 2)

---

## Context

The BFF requires a session store to maintain `{ user, tokens, authFlow }` state during and after authentication. Three options were evaluated:

### Option A: In-Memory Store (Selected for Phase 1)
- express-session default store, data in Node process memory
- **Pros:** Zero infrastructure, instant setup, fast (sub-millisecond), perfect for Phase 1
- **Cons:** Sessions lost on server restart, doesn't scale to multiple servers

### Option B: Redis
- express-session with RedisStore backend
- **Pros:** Distributed, persistent, scales to multi-server, production-ready
- **Cons:** Adds operational complexity (Redis cluster), cost (~$10-50/month), setup time

### Option C: DynamoDB / Database
- Use AWS DynamoDB or PostgreSQL for session storage
- **Pros:** Fully managed (DynamoDB), ACID guarantees (DB)
- **Cons:** Overkill for Phase 1, higher latency, higher cost

---

## Decision

**For Phase 1: Use in-memory store (express-session default).**  
**Phase 2A: Migrate to Redis.**

Phase 1 will use the built-in in-memory session store. Phase 2A will introduce Redis as a distributed, production-ready session store.

---

## Rationale

### Phase 1 (Immediate Value)
- **Time-to-market:** Zero infrastructure setup, can test within minutes
- **Development velocity:** No Redis cluster configuration, no network delays
- **Cost:** $0 infrastructure cost for Phase 1
- **Adequate for scale:** Single BFF instance handles 1000s of concurrent sessions before exhausting memory
- **Perfect fit:** Phase 1 target is feature completion and security validation, not production scale

### Phase 2A Transition
```
Phase 1                 Phase 2A
┌──────────────┐       ┌──────────────┐
│ in-memory    │  →    │   Redis      │
│ store        │       │   store      │
└──────────────┘       └──────────────┘
   (testing)        (production)
```

### Implementation Plan
```
Phase 1 Code:
  const store = new session.MemoryStore();  // or default
  session({ store, ... })

Phase 2A Code:
  const store = new RedisStore({ client: redis });
  session({ store, ... })
  
  // Zero mobile app changes required
  // BFF deployment changes only
```

---

## Consequences

### Positive
1. **Zero Infrastructure:** No Redis, DynamoDB, or database required
2. **Fast Development:** Setup in seconds, test immediately
3. **Low Cost:** Phase 1 = $0 infrastructure
4. **Sufficient for Phase 1:** Handles development, testing, small pilot (< 100 concurrent users)
5. **Clear Migration Path:** Phase 2A has explicit Redis migration plan

### Negative
1. **Single-Instance Only:** Cannot scale to multiple BFF servers (Phase 1 constraint: acceptable)
2. **Data Loss on Restart:** Server restart → all sessions cleared (users must re-authenticate)
3. **Memory Leak Risk:** Sessions must be properly garbage-collected (mitigated by `touch()` and `expiresIn`)
4. **Production Limitation:** Not suitable for multi-AZ / HA deployment (Phase 2 decision)

---

## Phase 2 Session Elevation (FIDO2 Biometric)

When Phase 2 launches (FIDO2 enrollment), sessions are elevated based on authentication method:

| Session Attribute | PKCE Password | FIDO2 Biometric |
|---|---|---|
| **Duration** | `SESSION_DURATION_DAYS` (default 15) | 90 days (hardware-backed) |
| **Trust Tier** | 1 (standard) | 2 (elevated) |
| **Device Binding** | SHA256(OS+Model+...) | SHA256(...) + FIDO2 signCount |
| **Requires MFA on Mismatch?** | Optional | Yes (counter check fails) |
| **Re-auth Trigger** | 15 days elapsed | 90 days elapsed OR signCount mismatch |

**Implementation (Phase 2):**
```typescript
const sessionConfig = {
  duration: process.env.SESSION_DURATION_DAYS || '15', // PKCE password
  durationFido2: 90,  // FIDO2 biometric (always 90 days)
  
  // Session object includes authMethod
  req.session = {
    user: { ... },
    authMethod: 'pkce' | 'fido2',   // Auth method used
    tokens: { accessToken, idToken, expiresAt },
    deviceFingerprint: hash(...),
    fidoSignCount: signCount,        // FIDO2 counter for cloning detection
    trustTier: 1 | 2,               // 1 = password, 2 = biometric
  };
};
```

**Feature Flag Control:** When flag `auth.fido2.enabled` = true, BFF shall accept FIDO2 sessions with 90-day duration. When false, only PKCE password sessions are created.

---

## Session Data Volume Estimation

**Assumptions:**
- Average session size: ~2 KB (user object + tokens + metadata)
- Target concurrent users: 100–500 (Phase 1)
- Memory usage: 100 users × 2 KB = 200 KB to 500 users × 2 KB = 1 MB

**Node.js Process Memory:**
- Default: 512 MB–1 GB heap
- In-memory store feasible up to: ~5000–10000 concurrent sessions before GC pressure

**Conclusion:** In-memory store is adequate for Phase 1. Phase 2 (larger pilot / production) requires Redis.

---

## Migration Checklist (Phase 2A)

When transitioning from in-memory to Redis:

```
- [ ] Provision Redis cluster (AWS ElastiCache)
- [ ] npm install rate-limit-redis
- [ ] Update session.ts: new RedisStore({ client: redis })
- [ ] Test session persistence: server restart → sessions survive
- [ ] Test distributed sessions: multi-server deployment → shared sessions
- [ ] Monitoring: Redis CPU, memory, connection count
- [ ] Fallback plan: if Redis unavailable, graceful degradation
- [ ] Data migration: no session data to migrate (stateless sessions)
```

---

## Phase 2A Session Configuration (Preview)

```typescript
// Phase 2A: Redis-backed session store with security hardening
const redis = createClient({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_AUTH_TOKEN,  // AUTH token for Redis
  socket: {
    tls: true,  // TLS 1.3+ for transport security
    rejectUnauthorized: true,  // Verify Redis TLS certificate
  },
  database: parseInt(process.env.REDIS_DB || '0'),
});

const store = new RedisStore({
  client: redis,
  prefix: 'sess:',  // All session keys prefixed with 'sess:' for isolation
  ttl: Math.min(
    parseInt(process.env.SESSION_DURATION_DAYS || '15') * 86400,
    90 * 86400  // Cap at 90 days (FIDO2 maximum)
  ),
});

app.use(session({
  store,
  secret: process.env.SESSION_SECRET,
  genid: (req) => crypto.randomUUID(),  // Cryptographically random session ID
  cookie: {
    httpOnly: true,
    secure: true,       // production only
    sameSite: 'strict', // production; 'lax' for development
    maxAge: getSessionDurationMs(),  // Derived from SESSION_DURATION_DAYS or trustTier
    domain: process.env.COOKIE_DOMAIN,  // Restrict to domain
  },
  resave: false,
  saveUninitialized: false,
  name: 'asg-session',  // Custom session cookie name (avoid 'connect.sid')
}));

// Helper: Session duration based on trust tier
function getSessionDurationMs() {
  const durationDays = req.session?.trustTier === 2 
    ? 90  // FIDO2 biometric
    : parseInt(process.env.SESSION_DURATION_DAYS || '15');  // PKCE password
  
  return durationDays * 24 * 60 * 60 * 1000;
}
```

**Redis Connection Topology (Phase 2A):**
- ✅ **Multi-AZ Redis Cluster** (AWS ElastiCache): TLS in-transit, encryption at-rest
- ✅ **Connection Pooling:** Min 5, Max 50 (configurable)
- ✅ **Failover:** Automatic sentinel failover (RTO < 30 seconds)
- ✅ **Monitoring:** CloudWatch alarms on latency, connection count, memory usage

---

## Security Mitigations

This ADR mitigates session-related risks from RISK_ANALYSIS.md:

| Risk | Mitigation |
|------|-----------|
| **RISK-009:** Redis unavailable → session loss | In-memory fallback (Phase 1); graceful degradation circuit breaker (Phase 2A) |
| **RISK-012:** Session fixation attacks | Cryptographically random session ID (`crypto.randomUUID`) |
| **RISK-013:** Session hijacking via cookie theft | HttpOnly + Secure + SameSite=Strict prevents JavaScript/cross-origin access |
| **RISK-014:** Credential cloning via signCount bypass | Session stores FIDO2 signCount; BFF validates >= previous value |
| **RISK-015:** Session duration too long → stale credentials | Configurable SESSION_DURATION_DAYS (1-90 days, default 15); FIDO2 extends to 90 only |

---

## Related Decisions

- **ADR-001:** App-native PKCE flow (relies on session storage for authFlow state)
- **ADR-002:** BFF pattern (session lifecycle ownership)
- **ADR-004:** WebAuthn Library Selection (Phase 2) — session stores FIDO2 signCount
- **ADR-005:** Asgardeo FIDO2.1 Direct API (Phase 2) — session elevation on biometric auth
- **ADR-006:** Session Duration Configurability (Phase 2) — defines SESSION_DURATION_DAYS env var semantics

---

## References

- [Express-session Documentation](https://github.com/expressjs/session)
- [Session Store Options](https://github.com/expressjs/session#store)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [AWS ElastiCache for Redis](https://aws.amazon.com/elasticache/redis/)
- [RISK_ANALYSIS.md](../migration/RISK_ANALYSIS.md) — Session-specific risks (RISK-009, RISK-012–015)
- [FEATURE_FLAG_STRATEGY.md](../migration/FEATURE_FLAG_STRATEGY.md) — `auth.fido2.enabled` flag gating

---

**Approved By:** [CTO / Arch Lead signature pending]
