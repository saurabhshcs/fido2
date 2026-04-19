# Phase 2B: Advanced Fraud Prevention & Adaptive Controls
## Comprehensive Specification

### Scope
Phase 2B introduces advanced intelligence: behavioural analytics, advanced liveness detection, cross-device session management, DPoP token binding, and jailbreak detection.

---

## Functional Requirements

### FR-2B-001: Behavioural Analytics
System SHALL collect and analyse authentication behaviour:
- Typing speed, patterns, pressure (typing rhythm)
- Login time-of-day, frequency, location
- Device acceleration/gyroscope patterns
- Mouse movement / touch pattern analysis
- Login success/failure patterns per user/device
- Feed into risk scoring model (ML-based)

**Risk Score Computation:**
- Baseline: 0–100 score (0 = trusted, 100 = suspicious)
- Features: 20+ behavioural indicators
- Model: Random Forest or Gradient Boosting trained on 30+ days data
- Retraining: Weekly with new data

### FR-2B-002: Advanced Liveness Detection
Biometric authentication SHALL include liveness detection to prevent spoofing:
- Passive: motion detection (user moves face/finger slightly)
- Active: challenge-response (blink, speak phrase, move device)
- Third-party: Asgardeo liveness service or BioID/IDmission integration
- Spoof resistance: > 99% (defeats high-quality spoofs)

### FR-2B-003: Cross-Device Session Management
Users SHALL be able to manage sessions across devices:
- View active sessions on all registered devices
- Revoke sessions on specific devices or all devices
- Real-time notification when session revoked from another device
- Graceful handling: revoked device → re-authentication required

**API:**
- `GET /auth/sessions` — list all active sessions
- `DELETE /auth/sessions/:sessionId` — revoke specific session
- `POST /auth/sessions/revoke-all` — revoke all sessions except current

### FR-2B-004: DPoP Token Binding (RFC 9449)
Tokens SHALL be bound to device via Demonstrator of Possession (DPoP):
- Client generates RSA-2048 key pair on device (Phase 2B startup)
- Each request includes DPoP header: signature over HTTP method + URI + timestamp
- BFF verifies signature, ensures token can only be used with correct key
- Token theft ineffective without private key (device-resident)

**DPoP Header Example:**
```
DPoP: eyJhbGciOiJSUzI1NiIsImp3ayI6eyJlIjoiQVFBQiIsImt0eSI6IlJTQSI...
```

### FR-2B-005: Jailbreak / Root Detection
Mobile app SHALL detect if device is rooted (Android) or jailbroken (iOS):
- Check for bypass detection bypasses (anti-anti-jailbreak)
- Flag risky device for step-up authentication
- Optionally: block authentication on compromised device
- User can trust jailbroken device at own risk (after warning)

### FR-2B-006: Adaptive MFA Routing
MFA method selected based on risk score:
- **Low risk (0–30):** No MFA (trusted device, familiar location)
- **Medium risk (31–60):** OTP via email / SMS
- **High risk (61–100):** Push notification + manual approval, biometric re-confirmation
- **Extreme risk (> 100):** Block and require account recovery

### FR-2B-007: Anomaly Detection
System SHALL flag unusual authentication patterns:
- Impossible travel (location change in < 1 hour)
- New device, new location, new time-of-day (all at once)
- Multiple failed attempts from new IP
- Login from VPN / Tor exit node
- Velocity check: > N login attempts in < M minutes
- Triggers: MFA, account lockout, or block

### FR-2B-008: Session Revocation Notification
User SHALL be notified when sessions are revoked by admin or anomaly detection:
- Real-time push notification (Firebase Cloud Messaging)
- Email notification with IP, device, timestamp, reason
- Action: user can revoke malicious session or report account compromise

---

## Technical Specification

### Behavioural Analytics Architecture

```
Mobile App                    BFF                        ML Pipeline
  │ Collect biometrics        │                                │
  │ (typing, motion, etc.)    │                                │
  ├──────────────────────────>│                                │
  │                    [Accumulate data]                       │
  │                           ├─ Store in time-series DB ─────>│
  │                           │  (InfluxDB / TimescaleDB)       │
  │                           │                        [Weekly retraining]
  │                           │<──── Updated model ─────────────┤
  │                    [Score new login]                       │
  │<── Risk score: 42/100 ─────┤                                │
  │                           │                                │
  ├─ If score > 60: Request MFA───────────────────────────────>│
```

### Liveness Detection Integration

```
Mobile App                    BFF                    Asgardeo / BioID
  │ Initiate biometric        │                            │
  ├──────────────────────────>│                            │
  │<── Liveness challenge ─────┤                            │
  │                    (passive/active)                     │
  │ [Perform biometric + liveness]                          │
  │ Passive: detect motion                                   │
  │ Active: blink, speak, move device                        │
  ├─ Submit assertion ────────>│                            │
  │                           ├─ Verify assertion ────────>│
  │                           │                    [Check liveness]
  │                           │<─ { isLive: true } ────────┤
  │                           │                            │
  │<─ Session established ─────┤                            │
```

### DPoP Implementation

```typescript
// On app startup: generate DPoP key pair
const dpopKey = await generateRSA2048KeyPair();
session.dpopPublicKey = dpopKey.publicKey;

// On every API request
function createDPopHeader(method: string, uri: string) {
  const jti = crypto.randomUUID();
  const iat = Math.floor(Date.now() / 1000);
  
  const dpopProof = jwt.sign(
    {
      typ: "dpop+jwt",
      alg: "RS256",
      jwk: dpopKey.publicKey,
      jti,
      iat,
      htm: method,
      htu: uri
    },
    dpopKey.privateKey
  );
  
  return { 'DPoP': dpopProof };
}

// BFF verifies:
// 1. DPoP header present and valid JWT
// 2. Signature matches public key
// 3. JTI not seen before (prevent replay)
// 4. Timestamp recent (within 60 seconds)
```

### Cross-Device Session Management

**Session Data (Enhanced):**
```json
{
  "sessionId": "uuid",
  "user": { "sub", "email", "displayName", "crmId" },
  "device": {
    "fingerprint": "hash",
    "name": "John's iPhone",
    "lastActivity": "2026-05-20T14:22:00Z"
  },
  "dpopPublicKey": "base64-jwk",
  "tokens": { "accessToken", "idToken", "expiresAt" },
  "behavioralProfile": { "typingSpeed": 45, "location": "London" }
}
```

**Revocation Flow:**
1. User on Device A: `POST /auth/sessions/revoke-all`
2. BFF: Delete all sessions except current
3. BFF: Publish FCM notification to devices B, C, D
4. Devices: Receive revocation, clear local session
5. Next request from devices B, C, D: 401 SESSION_EXPIRED
6. User prompted to re-authenticate

### Risk Scoring Model

```
Risk_Score = 
  + 10 × typing_deviation (0–2 std devs)
  + 15 × unusual_location (distance > 1000 km from baseline)
  + 20 × new_device (not in known device list)
  + 25 × impossible_travel (location change in < 1 hour)
  + 30 × multiple_failed_attempts (> 3 in 1 hour)
  + 20 × vpn_tor_detected
  - 5 × familiar_time_of_day (within user's typical hours)
  - 5 × familiar_device (used previously)
  - 10 × biometric_high_confidence (> 99.5%)
  = Total: 0–100

if Risk_Score > 60: Require MFA
if Risk_Score > 80: Require strong MFA (push + biometric)
if Risk_Score > 100: Block + notify + trigger account review
```

---

## New API Endpoints (Phase 2B)

### GET /auth/sessions
List all active sessions for current user.

**Response:**
```json
{
  "sessions": [
    {
      "sessionId": "uuid-1",
      "device": "iPhone 15 Pro",
      "createdAt": "2026-05-20T10:00:00Z",
      "lastActivity": "2026-05-20T14:22:00Z",
      "location": "London, UK",
      "isCurrent": true
    }
  ]
}
```

### DELETE /auth/sessions/:sessionId
Revoke a specific session.

**Response:** `{ success: true, message: "Session revoked" }`

### GET /auth/risk-score
Get current user's risk score (for transparency).

**Response:**
```json
{
  "riskScore": 42,
  "riskLevel": "LOW",
  "factors": {
    "typingDeviation": 5,
    "location": 0,
    "newDevice": 0,
    "failedAttempts": 0
  }
}
```

### POST /auth/trust-device
User marks current device as trusted (opt-in).

**Request:** `{ name: "My iPhone", rememberFor: 90 }`  
**Response:** `{ deviceId: "uuid", trustedUntil: "2026-08-18" }`

---

## NFRs

| NFR | Target |
|-----|--------|
| Fraud detection accuracy | > 95% (TPR > 95%, FPR < 5%) |
| Liveness detection resistance | > 99% (defeats synthetic attacks) |
| DPoP verification latency | < 10ms |
| Risk scoring latency | < 500ms |
| False positive rate | < 2% (legitimate users denied) |
| Session revocation latency | < 10 seconds |
| FCM notification delivery | > 95% (real-time notifications) |

---

## Effort Estimate
- **Behavioural Analytics:** 30–40 hours
- **Liveness Detection:** 25–35 hours
- **Cross-Device Management:** 15–20 hours
- **DPoP Token Binding:** 20–30 hours
- **Jailbreak Detection:** 10–15 hours
- **Risk Scoring Model:** 25–35 hours
- **Testing & Validation:** 20–30 hours

**Total: 145–205 hours**

---

## Deployment

**Data Requirements:**
- 30+ days authentication history for ML training
- Behavioural profile per user (typing speed, location history)
- Device registrations and history

**Infrastructure:**
- ML training pipeline (AWS SageMaker or in-house)
- Real-time risk scoring (BFF + local model)
- FCM integration (Firebase Cloud Messaging)
- DynamoDB / Elasticsearch for session/behavioral data

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Phase 2B Planning
