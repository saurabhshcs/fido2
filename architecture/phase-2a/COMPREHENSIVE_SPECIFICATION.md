# Phase 2A: Essential Security Hardening
## Comprehensive Specification

### Scope
Phase 2A introduces essential security controls: rate limiting, account lockout, device fingerprinting, certificate pinning, immutable audit logging, and MFA enforcement.

---

## Functional Requirements

### FR-2A-001: Rate Limiting
System SHALL limit authentication attempts to prevent brute-force attacks:
- 5 failed attempts per 15 minutes per IP address
- 5 failed attempts per 15 minutes per email address
- After limit exceeded: HTTP 429 response with `Retry-After` header
- CAPTCHA prompt displayed to user
- Applies to: `/auth/initiate`, `/auth/submit`, `/auth/fido2/assert/complete`

### FR-2A-002: Account Lockout & Exponential Backoff
After 5 failed authentication attempts:
- Lock account for 30 minutes (max)
- Exponential backoff in response: 1s → 2s → 4s → 8s → 16s delay
- User receives email notification: "5 failed login attempts from IP X.X.X.X"
- User can request unlock via recovery email
- Lockout automatically expires after 30 minutes

### FR-2A-003: Device Fingerprinting & Binding
Every session SHALL be bound to device fingerprint:
- Fingerprint = SHA256(OS + Model + App-Version + Device-ID + Certificate-Hash)
- Computed on login, stored in session
- On subsequent requests: verify fingerprint matches
- Mismatch → trigger re-authentication with MFA
- Legitimate device re-use: no interruption (fingerprint stable)

### FR-2A-004: Certificate Pinning (Mobile App)
Mobile app SHALL enforce certificate pinning:
- Public key pinning for BFF certificate
- Prevents MITM attacks (compromised CA)
- TLS 1.3 enforcement
- Hostname validation
- If pinning fails: block request, display error

### FR-2A-005: Immutable Audit Logging
Every authentication event SHALL be logged immutably:
- Event type (login_initiated, login_success, login_failure, lockout_triggered, etc.)
- Timestamp (ISO 8601)
- User identifier (email hash, not plaintext)
- Status (success/failure)
- IP address
- Device fingerprint (hash)
- Error code (if failed)
- Cryptographic signature (HMAC-SHA256 of log entry)
- Retention: ≥ 90 days (immutable archive)

### FR-2A-006: MFA Requirement Enforcement
MFA SHALL be required for:
- New device detected (fingerprint mismatch)
- Account lockout recovery
- Session restoration after expiry
- High-risk login (impossible travel, unusual location)
- Admin-enforced step-up authentication

### FR-2A-007: Rate-Limiting Store Configuration
Rate limiting backend SHALL be configurable:
- Phase 2A: Redis (AWS ElastiCache, single-node minimum)
- Fallback: In-memory store (degraded mode, single server only)
- Distributed across multi-server deployments via Redis
- Metrics exposed: current rate-limit state, hit rate, false positives

**Redis Configuration Requirements (ADR-003, Phase 2A):**
- Transport: TLS 1.3+ (`socket: { tls: true, rejectUnauthorized: true }`)
- Authentication: `REDIS_AUTH_TOKEN` environment variable (AUTH token, not password)
- Key prefix: `sess:` for session keys; `rl:` for rate-limit counters (namespace isolation)
- Connection: pooled (min 5, max 50); automatic sentinel failover (RTO < 30 seconds)
- Session TTL aligned with `SESSION_DURATION_DAYS` configuration (max 90 days)

### FR-2A-008: Session Validation on Activity
System SHALL validate session fingerprint on every request:
- Middleware intercepts all authenticated requests
- Compares current device fingerprint vs session fingerprint
- Match: continue (silent)
- Mismatch: require re-authentication with MFA
- Prevents stolen session tokens from being used on different devices

---

## Technical Specification

### Rate Limiting Architecture

```
Mobile App
    ↓ POST /auth/submit
BFF
    ├─ redis.incr("auth:fail:<email>")
    ├─ redis.expire("auth:fail:<email>", 900s)
    ├─ if count >= 5: redis.setex("lockout:<email>", 1800s, ...)
    ├─ if count >= 5: redis.setex("lockout:<ip>", 1800s, ...)
    ├─ HTTP 429 with Retry-After: 1800 header
    └─ Log security event
```

**Rate Limiting Thresholds:**
- Per-email: 5 attempts/15min → 30min lockout
- Per-IP: 5 attempts/15min → 30min lockout
- Exponential backoff: Response delay = 2^(attempt-1) seconds (1s, 2s, 4s, 8s, 16s)

### Device Fingerprinting Algorithm

```typescript
function computeDeviceFingerprint(): string {
  const fingerprint_input = 
    DeviceInfo.osVersion + 
    DeviceInfo.model + 
    AppVersion + 
    DeviceInfo.uniqueId + 
    AppSignatureHash;
  
  return sha256(fingerprint_input);
}

// On login: store in session.deviceFingerprint (see Phase 1 session schema extension, ADR-003)
// On subsequent requests: middleware validates fingerprint
// For FIDO2 sessions (trustTier: 2): device binding also includes fido2SignCount validation
// Counter mismatch (signCount ≤ stored) triggers COUNTER_MISMATCH before fingerprint check
```

### Certificate Pinning Configuration (iOS/Android)

**iOS (Certificate Transparency, CertificateTransparency framework):**
- Pin public key of BFF certificate
- Fallback to certificate pinning metadata
- Enforce via URLSessionConfiguration

**Android (Network Security Configuration):**
```xml
<network-security-config>
  <domain-config>
    <domain includeSubdomains="true">bff.example.com</domain>
    <pin-set>
      <pin digest="SHA-256">base64-public-key-hash</pin>
      <pin digest="SHA-256">base64-backup-key-hash</pin>
    </pin-set>
  </domain-config>
</network-security-config>
```

### Audit Logging Implementation

**Audit Log Schema:**
```json
{
  "timestamp": "2026-05-20T14:22:00Z",
  "eventType": "login_success",
  "userId": "sha256-hash-of-email",
  "ipAddress": "192.168.1.1",
  "deviceFingerprint": "sha256-device-hash",
  "statusCode": 200,
  "errorCode": null,
  "sessionDuration": 1296000000,
  "signature": "hmac-sha256-of-log-entry"
}
```

**Storage:** Redis → DynamoDB (immutable archive)  
**Retention:** 90+ days, queryable via audit API  
**Signing:** HMAC-SHA256 with server key (prevents tampering)

---

## Attack Vector Mitigation

| Vector | Pre-2A Risk | Post-2A Risk | Mitigation |
|--------|------------|-------------|-----------|
| Brute-force | 9/10 | 2/10 | Rate limiting + lockout + exponential backoff |
| Session hijacking | 8/10 | 2/10 | Device binding + re-auth on mismatch |
| MITM | 7/10 | 1/10 | Certificate pinning + TLS 1.3 |
| Repudiation | 6/10 | 1/10 | Immutable, signed audit logs |
| Replay attacks | 7/10 | 1/10 | Nonce validation + assertion counter checks |
| Account takeover | 8/10 | 2/10 | MFA requirement + lockout + notifications |

**Overall Security Improvement:** 7.27/10 → 1.64/10 (risk reduction: 77%)

---

## New API Endpoints (Phase 2A)

### GET /audit/login-history
Authenticated user retrieves their login history.

**Response:**
```json
{
  "events": [
    {
      "timestamp": "2026-05-20T14:22:00Z",
      "eventType": "login_success",
      "deviceFingerprint": "hash-***",
      "ipAddress": "192.168.1.***",
      "location": "London, UK (approx)"
    }
  ]
}
```

### POST /auth/device/register
Register current device (explicit opt-in for fingerprinting).

**Request:** `{ name: "My iPhone" }`  
**Response:** `{ deviceId: "uuid", fingerprint: "hash" }`

### DELETE /auth/device/:deviceId
Revoke a device session.

**Response:** `{ success: true }`

---

## Metrics & Monitoring

| Metric | Target | Alert |
|--------|--------|-------|
| Rate-limit hit rate | < 5% (legitimate) | > 10% = attack |
| False positive rate (device fingerprinting) | < 2% | > 5% = algorithm tuning |
| Audit log completeness | 100% | < 99.9% = investigation |
| Certificate pinning failures | 0 in normal operation | Any failure = alert |
| Account lockout rate | < 1% | > 2% = brute-force attack |

---

## NFRs

**NFR-2A-001:** Rate limiting SHALL not impact normal user authentication (latency < +100ms)  
**NFR-2A-002:** Device fingerprinting accuracy > 99% (correct device detection)  
**NFR-2A-003:** Audit log signature verification SHALL complete < 10ms  
**NFR-2A-004:** Certificate pinning validation < 50ms per TLS handshake  

---

## Test Scenarios

**TC-2A-001:** 5 failed login attempts → HTTP 429 + 30-min lockout  
**TC-2A-002:** Device fingerprint mismatch → MFA triggered  
**TC-2A-003:** Certificate pinning validates correctly (lab test with MITM proxy)  
**TC-2A-004:** Audit log created + signed + retrievable for every auth event  
**TC-2A-005:** Exponential backoff delays increase per failed attempt  
**TC-2A-006:** Redis TLS connection rejects non-TLS or unverified certificates  
**TC-2A-007:** FIDO2 assertion signCount mismatch triggers COUNTER_MISMATCH before fingerprint check (priority ordering)  
**TC-2A-008:** Rate limit applies to FIDO2 `POST /auth/fido2/finish-assertion` endpoint (FR-2A-001)  

---

## Effort Estimate
- **Rate Limiting:** 15–20 hours
- **Device Fingerprinting:** 20–25 hours
- **Certificate Pinning:** 10–15 hours
- **Audit Logging:** 20–25 hours
- **MFA Enforcement:** 15–20 hours
- **Testing & Documentation:** 10–15 hours

**Total: 90–120 hours**

---

**Document Version:** 1.1  
**Last Updated:** 2026-04-20  
**Status:** Phase 2A Planning; updated with Redis TLS/AUTH/prefix requirements (ADR-003), FIDO2 signCount integration in device binding, rate-limit coverage for FIDO2 endpoints (FR-2A-001)
