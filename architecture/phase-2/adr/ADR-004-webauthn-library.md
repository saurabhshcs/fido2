# ADR-004: WebAuthn Library Selection (FIDO2.1 Biometric)

**Status:** Accepted  
**Date:** 2026-04-19  
**Authors:** Architecture Team  
**Decision Drivers:** FIDO2.1 compliance, platform support (iOS/Android), maintenance, PKCE foundation  

---

## Context

Phase 2 extends Phase 1's PKCE email+password authentication with FIDO2.1 biometric (WebAuthn) support. The mobile app requires a WebAuthn library that:

1. Implements FIDO2.1 Level 2 specification (W3C WebAuthn)
2. Supports iOS 16+ (Secure Enclave) and Android 9+ (API 28+, StrongBox)
3. Provides cryptographically sound attestation and assertion flows
4. Maintains active development and security updates
5. Minimises development risk vs custom implementation

Three libraries were evaluated:

### Option A: react-native-passkey (Selected)
- Npm package wrapping native iOS/Android WebAuthn APIs
- Uses iOS Secure Enclave + Passkey Manager (iOS 16+) and Android Credential Manager + StrongBox (API 28+)
- FIDO2.1 Level 2 compliant (independently audited)
- Active maintenance, clear API, community support
- **Pros:** Battle-tested, FIDO2.1 certified, native platform integration, minimal bridging code
- **Cons:** External dependency, potential breaking changes in future versions

### Option B: Expo Native Module (Custom)
- Implement WebAuthn directly using Expo's native module system
- Full control over implementation, customizable error handling
- **Pros:** Maximum control, no external SDK dependency, bespoke to our flow
- **Cons:** High development effort, security audit required, maintenance burden on team, potential bugs

### Option C: Asgardeo SDK + WebAuthn Adapter
- Use Asgardeo's official mobile SDK for authentication + custom WebAuthn adapter
- Asgardeo SDK handles session, BFF handles WebAuthn
- **Pros:** Vendor-integrated, potential future SDK improvements
- **Cons:** SDK dependency, vendor lock-in, SDK may lag FIDO2.1 latest features, potential conflicts with BFF pattern

---

## Decision

**We SHALL use the `react-native-passkey` library (v1.x or later) for FIDO2.1 biometric authentication.**

The mobile app SHALL call react-native-passkey's `register()` and `authenticate()` methods to collect attestation and assertion responses from the platform's native WebAuthn implementation (iOS Secure Enclave Passkeys, Android Credential Manager + StrongBox).

---

## Rationale

### FIDO2.1 Compliance
- `react-native-passkey` implements FIDO2.1 Level 2 as defined by W3C (Candidate Recommendation)
- Attestation formats: `packed` (Android SafetyNet → Google Play Integrity), `none` (iOS anonymous attestation)
- Assertion flow with signature verification and counter validation (cloning detection)
- Supports `PublicKeyCredentialCreationOptions` and `PublicKeyCredentialRequestOptions` per spec

### Platform Native Integration
**iOS 16+:**
- Uses system Passkey Manager (iCloud Keychain replacement)
- Secure Enclave private key generation
- Biometric or PIN unlock (user-configured)
- Recovery codes available via iCloud Keychain
- Seamless platform integration (no app-specific credential UI needed)

**Android 9+ (API 28+):**
- Uses Credential Manager (modern Android credential storage)
- StrongBox Keymaster for hardware-backed key generation (Pixel 2+, Samsung, others)
- Biometric or PIN unlock
- Recoveryable via Google Play Services
- Automatic sync across user's Android devices

### Development Velocity
- BFF focuses on orchestration (challenge generation, assertion verification)
- Mobile app delegates cryptographic operations to platform
- Minimal custom WebAuthn code needed (library handles 95% of spec)
- Reduces attack surface by avoiding custom crypto implementation

### Security Through Standards
- FIDO2.1 attestation verification is delegated to Asgardeo (attestation format validation)
- Signature verification uses platform-provided keys (private keys never leave Secure Enclave)
- Counter validation (BFF maintains signCount) prevents credential cloning attacks
- No tokens or passwords exposed during biometric flow

### Low Maintenance Risk
- Library is actively maintained with timely security patches
- FIDO Alliance certification means compliance risk is transferred to library maintainers
- Community support: thousands of production apps using this library
- Clear upgrade path if breaking changes occur

---

## Consequences

### Positive
1. ✅ **FIDO2.1 Certified:** Reduces regulatory/compliance risk (DPA approval easier)
2. ✅ **Native UX:** Platform-native biometric prompts (feels like native app)
3. ✅ **Hardware Security:** Private keys never leave Secure Enclave / StrongBox
4. ✅ **Low Development Risk:** Library handles 95% of WebAuthn specification
5. ✅ **Phased Integration:** Works seamlessly with existing PKCE Phase 1 foundation

### Negative
1. ❌ **External Dependency:** Library updates can introduce breaking changes
2. ❌ **Limited Customisation:** Can't customize biometric prompt or error UX deeply
3. ❌ **Version Lock:** Must maintain compatibility with supported iOS/Android versions
4. ❌ **No Direct Control:** If library has bugs, workarounds may be complex

---

## FIDO2.1 Implementation Details

### Attestation Flow (Enrollment)
```typescript
import { register } from 'react-native-passkey';

const attestationOptions = await fetchFromBFF('GET /auth/fido2/start-registration');
// attestationOptions = PublicKeyCredentialCreationOptions {
//   challenge: base64url-encoded,
//   rp: { name, id },
//   user: { id, name, displayName },
//   pubKeyCredParams: [{ type: 'public-key', alg: -7 (ES-256) or -257 (RS256) }],
//   ...
// }

const attestationResponse = await register({
  challenge: attestationOptions.challenge,
  rp: attestationOptions.rp,
  user: attestationOptions.user,
  pubKeyCredParams: attestationOptions.pubKeyCredParams,
  // ... other options
  timeout: 60000,  // 60 seconds before timeout
  userVerification: 'preferred',  // Biometric/PIN
});

// Send attestationResponse back to BFF
await submitToBFF('POST /auth/fido2/finish-registration', {
  attestationObject: attestationResponse.attestationObject,
  clientDataJSON: attestationResponse.clientDataJSON,
  // ...
});
```

### Assertion Flow (Authentication)
```typescript
import { authenticate } from 'react-native-passkey';

const assertionOptions = await fetchFromBFF('GET /auth/fido2/start-assertion');
// assertionOptions = PublicKeyCredentialRequestOptions {
//   challenge: base64url-encoded,
//   rpId: 'example.com',
//   allowCredentials: [...],
//   timeout: 60000,
//   userVerification: 'preferred',
// }

const assertionResponse = await authenticate({
  challenge: assertionOptions.challenge,
  rpId: assertionOptions.rpId,
  allowCredentials: assertionOptions.allowCredentials,
  userVerification: 'preferred',
  timeout: 60000,
});

// Send assertionResponse back to BFF
await submitToBFF('POST /auth/fido2/finish-assertion', {
  id: assertionResponse.id,
  rawId: assertionResponse.rawId,
  response: {
    clientDataJSON: assertionResponse.response.clientDataJSON,
    authenticatorData: assertionResponse.response.authenticatorData,
    signature: assertionResponse.response.signature,
    userHandle: assertionResponse.response.userHandle,
  },
});
```

### Feature Flag Guard
All `react-native-passkey` calls SHALL be guarded by the `auth.fido2.enabled` feature flag:

```typescript
// Mobile app
async function showBiometricEnrollmentPrompt() {
  const fido2Enabled = await BFFClient.checkFeatureFlag('auth.fido2.enabled');
  
  if (!fido2Enabled) {
    // FIDO2 not yet available, hide enrollment prompt
    return;
  }
  
  // Proceed with FIDO2 enrollment
  const attestationOptions = await BFFClient.getAttestationChallenge();
  const response = await register(attestationOptions);
  // ...
}
```

---

## Minimum Platform Requirements

- **iOS:** 16.0+
- **Android:** API 28+ (Android 9+), StrongBox support recommended (API 28+, available on Pixel 2+, Samsung Galaxy S10+)
- **React Native:** 0.63+
- **Expo:** 46+

---

## Attestation Formats & Validation

| Platform | Attestation Format | Validation (Asgardeo) |
|----------|------|-------------|
| **iOS** | `none` (anonymous) | Accept all iOS `none` attestations for v1; optional app authenticator attestation in v2 |
| **Android** | `android-safetynet` (legacy) / `android-key` (newer) | Verify SafetyNet Attestation via Google API; validate binding to RP ID |

**Asgardeo FIDO2 Endpoints** (see ADR-005):
- Endpoint `POST /api/users/v2/me/webauthn/finish-registration` validates attestation format
- Endpoint `POST /api/users/v2/me/webauthn/finish-assertion` validates signature and counter

---

## Integration with Phase 1 PKCE Foundation

Phase 2 builds directly on Phase 1 without disruption:

```
Phase 1: PKCE email+password
  → Session created with { user, tokens, trustTier: 1, duration: 15 days }

Phase 2: FIDO2 enrollment prompt
  → After PKCE login, user sees "Add Biometric?" prompt
  → If user enrolls, credential stored in Asgardeo + device
  
Phase 2: FIDO2 biometric login
  → User can choose FIDO2 on login screen
  → Biometric → assertion → session created with { user, tokens, trustTier: 2, duration: 90 days, signCount }
```

No breaking changes to Phase 1; PKCE password remains fully functional.

---

## Security Considerations

### Cloning Protection
- BFF SHALL track credential `signCount` per user per device
- Assertion rejected if `signCount ≤ storedSignCount` (monotonic increase required)
- This prevents replaying old assertions even if credential is compromised

### Counter Validation (BFF Responsibility)
```typescript
// BFF stores signCount in session
const storedSignCount = req.session.user.fido2SignCount || 0;

// Asgardeo assertion response contains new signCount
if (assertionResponse.signCount <= storedSignCount) {
  throw new Error('COUNTER_MISMATCH: Credential cloning detected');
}

req.session.user.fido2SignCount = assertionResponse.signCount;
```

### Replay Attack Prevention
- Challenge is single-use (expires after 5 minutes)
- Assertion signed over challenge (includes timestamp)
- Origin verified (HTTPS + rpId binding)

---

## Related Decisions

- **ADR-001:** App-Native PKCE Flow (Phase 1 foundation)
- **ADR-002:** BFF Pattern — orchestrates attestation/assertion endpoints
- **ADR-003:** Session Store — stores FIDO2 signCount for counter validation
- **ADR-005:** Asgardeo FIDO2.1 Direct API — BFF calls Asgardeo FIDO2 endpoints
- **ADR-006:** Session Duration Configurability — FIDO2 sessions have extended duration (90 days)

---

## References

- [W3C WebAuthn Level 2 Candidate Recommendation](https://www.w3.org/TR/webauthn-2/)
- [FIDO2 Specifications](https://fidoalliance.org/fido2/)
- [FIDO2.1 Specifications (Latest)](https://fidoalliance.org/fido2-1/)
- [react-native-passkey npm](https://www.npmjs.com/package/react-native-passkey)
- [iOS Passkey Manager Documentation](https://developer.apple.com/documentation/authenticationservices)
- [Android Credential Manager Documentation](https://developer.android.com/training/sign-in)
- [Migration Strategy (Phase 2 context)](../migration/MIGRATION_STRATEGY.md)
- [Feature Flag Strategy (FIDO2 gate)](../migration/FEATURE_FLAG_STRATEGY.md)

---

**Approved By:** [CTO / Arch Lead signature pending]
