# FIDO2.1 Biometric Passkey App — Enterprise Design Spec
**Date:** 2026-04-14  
**Status:** Approved  
**Revision:** 2 — Enterprise BFF Pattern  
**Architect:** Enterprise-grade  
**Audience:** CTO/CFO/COO, Security Architects, Product Owners, Developers  
**Compliance:** ISO27001 · GDPR · PII · FIDO2.1 · OWASP MASVS L2  
**Scale:** 10–15M customers · Multi-country Europe

---

## 1. Executive Summary

A production-ready Proof of Concept for FIDO2.1 compliant passkey authentication targeting European banking and telecommunications customers. Built in React Native (TypeScript) for iOS and Android, backed by a Node.js/TypeScript BFF (Backend for Frontend), and integrated with WSO2 Asgardeo SaaS as the CIAM Identity Provider.

The architecture is environment-portable: promoting from development to production requires changing a single configuration value on the mobile app (`BFF_BASE_URL`) and environment variables on the BFF. No mobile release is needed to switch Asgardeo tenants.

---

## 2. Strategic Goals

- FIDO2.1 passkey-only authentication (Face ID + fingerprint) — no passwords
- Zero client secrets on mobile devices (BFF pattern)
- ISO27001-aligned audit logging on every authentication event
- GDPR compliant: data minimization, right to erasure, EU data residency, consent management
- Horizontally scalable BFF for 10–15M concurrent users
- Multi-country EU support with i18n and per-country consent flows
- Single config swap to promote PoC → Production

---

## 3. Non-Goals (PoC Scope)

- Password fallback authentication
- Social / federated login
- Custom Asgardeo deployment (SaaS only)
- Push notification for step-up auth (extensibility hook provided)
- Fraud scoring engine (audit hook provided for integration)

---

## 4. Architecture

### 4.1 System Layers

```
┌─────────────────────────────────────────────────┐
│           React Native App (iOS + Android)       │
│           TypeScript · PKCE · Cert Pinning       │
│           Root/Jailbreak Detection · i18n (EU)   │
│                                                   │
│  ONE config value:  BFF_BASE_URL                  │
│  Dev  → https://api.dev.yourapp.com               │
│  Prod → https://api.yourapp.com                   │
└─────────────────────┬───────────────────────────┘
                      │ HTTPS + TLS 1.3
                      │ Certificate Pinning
                      │ DPoP-bound tokens
                      ▼
┌─────────────────────────────────────────────────┐
│   BFF — Backend for Frontend (Node.js/TypeScript)│
│                                                   │
│  /auth/initiate     → Asgardeo Native Auth        │
│  /auth/fido2/begin  → WebAuthn challenge          │
│  /auth/fido2/finish → Assert/Attest               │
│  /auth/token        → Token exchange              │
│  /auth/refresh      → Token refresh               │
│  /auth/logout       → Token revocation            │
│  /api/profile       → Asgardeo /userinfo          │
│  /api/dashboard     → Business data               │
│  /api/passkeys      → Passkey CRUD                │
│                                                   │
│  Security Layer:                                  │
│  • PKCE enforcement (S256)                        │
│  • Rate limiting (5 req/15 min per user/IP)       │
│  • DPoP token binding validation                  │
│  • ISO27001 structured audit logging              │
│  • GDPR: PII masking, consent, erasure hooks      │
│  • Security headers (HSTS, CSP, X-Frame-Options)  │
│  • Helmet.js + express-rate-limit                 │
│  • Token introspection                            │
└──────────────┬──────────────────────────────────┘
               │ mTLS + signed client_credentials
               │ (Client secret NEVER on mobile)
               ▼
┌─────────────────────────────────────────────────┐
│         WSO2 Asgardeo SaaS (CIAM / IdP)         │
│                                                   │
│  • FIDO2.1 Relying Party (RP)                    │
│  • Attestation validation (FIDO MDS v3)          │
│  • OIDC / OAuth2.1 token issuer                  │
│  • User store + passkey credential registry      │
│  • Audit logs → SIEM integration point           │
│  • EU data residency configured                  │
│  • Per-country consent management                │
└─────────────────────────────────────────────────┘
```

### 4.2 Integration Pattern

**BFF (Backend for Frontend)** — OWASP MASVS L2 and FIDO2 Alliance recommended pattern for mobile banking/telco:

- Mobile app knows only `BFF_BASE_URL` — no IdP URLs, no client secrets
- BFF holds Asgardeo `client_secret` server-side
- BFF proxies FIDO2 challenge/response, enforcing PKCE + DPoP
- BFF validates all tokens before forwarding to resources
- Single point of enforcement for rate limiting, audit logging, GDPR controls

### 4.3 Environment Portability

```typescript
// mobile/src/config/environment.ts — ONLY file changed per environment
export const ENV = {
  BFF_BASE_URL: 'https://api.dev.yourapp.com',
  // Change to prod URL → full production deployment
};

// backend/.env.development
ASGARDEO_BASE_URL=https://api.asgardeo.io/t/dev-org
ASGARDEO_CLIENT_ID=dev-client-id
ASGARDEO_CLIENT_SECRET=dev-client-secret
ASGARDEO_ORG=dev-org
NODE_ENV=development

// backend/.env.production
ASGARDEO_BASE_URL=https://api.asgardeo.io/t/prod-org
ASGARDEO_CLIENT_ID=prod-client-id
ASGARDEO_CLIENT_SECRET=prod-client-secret
ASGARDEO_ORG=prod-org
NODE_ENV=production
```

---

## 5. FIDO2.1 Data Flows

### 5.1 Registration (Passkey Enrollment)

```
Mobile App                    BFF                         Asgardeo
    │                          │                              │
    │── POST /auth/initiate ──→│── POST /oauth2/authorize ──→│
    │                          │← { flowId, authenticators }─│
    │← { sessionId, flowId } ──│                              │
    │                          │                              │
    │── POST /auth/fido2/begin─│── POST /authn ──────────────→│
    │   { sessionId, username }│   { flowId, FIDO2, user }   │
    │                          │← { creationOptions } ────────│
    │← { creationOptions } ────│                              │
    │                          │                              │
    │ react-native-passkey.create(creationOptions)            │
    │ [Biometric prompt — Face ID / Fingerprint]              │
    │← { attestation }         │                              │
    │                          │                              │
    │── POST /auth/fido2/finish│── POST /authn ──────────────→│
    │   { sessionId,           │   { flowId, attestation }   │
    │     attestation }        │                              │
    │                          │   Asgardeo validates:        │
    │                          │   • Attestation format       │
    │                          │   • FIDO MDS metadata        │
    │                          │   • UV=required flag         │
    │                          │   • Origin + rpId binding    │
    │                          │← { authCode } ───────────────│
    │                          │                              │
    │                          │── POST /oauth2/token ───────→│
    │                          │   { authCode, PKCE verifier }│
    │                          │← { access_token, id_token,  │
    │                          │    refresh_token } ──────────│
    │← { sessionToken } ───────│                              │
    │  (stored in SecureStore) │                              │
```

### 5.2 Authentication (Subsequent Login)

```
Mobile App                    BFF                         Asgardeo
    │── POST /auth/initiate ──→│── POST /oauth2/authorize ──→│
    │← { sessionId, flowId } ──│← { flowId } ─────────────── │
    │── POST /auth/fido2/begin─│── POST /authn ──────────────→│
    │   { sessionId, username }│← { assertionOptions } ───── │
    │← { assertionOptions } ───│                              │
    │                          │                              │
    │ react-native-passkey.get(assertionOptions)              │
    │ [Biometric prompt]                                      │
    │← { assertion }           │                              │
    │── POST /auth/fido2/finish│── POST /authn ──────────────→│
    │   { sessionId, assertion}│   Validates: counter,        │
    │                          │   signature, UV flag         │
    │                          │← { authCode } ───────────────│
    │                          │── POST /oauth2/token ───────→│
    │← { sessionToken } ───────│← { tokens } ─────────────── │
```

### 5.3 Token Refresh

```
Mobile App  →  BFF: POST /auth/refresh { sessionToken }
BFF → Asgardeo: POST /oauth2/token { refresh_token }
BFF ← Asgardeo: { new_access_token, new_refresh_token }
Mobile App ← BFF: { sessionToken } (rotated)
```

### 5.4 Logout

```
Mobile App  →  BFF: POST /auth/logout { sessionToken }
BFF → Asgardeo: POST /oauth2/revoke { refresh_token }
BFF → Clear server-side session
Mobile App ← BFF: 200 OK
Mobile App: Clear SecureStore → Navigate to WelcomeScreen
```

---

## 6. Screen Flow & Navigation

```
Unauthenticated Stack              Authenticated Stack
─────────────────────              ──────────────────────────────
SplashScreen                         Tab Navigator
    ↓                                ├── HomeScreen (Dashboard)
WelcomeScreen                        ├── ProfileScreen
├── RegisterScreen                   └── PasskeyManagerScreen
│     ├── CountrySelector (GDPR)           ├── List credentials
│     ├── ConsentScreen                    ├── Add passkey
│     └── BiometricEnrollScreen            └── Delete + erasure
└── LoginScreen
      └── BiometricPrompt (OS)      Header: LogoutButton
                                    Stack: ForgotPasswordScreen
                                    Stack: ChangeEmailScreen
                                    Stack: ConsentManagementScreen
```

---

## 7. Project Structure

```
fido2/
├── mobile/                              # React Native (TypeScript)
│   ├── src/
│   │   ├── screens/
│   │   │   ├── SplashScreen.tsx
│   │   │   ├── WelcomeScreen.tsx
│   │   │   ├── RegisterScreen.tsx
│   │   │   ├── ConsentScreen.tsx         # GDPR per-country consent
│   │   │   ├── LoginScreen.tsx
│   │   │   ├── HomeScreen.tsx
│   │   │   ├── ProfileScreen.tsx
│   │   │   ├── PasskeyManagerScreen.tsx
│   │   │   ├── ForgotPasswordScreen.tsx
│   │   │   └── ChangeEmailScreen.tsx
│   │   ├── navigation/
│   │   │   ├── AppNavigator.tsx          # Root — auth state guard
│   │   │   ├── AuthStack.tsx
│   │   │   └── MainTabs.tsx
│   │   ├── services/
│   │   │   ├── bff.ts                    # All BFF API calls (axios)
│   │   │   ├── fido2.ts                  # react-native-passkey wrapper
│   │   │   └── secureStorage.ts          # SecureStore abstraction
│   │   ├── store/
│   │   │   └── authStore.ts              # Zustand: tokens, user, state
│   │   ├── security/
│   │   │   ├── certificatePinning.ts     # SSL pin config
│   │   │   └── deviceIntegrity.ts        # Root/jailbreak/emulator detection
│   │   ├── i18n/
│   │   │   ├── en.json
│   │   │   ├── de.json
│   │   │   ├── fr.json
│   │   │   └── nl.json
│   │   ├── types/
│   │   │   ├── fido2.types.ts
│   │   │   ├── auth.types.ts
│   │   │   └── api.types.ts
│   │   └── config/
│   │       └── environment.ts            # BFF_BASE_URL only
│   ├── android/
│   ├── ios/
│   └── package.json
│
├── backend/                             # BFF (Node.js / TypeScript)
│   ├── src/
│   │   ├── middleware/
│   │   │   ├── rateLimiter.ts           # Per-user/IP rate limiting
│   │   │   ├── auditLogger.ts           # ISO27001 structured logging
│   │   │   ├── securityHeaders.ts       # Helmet config
│   │   │   └── dpopValidation.ts        # DPoP token binding
│   │   ├── routes/
│   │   │   ├── auth.ts                  # /auth/* — Asgardeo proxy
│   │   │   ├── profile.ts               # /api/profile
│   │   │   ├── dashboard.ts             # /api/dashboard
│   │   │   └── passkeys.ts              # /api/passkeys CRUD
│   │   ├── services/
│   │   │   ├── asgardeoClient.ts        # Asgardeo Native Auth API
│   │   │   ├── tokenService.ts          # PKCE, token exchange, refresh
│   │   │   └── gdprService.ts           # Erasure, consent, export
│   │   ├── types/
│   │   │   ├── asgardeo.types.ts
│   │   │   └── express.d.ts
│   │   └── index.ts
│   ├── .env.development
│   ├── .env.production
│   ├── tsconfig.json
│   └── package.json
│
└── architecture/
    ├── system-context.puml               # C4 Level 1
    ├── component-diagram.puml            # C4 Level 2
    ├── bpmn/
    │   ├── registration-flow.puml
    │   ├── login-flow.puml
    │   ├── biometric-enrollment-flow.puml
    │   ├── biometric-subsequent-login-flow.puml
    │   ├── logout-flow.puml
    │   ├── forgot-password-flow.puml
    │   └── change-email-flow.puml
    ├── sequence/
    │   ├── registration-sequence.puml     # Developer-level detail
    │   ├── authentication-sequence.puml
    │   ├── token-refresh-sequence.puml
    │   ├── logout-sequence.puml
    │   └── end-to-end-e2e.puml           # Executive / CTO view
    ├── adr/
    │   ├── ADR-001-bff-pattern.md
    │   ├── ADR-002-react-native-typescript.md
    │   ├── ADR-003-native-auth-api-no-redirect.md
    │   ├── ADR-004-react-native-passkey.md
    │   ├── ADR-005-zustand-auth-store.md
    │   ├── ADR-006-dpop-token-binding.md
    │   └── ADR-007-certificate-pinning.md
    └── security/report/
        └── security-assessment.md        # ISO27001, GDPR, FIDO2 threat model
```

---

## 8. Key Dependencies

### Mobile (React Native / TypeScript)
| Package | Purpose | Security Rationale |
|---|---|---|
| `react-native-passkey` | FIDO2.1 native passkey API | Only FIDO2.1 compliant RN library |
| `react-native-ssl-pinning` | Certificate pinning | Prevents MitM in banking context |
| `react-native-root-detection` | Root/jailbreak detection | OWASP MASVS L2 requirement |
| `expo-secure-store` | Encrypted token storage | OS-level encryption, not AsyncStorage |
| `axios` | HTTP client | Interceptors for token refresh + DPoP |
| `zustand` | Auth state | Minimal footprint, no Redux boilerplate |
| `i18next` + `react-i18next` | Internationalisation | Multi-country EU support |
| `@react-navigation/native` | Navigation | Standard, battle-tested |

### BFF (Node.js / TypeScript)
| Package | Purpose |
|---|---|
| `express` | HTTP server |
| `helmet` | Security headers (HSTS, CSP, X-Frame) |
| `express-rate-limit` | Rate limiting per user/IP |
| `jwks-rsa` + `jsonwebtoken` | JWKS-based JWT validation |
| `axios` | Asgardeo API calls |
| `winston` | ISO27001 structured audit logging |
| `dpop` / custom | DPoP proof validation |
| `dotenv` | Environment config |
| `cors` | CORS policy for mobile origin |

---

## 9. Enterprise Security Controls

| Domain | Threat | Control | Standard |
|---|---|---|---|
| FIDO2 | Replay attack | Single-use challenge + counter validation | FIDO2.1 §7 |
| FIDO2 | Credential phishing | Origin + rpId binding | FIDO2.1 §6 |
| FIDO2 | Authenticator spoofing | Attestation + FIDO MDS v3 validation | FIDO2.1 §8 |
| Transport | MitM | TLS 1.3 + certificate pinning | OWASP MASVS L2 |
| Token | Token theft | DPoP binding + SecureStore | OAuth 2.1 DPoP RFC |
| Token | Session hijacking | 15-min access token + refresh rotation | OAuth 2.0 BCP |
| Token | Token replay | DPoP nonce + jti claim | RFC 9449 |
| Mobile | Root compromise | Root/jailbreak detection + abort | OWASP MASVS L2 |
| Mobile | Reverse engineering | Emulator detection + obfuscation | OWASP MASVS L2 |
| Auth | Brute force | 5 attempts / 15 min rate limit | ISO27001 A.9 |
| Repudiation | Deny auth event | Signed FIDO2 assertion + audit log | ISO27001 A.12 |
| GDPR | PII exposure | Data minimization — credential ID only | GDPR Art.5 |
| GDPR | Erasure | Passkey delete → Asgardeo purge API | GDPR Art.17 |
| GDPR | Consent | Per-country consent screen + Asgardeo | GDPR Art.7 |
| GDPR | Data residency | Asgardeo EU region | GDPR Art.44 |

---

## 10. Asgardeo Setup Steps (Workshop — Full From Scratch)

1. Create org at `console.asgardeo.io` (EU region)
2. Create **Mobile Application** → note `clientId`
3. Enable **FIDO2 / Passkey** authenticator — set UV=required
4. Enable **Native Authentication API** (`response_mode=direct`)
5. Configure Digital Asset Links (Android) + AASA (iOS) for passkey domain binding
6. Create API resource → add `profile`, `dashboard`, `passkeys` scopes
7. Create BFF machine-to-machine app → `clientId` + `clientSecret`
8. Configure EU data residency in Asgardeo console
9. Enable audit logging → export to SIEM (optional for PoC)
10. Note all values → populate `backend/.env.development`

---

## 11. ADR Summary

| ADR | Decision | Rationale |
|---|---|---|
| ADR-001 | BFF pattern | Client secrets never on device; single URL swap for prod promotion |
| ADR-002 | TypeScript throughout | Type-safe FIDO2 data structures; ISO27001 auditability |
| ADR-003 | Native Auth API (no redirect) | Fully native UX; no browser context leakage |
| ADR-004 | `react-native-passkey` | Only FIDO2.1 compliant library for both platforms |
| ADR-005 | Zustand | Minimal auth state footprint; avoids Redux complexity |
| ADR-006 | DPoP token binding | RFC 9449 — sender-constrained tokens for banking grade |
| ADR-007 | Certificate pinning | OWASP MASVS L2 mandatory for banking/telco |

---

## 12. Architecture Artifacts Plan

| Artifact | Audience | Format |
|---|---|---|
| System Context (C4 L1) | CTO/CFO/COO, Business owners | PlantUML C4 |
| Component Diagram (C4 L2) | Product owners, Architects | PlantUML C4 |
| E2E High-level Flow | CTO/COO, Security Architects | PlantUML sequence |
| 7 BPMN Process Flows | Business owners, Product owners | PlantUML activity |
| Registration Sequence | Developers, Security architects | PlantUML sequence |
| Authentication Sequence | Developers, Security architects | PlantUML sequence |
| Token Refresh Sequence | Developers | PlantUML sequence |
| Logout Sequence | Developers, Security architects | PlantUML sequence |
| 7 ADRs | Architects, Tech leads | Markdown |
| Security Assessment | CISO, Security architects, Auditors | Markdown report |
