# FIDO2.1 Biometric Passkey App — Design Spec
**Date:** 2026-04-14  
**Status:** Approved  
**Audience:** Developers, Security Architects, Workshop Facilitators

---

## 1. Overview

A production-realistic, workshop-grade mobile application demonstrating FIDO2.1 compliant passkey authentication (Face ID + fingerprint) integrated with WSO2 Asgardeo SaaS as the CIAM Identity Provider. Built in React Native (TypeScript) for iOS and Android, with a Node.js/TypeScript Express resource server.

The app uses Asgardeo's **Native Authentication API** — no redirect to hosted login pages. All auth UI is owned by the mobile app. Asgardeo acts as the FIDO2 Relying Party (RP) and token issuer.

---

## 2. Goals

- Teach FIDO2.1 passkey registration and authentication end-to-end
- Demonstrate embedded CIAM integration (no redirect UX)
- Show native biometric UX on iOS (Face ID / Touch ID) and Android (fingerprint / face)
- Cover the full user journey: register → login → manage passkeys → view protected resources → logout
- Produce comprehensive architecture artifacts (PlantUML) for all stakeholder audiences
- Deliver a security assessment report covering key threat vectors

---

## 3. Non-Goals

- No password fallback (passkeys-only for simplicity)
- No social login
- No multi-tenancy
- No push notifications
- No custom Asgardeo deployment (SaaS only)

---

## 4. Architecture

### 4.1 System Layers

```
┌─────────────────────────────────────────────────────┐
│              React Native App (iOS + Android)        │
│              TypeScript · react-native-passkey        │
│                                                       │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────┐ │
│  │ Register │  │  Login   │  │  Protected Screens  │ │
│  │  Screen  │  │  Screen  │  │  Profile + Dashboard│ │
│  └────┬─────┘  └────┬─────┘  └────────┬───────────┘ │
└───────┼──────────────┼─────────────────┼─────────────┘
        │              │                 │
        ▼              ▼                 ▼
┌───────────────────────────┐  ┌────────────────────────┐
│   WSO2 Asgardeo (SaaS)    │  │  Node.js Resource API  │
│                           │  │  TypeScript · Express  │
│  • Native Auth API        │  │                        │
│  • FIDO2.1 Relying Party  │  │  GET /api/profile      │
│  • WebAuthn endpoints     │  │  GET /api/dashboard    │
│  • JWT/OIDC token issuer  │  │                        │
│  • User store + audit log │  │  Validates Asgardeo    │
│                           │  │  JWT (JWKS endpoint)   │
└───────────────────────────┘  └────────────────────────┘
```

### 4.2 Integration Approach

**Approach A — Native Auth API + Direct FIDO2** (selected)

The React Native app calls Asgardeo's Native Authentication REST API directly for all auth steps. No OAuth2 redirect / browser handoff. The FIDO2 WebAuthn challenge is handled by `react-native-passkey`, which invokes platform authenticators (Secure Enclave on iOS, Android Keystore on Android).

---

## 5. Screen Flow & Navigation

```
Unauthenticated Stack              Authenticated Stack
─────────────────────              ──────────────────────────────
SplashScreen                         Tab Navigator
    ↓                                ├── HomeScreen (Dashboard stats)
WelcomeScreen                        ├── ProfileScreen (user info)
├── RegisterScreen                   └── PasskeyManagerScreen
│     └── BiometricPrompt (OS)             ├── List passkeys
└── LoginScreen                            └── Delete passkey
      └── BiometricPrompt (OS)
                                      Header: LogoutButton
                                      Stack: ForgotPasswordScreen
                                      Stack: ChangeEmailScreen
```

---

## 6. FIDO2.1 Data Flows

### 6.1 Registration Flow

```
App → POST /oauth2/authorize (response_type=code, scope=openid, prompt=create)
    → Asgardeo returns { flowId, authenticators }

App → POST /authn { flowId, selectedAuthenticator: FIDO2, username }
    → Asgardeo returns { flowId, WebAuthn PublicKeyCredentialCreationOptions }

react-native-passkey.create(creationOptions)
    → Platform biometric prompt
    → Returns { id, rawId, response: { attestationObject, clientDataJSON } }

App → POST /authn { flowId, credential: <attestation> }
    → Asgardeo validates attestation, stores credential
    → Returns { authCode }

App → POST /oauth2/token { code: authCode, grant_type: authorization_code }
    → { access_token, id_token, refresh_token }

Store tokens in Expo SecureStore
```

### 6.2 Authentication Flow (Subsequent Login)

```
App → POST /oauth2/authorize (response_type=code, scope=openid)
    → Asgardeo returns { flowId, authenticators }

App → POST /authn { flowId, selectedAuthenticator: FIDO2, username }
    → Asgardeo returns { flowId, WebAuthn PublicKeyCredentialRequestOptions }

react-native-passkey.get(requestOptions)
    → Platform biometric prompt
    → Returns { id, rawId, response: { authenticatorData, clientDataJSON, signature } }

App → POST /authn { flowId, assertion: <assertion> }
    → Asgardeo validates assertion
    → Returns { authCode }

App → POST /oauth2/token { code: authCode } → tokens
```

### 6.3 Token Refresh Flow

```
On 401 from resource server:
App → POST /oauth2/token { grant_type: refresh_token, refresh_token }
    → New { access_token, refresh_token }
    → Retry original request
```

### 6.4 Logout Flow

```
App → POST /oauth2/revoke { token: refresh_token }
App → DELETE SecureStore (clear all tokens)
App → Navigate to WelcomeScreen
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
│   │   │   ├── LoginScreen.tsx
│   │   │   ├── HomeScreen.tsx
│   │   │   ├── ProfileScreen.tsx
│   │   │   ├── PasskeyManagerScreen.tsx
│   │   │   ├── ForgotPasswordScreen.tsx
│   │   │   └── ChangeEmailScreen.tsx
│   │   ├── navigation/
│   │   │   ├── AppNavigator.tsx
│   │   │   ├── AuthStack.tsx
│   │   │   └── MainTabs.tsx
│   │   ├── services/
│   │   │   ├── asgardeo.ts             # Native Auth API calls
│   │   │   ├── fido2.ts               # react-native-passkey wrapper
│   │   │   └── api.ts                  # Resource server calls + interceptor
│   │   ├── store/
│   │   │   └── authStore.ts            # Zustand auth state
│   │   ├── types/
│   │   │   ├── fido2.types.ts
│   │   │   └── auth.types.ts
│   │   └── config/
│   │       └── constants.ts            # Asgardeo + API endpoints
│   ├── android/
│   ├── ios/
│   └── package.json
│
├── backend/                             # Node.js (TypeScript)
│   ├── src/
│   │   ├── middleware/
│   │   │   └── jwkAuth.ts              # JWKS JWT validation
│   │   ├── routes/
│   │   │   ├── profile.ts
│   │   │   └── dashboard.ts
│   │   ├── types/
│   │   │   └── express.d.ts
│   │   └── index.ts
│   ├── tsconfig.json
│   └── package.json
│
└── architecture/
    ├── system-context.puml
    ├── component-diagram.puml
    ├── bpmn/
    │   ├── registration-flow.puml
    │   ├── login-flow.puml
    │   ├── biometric-enrollment-flow.puml
    │   ├── biometric-subsequent-login-flow.puml
    │   ├── logout-flow.puml
    │   ├── forgot-password-flow.puml
    │   └── change-email-flow.puml
    ├── sequence/
    │   ├── registration-sequence.puml
    │   ├── authentication-sequence.puml
    │   ├── token-refresh-sequence.puml
    │   └── logout-sequence.puml
    ├── adr/
    │   ├── ADR-001-react-native-typescript.md
    │   ├── ADR-002-native-auth-api-no-redirect.md
    │   ├── ADR-003-react-native-passkey.md
    │   ├── ADR-004-zustand-auth-store.md
    │   └── ADR-005-jwks-jwt-validation.md
    └── security/report/
        └── security-assessment.md
```

---

## 8. Key Dependencies

### Mobile (React Native / TypeScript)
| Package | Purpose |
|---|---|
| `react-native-passkey` | FIDO2.1 native passkey API |
| `@react-navigation/native` + `@react-navigation/stack` + `@react-navigation/bottom-tabs` | Navigation |
| `zustand` | Auth state management |
| `expo-secure-store` | Encrypted token storage |
| `axios` | HTTP client with interceptors |
| `react-native-vector-icons` | UI icons |

### Backend (Node.js / TypeScript)
| Package | Purpose |
|---|---|
| `express` | HTTP server |
| `jwks-rsa` | Fetch Asgardeo JWKS public keys |
| `jsonwebtoken` | JWT validation |
| `cors` | CORS policy |
| `helmet` | Security headers |

---

## 9. Asgardeo Setup Steps (Workshop)

1. Create Asgardeo organization at `console.asgardeo.io`
2. Create a **Mobile Application** registration
3. Enable **FIDO2 / Passkeys** authenticator
4. Configure Native Authentication API (enable `response_mode=direct`)
5. Set allowed origins (Android `assetlinks.json`, iOS `apple-app-site-association`)
6. Note: `clientId`, `orgName`, `baseUrl` for mobile config
7. Create an API resource, add `profile` and `dashboard` scopes
8. Configure Node.js backend as a registered API resource

---

## 10. Security Posture Summary

| Threat | FIDO2.1 Mitigation |
|---|---|
| Replay attack | Single-use challenge bound to origin + rpId + timestamp |
| Session hijacking | 15-min access tokens + refresh rotation + SecureStore |
| Repudiation | Signed assertions (device private key) + Asgardeo audit trail |
| Phishing | Passkeys are origin-bound — credential unusable on fake origin |
| MitM | TLS required + channel binding in WebAuthn clientDataJSON |
| Biometric spoofing | Platform authenticator (Secure Enclave / Keystore) handles liveness |
| Token theft | Stored in OS-encrypted SecureStore, not AsyncStorage |

Full analysis: `architecture/security/report/security-assessment.md`

---

## 11. Architecture Artifacts

All PlantUML diagrams are audience-layered:
- **C-level (CTO/CFO/COO):** System context, end-to-end business flow
- **Product/Business owners:** BPMN process flows (7 flows)
- **Security architects:** Threat model, sequence diagrams with crypto details
- **Developers:** Component diagram, low-level sequence diagrams, ADRs

---

## 12. ADR Summary

| ADR | Decision | Rationale |
|---|---|---|
| ADR-001 | TypeScript throughout | Type-safe FIDO2 data structures; workshop clarity |
| ADR-002 | Native Auth API (no redirect) | Fully native UX; teaches API internals explicitly |
| ADR-003 | `react-native-passkey` | Only library supporting FIDO2.1 on both platforms natively |
| ADR-004 | Zustand for auth store | Minimal boilerplate vs Redux; sufficient for auth state |
| ADR-005 | JWKS JWT validation | Stateless, auto-rotating key validation; production pattern |
