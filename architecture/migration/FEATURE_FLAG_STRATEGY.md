# Feature Flag Strategy for Defensive FIDO2 Deployment
## Gradual Rollout with Immediate Rollback Capabilities

---

## Executive Summary

Feature flags are the primary control mechanism for the FIDO2 migration, enabling granular deployment, gradual rollout, and immediate rollback of authentication flows across five European countries and 10 million customers.

**Approach:** Server-side feature flags evaluated in the BFF at request entry point. Flags control:
- Which authentication stack is enabled per country
- What percentage of users in each country see new flows
- Emergency kill switches to revert to legacy ROPC instantly
- Phase 2A/2B feature gates (rate limiting, device fingerprinting, FIDO2)

**Constraints:**
- All flags evaluated **server-side** (BFF-level), never trusted to client
- Flags stored in **Redis** (Phase 2A infrastructure)
- Flags cached **in-memory** (30-second TTL) for latency
- Changes propagated via **pub/sub** (real-time)
- Default: **off** (conservative, new features disabled)

---

## Architecture

### Flag Evaluation Flow

```
Customer Request
    │
    ▼
BFF Entry Middleware
    │
    ├─ Check in-memory cache (30s TTL)
    │  ├─ Cache hit → use cached value
    │  └─ Cache miss → query Redis
    │
    ├─ Query Redis (latency < 50ms)
    │  ├─ Key format: `flag:{flag_name}`
    │  ├─ Value format: JSON (disabled/enabled + metadata)
    │  └─ Fallback: if Redis unavailable, use in-memory cache
    │
    ├─ Evaluate flag logic
    │  ├─ Is feature enabled for this country?
    │  ├─ Is user in rollout segment? (hash(userId) % 100 < percentage)
    │  └─ Is kill switch active?
    │
    ▼
Route to Auth Stack
    ├─ Feature enabled + user in segment → PKCE / FIDO2 flow
    ├─ Feature disabled OR user not selected → ROPC / fallback flow
    └─ Kill switch active → emergency revert to ROPC
```

### Flag Storage Schema

**Redis key format:**
```
flag:{flag_name}
```

**Redis value format (JSON):**
```json
{
  "enabled": true,
  "percentage": 50,
  "country": "de",
  "description": "Enable PKCE migration for Germany",
  "timestamp": "2026-05-20T14:22:00Z",
  "createdBy": "sre-on-call",
  "ttl": null
}
```

**Flag pub/sub channel:**
```
feature_flag_changed
Message: { flag_name, old_value, new_value, timestamp }
```

---

## Flag Taxonomy

### Tier 1: Country Gates (Enable / Disable by Country)

#### `auth.migration.country.{cc}`

**Scope:** Per country (cc = ISO 3166-1 alpha-2: dk, nl, fr, de, gb)  
**Type:** Boolean  
**Default:** `false` (disabled, all traffic routes to ROPC)  
**Purpose:** Master switch to enable new authentication stack for a country

**Values:**
```json
{
  "enabled": false,  // disabled until explicitly activated per country
  "description": "Enable new PKCE auth stack for Denmark",
  "linkedFlag": "auth.migration.segment.dk"  // check this next
}
```

**Lifecycle:**
- Week 0 (Denmark internal): `false` (internal users only)
- Week 2 (Denmark canary): `false` → `true` (enable for 1% via segment flag)
- Week 12 (Denmark cutover): remains `true` (100%)

**Example: Enable for Denmark**
```bash
redis-cli SET flag:auth.migration.country.dk '{"enabled": true}'
redis-cli PUBLISH feature_flag_changed '{"flag_name": "auth.migration.country.dk", ...}'
```

---

### Tier 2: Rollout Segments (Percentage Rollout per Country)

#### `auth.migration.segment.{cc}`

**Scope:** Per country  
**Type:** Integer (0–100)  
**Default:** `0` (0% rollout, all users still on ROPC)  
**Purpose:** Control what percentage of users in a country see new auth

**Values:**
```json
{
  "percentage": 1,
  "description": "Roll out PKCE to 1% of Denmark customers (Canary)",
  "stage": "canary"
}
```

**Stages and Rollout Schedule:**

| Stage | Week | Percentage | Purpose |
|-------|------|-----------|---------|
| Internal | 0–2 | 0.1 | Engineering + internal users |
| Canary | 2–4 | 1 | 1% of country customers |
| Beta | 4–6 | 10 | 10% of country customers |
| Progressive | 6–10 | 25 → 50 → 75 → 100 | Gradual increase |
| Cutover | 12+ | 100 | All new users on PKCE, ROPC deprecated |

**Evaluation logic (BFF):**
```typescript
const segmentPercent = await flags.get(`auth.migration.segment.${country}`);
const userBucket = hash(userId) % 100;  // deterministic: same user always same bucket
if (userBucket < segmentPercent) {
  // User selected for new auth
  return handlePKCE(req, res);
} else {
  // User remains on ROPC
  return handleROPC(req, res);
}
```

---

### Tier 3: Feature Flags (Phase-Specific Features)

#### `auth.pkce.enabled`

**Scope:** Global (all countries)  
**Type:** Boolean  
**Default:** `false`  
**Purpose:** Master switch to enable PKCE stack (BFF must be deployed first)

Used to validate PKCE infrastructure is operational before enabling per-country gates.

---

#### `auth.fido2.enabled`

**Scope:** Global  
**Type:** Boolean  
**Default:** `false`  
**Purpose:** Enable FIDO2 biometric authentication (Phase 2)

Deployment: enabled 4 weeks after Phase 1 stable in each country.

---

#### `auth.legacy_biometric.disabled`

**Scope:** Global  
**Type:** Boolean  
**Default:** `false`  
**Purpose:** Disable legacy biometric endpoint (post-Phase 1)

Controlled by compliance gate: cannot be enabled until Phase 1 migration percentage ≥ 80%.

---

#### `auth.rate_limiting.enabled`

**Scope:** Global or per-country  
**Type:** Boolean (per-country variant: `auth.rate_limiting.enabled.{cc}`)  
**Default:** `false`  
**Purpose:** Enable rate limiting (Phase 2A)

Thresholds (configurable):
```json
{
  "enabled": true,
  "threshold": 5,
  "window_minutes": 15,
  "lockout_minutes": 30,
  "description": "5 attempts per 15 minutes, 30-min lockout"
}
```

---

#### `auth.device_fingerprinting.enabled`

**Scope:** Global  
**Type:** Boolean  
**Default:** `false`  
**Purpose:** Enable device fingerprinting (Phase 2A)

Binding rule: session becomes tied to device. Mismatch → MFA required.

---

### Tier 4: Kill Switches (Emergency Revert, No Code Deploy)

#### `auth.pkce.killswitch`

**Scope:** Global (immediate effect on all PKCE requests)  
**Type:** Boolean  
**Default:** `false`  
**Purpose:** Emergency revert: disable PKCE for ALL countries, route all traffic to ROPC

**Activation trigger:** Error rate > 2% sustained > 5 minutes OR manual SRE decision

**Execution:**
```bash
redis-cli SET flag:auth.pkce.killswitch '{"enabled": true}'
redis-cli PUBLISH feature_flag_changed 'auth.pkce.killswitch'
```

**Effect:** Within 30 seconds, 100% of requests route to ROPC (BFF in-memory cache expires, new value read from Redis)

**Recovery:** SRE investigates root cause, fixes, deploys. Killswitch disabled by re-enabled PKCE flag.

---

#### `auth.fido2.killswitch`

**Scope:** Global  
**Type:** Boolean  
**Default:** `false`  
**Purpose:** Emergency disable of FIDO2 biometric, fall back to PKCE password

Used if biometric failures spike (e.g., Asgardeo attestation service down).

---

#### `auth.ropc.disabled.{cc}`

**Scope:** Per country  
**Type:** Boolean  
**Default:** `false`  
**Purpose:** Disable ROPC endpoint for new logins in a country (Stage 5 cutover)

**Safeguard:** Cannot be enabled until migration percentage ≥ 90% for that country

**Effect:**
- New login attempts → ROPC endpoint → HTTP 410 GONE
- Redirect user to PKCE login
- Existing ROPC sessions → remain valid until expiry (no interruption)

---

## Flag Lifecycle

### States per Feature Flag

```
[Experimental]
    │ (feature works in lab, ready for staging)
    ▼
[Staged]
    │ (feature tested in staging, ready for gradual production)
    ▼
[Production]
    │ (feature live in production, monitoring active)
    ▼
[Deprecation]
    │ (feature superseded, phased out over time)
    ▼
[Removed]
    └─ flag definition deleted, legacy code removed
```

### Example Lifecycle: PKCE Migration

| Time | State | Action | Flag Value |
|------|-------|--------|-----------|
| W0 Day 1 | Experimental | Deploy BFF + PKCE stack to staging | `enabled: false` |
| W0 Day 3 | Staged | PKCE tested in staging end-to-end | `enabled: false` |
| W0 Day 5 | Production | Deploy BFF to production, flag disabled | `enabled: false` |
| W0 Day 7 | Internal | Enable for 0.1% (internal users) | `enabled: true, percentage: 0.1` |
| W2 | Canary | Enable for 1% (random users) | `enabled: true, percentage: 1` |
| W4 | Beta | Enable for 10% | `enabled: true, percentage: 10` |
| W6–W10 | Production | Progressive increase: 25% → 50% → 75% → 100% | `percentage: X` |
| W12 | Deprecation | ROPC disabled, PKCE now default | `disabled: true` (ROPC off) |
| M6 | Removed | Remove ROPC endpoint code, flag definition deleted | (deleted) |

---

## Gradual Rollout Configuration

### Stage-by-Stage Percentage Increase

**Each country follows this progression:**

```
Week   0–2      2–4      4–6      6      7      8      9      10–12
       ├─────┬────────┬────────┬──────┬──────┬──────┬──────┬────────┤
Stage  Internal Canary  Beta    25%   50%   75%   90%    100%
%      0.1%    1%      10%     25%   50%   75%   90%    100%
Wait   2w      2w      2w      1w    1w    1w    1w     2w
```

**Go/no-go gates between stages (see MIGRATION_STRATEGY.md for criteria)**

### Configuration Example (Denmark, Week 4)

```json
{
  "flag:auth.migration.country.dk": {
    "enabled": true,
    "description": "Denmark PKCE migration"
  },
  "flag:auth.migration.segment.dk": {
    "percentage": 10,
    "stage": "beta",
    "description": "10% of Denmark customers (Beta)"
  }
}
```

### Segment Distribution (Deterministic Hash)

Users are deterministically assigned to segments based on hash of their ID:

```typescript
function getUserSegment(userId: string, segmentPercent: number): boolean {
  const hash = crypto.createHash('sha256').update(userId).digest('hex');
  const bucket = parseInt(hash.substring(0, 2), 16) % 100;  // 0–99
  return bucket < segmentPercent;
}

// Example: userId="user@example.com", segmentPercent=25
// hash("user@example.com") = "abc123..."
// bucket = 0xAB % 100 = 171 % 100 = 71
// 71 < 25? NO → user NOT in segment
// (same user always gets same result, deterministic)
```

**Benefit:** Users see consistent behavior (not randomly switched between flows)

---

## Monitoring & Alerting

### Flag Change Events

**Alert when:**
- Kill switch activated
- Country gate toggled
- Segment percentage changed > 10% in single increment
- Flag evaluation latency > 100ms (Redis slow)

**Notification:** Slack #security-alerts (real-time)

```
🚨 Feature Flag Changed
Flag: auth.migration.country.de
Old value: enabled=false
New value: enabled=true
Changed by: sre-on-call
Timestamp: 2026-05-20T14:22:00Z
```

---

### Flag Evaluation Metrics

| Metric | Collection | Alert Threshold |
|--------|-----------|-----------------|
| Flag eval latency | Every 1000 requests sample | > 100ms p95 |
| Redis connection errors | Per BFF instance | > 0 errors/min |
| Cache hit rate | Per BFF instance | < 90% (cache thrashing) |
| Rollout distribution (% accuracy) | Daily analytics job | > 5% deviation from target |

---

## TypeScript Implementation Pattern

### Flag Service Interface

```typescript
interface FeatureFlagService {
  // Single flag check
  get(flagName: string): Promise<any>;
  
  // Multiple flags (batch query)
  getMany(flagNames: string[]): Promise<Record<string, any>>;
  
  // Per-user segment check
  isUserInSegment(flagName: string, userId: string): Promise<boolean>;
  
  // Subscribe to flag changes
  onFlagChange(flagName: string, callback: (value: any) => void): void;
}

class RedisFeatureFlagService implements FeatureFlagService {
  private redis: Redis;
  private cache: Map<string, { value: any; timestamp: number }>;
  private cacheMaxAge = 30 * 1000;  // 30 seconds

  async get(flagName: string): Promise<any> {
    // Check in-memory cache first
    const cached = this.cache.get(flagName);
    if (cached && Date.now() - cached.timestamp < this.cacheMaxAge) {
      return cached.value;
    }

    // Query Redis
    try {
      const value = await this.redis.get(`flag:${flagName}`);
      const parsed = JSON.parse(value || '{"enabled": false}');
      
      // Cache result
      this.cache.set(flagName, { value: parsed, timestamp: Date.now() });
      
      return parsed;
    } catch (error) {
      // Redis unavailable: use cached value or fallback to disabled
      const fallback = { enabled: false };
      console.error(`Flag evaluation failed for ${flagName}, falling back to disabled`, error);
      return fallback;
    }
  }

  async isUserInSegment(flagName: string, userId: string): Promise<boolean> {
    const flag = await this.get(flagName);
    if (!flag.enabled) return false;
    
    if (typeof flag.percentage === 'number') {
      // Segment check: hash(userId) % 100 < percentage
      const hash = createHash('sha256').update(userId).digest('hex');
      const bucket = parseInt(hash.substring(0, 2), 16) % 100;
      return bucket < flag.percentage;
    }
    
    return true;  // enabled, no segment limit
  }

  onFlagChange(flagName: string, callback: (value: any) => void): void {
    const pubsub = this.redis.subscribe(`feature_flag_changed`);
    pubsub.on('message', (channel, message) => {
      const event = JSON.parse(message);
      if (event.flag_name === flagName) {
        this.cache.delete(flagName);  // Invalidate cache
        callback(event.new_value);
      }
    });
  }
}
```

### BFF Middleware Usage

```typescript
app.use(async (req, res, next) => {
  const country = extractCountry(req);  // from IP geolocation, header, or user profile
  const userId = extractUserId(req);
  
  // Check kill switches first
  if (await flags.isUserInSegment('auth.pkce.killswitch', userId)) {
    return handleROPC(req, res);  // Emergency revert
  }
  
  // Check country gate
  const countryEnabled = await flags.get(`auth.migration.country.${country}`);
  if (!countryEnabled) {
    return handleROPC(req, res);
  }
  
  // Check rollout segment
  const inSegment = await flags.isUserInSegment(`auth.migration.segment.${country}`, userId);
  if (!inSegment) {
    return handleROPC(req, res);
  }
  
  // User selected for new auth stack
  return handlePKCE(req, res);
});
```

---

## Flag Governance

### Who Can Change Flags?

**Permission levels:**

| Flag Type | Permission | Approver |
|-----------|-----------|----------|
| Country gates | Engineering Lead + SRE | CTO (on-call delegate) |
| Segment percentages | SRE on-call | SRE escalation (if > 10% change) |
| Kill switches | SRE on-call (independent) | None (incident response) |
| Feature flags (2A/2B) | Engineering Lead | Tech Lead (code review style) |

### Flag Change Request Process

**For non-emergency changes:**
1. SRE submits flag change request in Jira / GitHub
2. Ticket includes: rationale, expected impact, monitoring plan
3. Approver reviews, signs off
4. SRE executes (Redis command via secure bastion)
5. Slack notification posted (#security-alerts)
6. Monitoring dashboard updated with time-series annotation

**For emergency changes (kill switches):**
1. SRE on-call assesses: error rate > 2%, P1 incident declared
2. SRE activates kill switch immediately (no approval needed)
3. Slack notification posted
4. War room begins investigation
5. Post-incident: review why kill switch was needed

---

## Integration with Phase 2A Infrastructure

### Redis Deployment (Phase 2A)

Feature flags use the same Redis cluster as rate limiting:

```
AWS ElastiCache (Redis)
├── Keyspace 0: Feature flags (flag:*)
├── Keyspace 1: Rate limiting (auth:fail:*, lockout:*)
└── Keyspace 2: Session store (session:*, reserved for Phase 2A migration)
```

**Configuration:**
```yaml
Redis:
  host: feature-flags.cache.amazonaws.com
  port: 6379
  db: 0  # Feature flags in DB 0
  ttl: null  # Flags have no auto-expiry (manually managed)
  password: (secure, from Secrets Manager)
```

### Pub/Sub Channel Capacity

Redis pub/sub is lightweight, no persistence. If BFF crashes:
1. Pub/sub subscription is lost
2. Flag changes during downtime are missed
3. Recovery: BFF starts, queries Redis directly (gets latest values)
4. Pub/sub re-subscribes for future changes

**Mitigation:** BFF polls Redis every 5 minutes (in addition to pub/sub) to catch any missed updates during restart windows.

---

## Rollback Scenarios

### Scenario 1: Canary Error Rate Spike

**Situation:** Denmark Canary (1%), error rate jumps from 0.2% to 1%

**Execution (< 2 minutes):**
```bash
# SRE on-call decision: rollback
redis-cli SET flag:auth.migration.segment.dk '{"percentage": 0}'
redis-cli PUBLISH feature_flag_changed '{"flag": "auth.migration.segment.dk", "value": 0}'
```

**Result:** Within 30 seconds (cache refresh), all Denmark users → ROPC. Error rate expected to drop immediately.

**Investigation:** Why did error rate spike? PKCE endpoint latency? Database? Asgardeo?

---

### Scenario 2: Database Connection Pool Exhaustion

**Situation:** Stage 3 (10% rollout), session creation success rate drops to 90%

**Execution (staged reduction):**
```bash
# Week 1: Reduce from 10% to 5%
redis-cli SET flag:auth.migration.segment.dk '{"percentage": 5}'
# Monitor for 5 minutes
# If success rate recovers: increase database pool size, re-enable
# If still failing: reduce further to 1%
```

**Investigation:** Database connection pool hits 95% utilisation. RDS Auto Scaling adds connections, feature re-enabled incrementally.

---

### Scenario 3: Kill Switch Activation

**Situation:** Error rate > 2% (PKCE stack), SRE activates emergency kill switch

**Execution (< 1 minute):**
```bash
redis-cli SET flag:auth.pkce.killswitch '{"enabled": true}'
redis-cli PUBLISH feature_flag_changed 'auth.pkce.killswitch'
```

**Result:** All PKCE requests immediately rerouted to ROPC. System stabilised.

**Recovery:** After root cause fixed (e.g., Asgardeo configuration corrected):
```bash
redis-cli SET flag:auth.pkce.killswitch '{"enabled": false}'
```

Then gradually re-enable via segment percentages (not all-at-once).

---

## Testing

### Unit Tests

```typescript
describe('FeatureFlagService', () => {
  it('should return enabled flag from Redis', async () => {
    await flags.get('auth.pkce.enabled');
    expect(redis.get).toHaveBeenCalledWith('flag:auth.pkce.enabled');
  });

  it('should cache flags for 30 seconds', async () => {
    const flag1 = await flags.get('auth.pkce.enabled');
    redis.get.mockClear();
    const flag2 = await flags.get('auth.pkce.enabled');  // within 30s
    expect(redis.get).not.toHaveBeenCalled();  // cached
  });

  it('should correctly assign users to segments', async () => {
    const user1 = 'user1@example.com';
    const user2 = 'user2@example.com';
    
    // Same user always gets same segment
    const segment1a = await flags.isUserInSegment('auth.migration.segment.dk', user1);
    const segment1b = await flags.isUserInSegment('auth.migration.segment.dk', user1);
    expect(segment1a).toBe(segment1b);  // Deterministic
  });
});
```

### Integration Tests (Staging)

```typescript
describe('Flag Evaluation - Integration', () => {
  it('should route 100% to ROPC when flag disabled', async () => {
    await flags.set('auth.migration.country.dk', { enabled: false });
    const users = Array.from({ length: 100 }, (_, i) => `user${i}`);
    
    const routed = users.filter(u => !await flags.isUserInSegment('auth.migration.segment.dk', u));
    expect(routed.length).toBe(100);  // All on ROPC
  });

  it('should distribute 25% of users to new stack', async () => {
    await flags.set('auth.migration.segment.dk', { percentage: 25 });
    const users = Array.from({ length: 1000 }, (_, i) => `user${i}`);
    
    const inSegment = users.filter(u => await flags.isUserInSegment('auth.migration.segment.dk', u));
    const pct = (inSegment.length / users.length) * 100;
    
    expect(Math.abs(pct - 25)).toBeLessThan(2);  // ~25% ± 2%
  });

  it('should handle Redis unavailability gracefully', async () => {
    redis.get.mockRejectedValue(new Error('Connection refused'));
    
    const flag = await flags.get('auth.pkce.enabled');
    expect(flag.enabled).toBe(false);  // Fallback to disabled
  });
});
```

---

## Monitoring Dashboard (Grafana / Datadog)

### Real-Time Panels

1. **Flag Status (per country)**
   - auth.migration.country.{cc}: enabled/disabled
   - auth.migration.segment.{cc}: current percentage
   - auth.ropc.disabled.{cc}: enabled/disabled

2. **Rollout Distribution (per country)**
   - % users on ROPC (legacy)
   - % users on PKCE (new)
   - % users on FIDO2 (Phase 2)

3. **Kill Switch Status**
   - auth.pkce.killswitch: enabled/disabled
   - auth.fido2.killswitch: enabled/disabled

4. **Latency & Errors (by auth method)**
   - ROPC auth latency (p50, p95, p99)
   - PKCE auth latency (p50, p95, p99)
   - FIDO2 latency (Phase 2)
   - Error rate per method

---

## Conclusion

Feature flags are the operational backbone of the FIDO2 migration, enabling:

- ✅ **Gradual rollout** without code deployments
- ✅ **Rapid rollback** (< 1 minute) if issues arise
- ✅ **Segment control** (country, percentage, user cohort)
- ✅ **Emergency response** (kill switches for P1 incidents)
- ✅ **Monitoring integration** (real-time observability)
- ✅ **Defensive defaults** (all features off until explicitly enabled)

**Success metrics:**
- Flag evaluation latency < 50ms (p95)
- Flag change propagation < 30 seconds
- Zero unintended deployments (governed changes only)
- Kill switch deployment < 1 minute in incident scenario

**Next step:** Implement flag service and BFF integration. Deploy to staging for testing.

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Ready for Engineering Implementation  
**Implementation Owner:** Backend Engineering Lead
