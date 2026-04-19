# Asgardeo WSO2 Configuration Guide
## Multi-Tenant Organization Setup for FIDO2 Authentication Modernisation

**Target Audience:** Asgardeo WSO2 Super-User Administrator  
**Version:** 1.0  
**Date:** 2026-04-19  
**Status:** Configuration Ready

---

## Executive Overview

This configuration guide provides comprehensive instructions for establishing a multi-tenant organizational hierarchy within WSO2 Asgardeo to support two distinct business units (Core and Travel) with isolated authentication infrastructures, whilst maintaining a unified and consistent authentication pattern across all end-user applications.

### Key Principles
- **Organisational Isolation:** Strict tenant separation ensuring no cross-business-unit data leakage
- **Authentication Consistency:** Unified authentication pattern (OAuth 2.0 PKCE + OIDC) across all applications
- **Non-Sharing:** Web and mobile applications bound exclusively to their parent business unit
- **Scalability:** Structure supports future expansion to additional business units without architectural refactoring
- **Security:** Role-based access control (RBAC) per business unit, administrative segregation

---

## Prerequisites

### System Requirements
- WSO2 Asgardeo cloud instance with super-user administrator access
- WSO2 Identity Server version: 6.0+ (or equivalent Asgardeo SaaS tier)
- Administrative credentials with organisation creation privileges
- Network connectivity to Asgardeo dashboard and management console
- Multi-factor authentication (MFA) enabled for administrator account (recommended)

### Knowledge Requirements
- Understanding of OAuth 2.0 and OIDC flows
- Familiarity with WSO2 identity management concepts (realms, tenants, organisations)
- Basic web application and mobile application architecture
- Understanding of public/end-user authentication vs internal/employee SSO

### Scope Clarification
- **In Scope:** Public-facing end-user authentication configuration across business units
- **Out of Scope:** Asgardeo administrator SSO and internal employee authentication (separate engagement required)

---

## Organisational Hierarchy Design

### Target Structure

```
┌─────────────────────────────────────────────────────────────┐
│                   Parent Organization                       │
│             (FIDO2 Authentication Platform)                 │
├─────────────────────────────────────────┬───────────────────┤
│                                         │                   │
│          Business Unit: Core            │  Business Unit: Travel
│                                         │
├─────────────────┬─────────────────┐    ├─────────────────┬──────────────┐
│                 │                 │    │                 │              │
│   Web App 1     │   Web App 2     │    │   Web App 1     │  Web App 2   │
│   (Core Web)    │   (Core Web)    │    │   (Travel Web)  │  (Travel Web)│
│                 │                 │    │                 │              │
├─────────────────┼─────────────────┤    ├─────────────────┼──────────────┤
│                 │                 │    │                 │              │
│  Mobile App 1   │  Mobile App 2   │    │  Mobile App 1   │ Mobile App 2 │
│  (Core Mobile)  │  (Core Mobile)  │    │  (Travel Mobile)│(Travel Mobile)
│                 │                 │    │                 │              │
└─────────────────┴─────────────────┘    └─────────────────┴──────────────┘

Isolation Boundaries: ═════════════════════════════════════════
  • No cross-unit API access
  • Separate credential stores per business unit
  • Independent session management
  • Isolated audit logs
  • Segregated administrator roles
```

### Key Characteristics

| Aspect | Core Business Unit | Travel Business Unit |
|--------|-------------------|----------------------|
| **Purpose** | Primary customer authentication | Travel-specific authentication |
| **Applications** | 2 web + 2 mobile (4 total) | 2 web + 2 mobile (4 total) |
| **User Population** | Core customer base | Travel-specific customers |
| **Data Residency** | Shared infrastructure, logically isolated | Shared infrastructure, logically isolated |
| **Authentication Flow** | Common OAuth 2.0 PKCE + OIDC | Common OAuth 2.0 PKCE + OIDC |
| **Credential Storage** | Asgardeo managed (business unit scoped) | Asgardeo managed (business unit scoped) |
| **Cross-Unit Access** | Prohibited | Prohibited |

---

## Step 1: Create Parent Organization

### 1.1 Access Asgardeo Console

1. Navigate to **Asgardeo Console**: https://console.asgardeo.io
2. Authenticate using super-user administrator credentials
3. Ensure MFA challenge is completed (if configured)
4. Verify you are logged in as super-user (verify role in top-right corner)

### 1.2 Create Parent Organization

1. From the main dashboard, navigate to **Organizations** (sidebar menu)
2. Click **+ Create Organization**
3. Fill in organization details:

   | Field | Value | Notes |
   |-------|-------|-------|
   | **Organization Name** | FIDO2 Authentication Platform | Parent-level identifier |
   | **Organization Description** | Multi-tenant FIDO2 biometric authentication platform supporting Core and Travel business units | Descriptive purpose |
   | **Organization Type** | Parent Organization | Explicitly select "parent" (not sub-organization) |
   | **Region** | [Select applicable region] | Default recommended for latency optimization |
   | **Data Residency** | [Compliance region] | GDPR: EU region recommended |

4. **Advanced Settings** (optional but recommended):
   - Enable **Audit Logging**: ✓ (immutable audit trail)
   - Enable **Session Management**: ✓ (session control across business units)
   - Enable **Rate Limiting**: ✓ (DDoS/brute-force protection)

5. Click **Create**

### 1.3 Verify Parent Organization

After creation, verify the organization appears in the Organizations list with:
- Status: **Active**
- Type: **Parent Organization**
- Organization ID: Note this ID (example: `org_1234567890ab`)

**Parent Organization ID (save for reference):**
```
PARENT_ORG_ID = [INSERT GENERATED ID HERE]
```

---

## Step 2: Create Business Unit Organizations

### 2.1 Create "Core" Business Unit

1. From **Organizations** → select **FIDO2 Authentication Platform** (parent org)
2. Click **+ Create Sub-Organization** (or **+ Add Business Unit**)
3. Fill in business unit details:

   | Field | Value |
   |-------|-------|
   | **Business Unit Name** | Core |
   | **Business Unit Description** | Primary customer authentication and FIDO2 biometric enrollment |
   | **Business Unit Type** | Sub-Organization |
   | **Parent Organization** | FIDO2 Authentication Platform |
   | **Administrator Email** | [core-admin@company.com] |

4. **Isolation Settings**:
   - Enable **Tenant Isolation**: ✓ (enforces data separation)
   - Enable **RBAC** (Role-Based Access Control): ✓
   - Disable **Cross-Org Data Sharing**: ✓

5. Click **Create**

**Core Business Unit ID (save for reference):**
```
CORE_ORG_ID = [INSERT GENERATED ID HERE]
CORE_ADMIN_EMAIL = [core-admin@company.com]
```

### 2.2 Create "Travel" Business Unit

Repeat the same process for Travel business unit:

1. From **Organizations** → select **FIDO2 Authentication Platform** (parent org)
2. Click **+ Create Sub-Organization**
3. Fill in business unit details:

   | Field | Value |
   |-------|-------|
   | **Business Unit Name** | Travel |
   | **Business Unit Description** | Travel-specific customer authentication and FIDO2 biometric enrollment |
   | **Business Unit Type** | Sub-Organization |
   | **Parent Organization** | FIDO2 Authentication Platform |
   | **Administrator Email** | [travel-admin@company.com] |

4. **Isolation Settings**: Same as Core (tenant isolation enabled, cross-org sharing disabled)
5. Click **Create**

**Travel Business Unit ID (save for reference):**
```
TRAVEL_ORG_ID = [INSERT GENERATED ID HERE]
TRAVEL_ADMIN_EMAIL = [travel-admin@company.com]
```

### 2.3 Verify Business Unit Creation

In the Organizations hierarchy view, confirm:
```
FIDO2 Authentication Platform (Parent)
├── Core (Business Unit) — Status: Active
└── Travel (Business Unit) — Status: Active
```

---

## Step 3: Configure Business Unit Administrators

### 3.1 Assign Administrator Roles to Core Business Unit

1. Navigate to **Core** business unit organization
2. Go to **Administrators** (or **Roles & Permissions**)
3. Click **+ Assign Administrator**
4. Enter administrator details:

   | Field | Value |
   |-------|-------|
   | **Email Address** | [core-admin@company.com] |
   | **Role** | Organization Administrator |
   | **Scope** | Core Business Unit (not parent, not Travel) |
   | **Permissions** | • Manage applications • Manage users • View audit logs • Configure policies |

5. Click **Assign**
6. Verify invitation email sent to administrator

### 3.2 Assign Administrator Roles to Travel Business Unit

Repeat for Travel:

1. Navigate to **Travel** business unit organization
2. Go to **Administrators**
3. Assign **travel-admin@company.com** as Organization Administrator for Travel only
4. Verify no cross-unit access (Travel admin cannot see Core applications, users, or logs)

### 3.3 Verify Administrator Isolation

Test administrator isolation:
- Log in as **core-admin@company.com**
  - Should see: Core applications, Core users, Core audit logs
  - Should NOT see: Travel applications, Travel users, Travel audit logs
- Log in as **travel-admin@company.com**
  - Should see: Travel applications, Travel users, Travel audit logs
  - Should NOT see: Core applications, Core users, Core audit logs

---

## Step 4: Register Applications per Business Unit

### 4.1 Core Business Unit — Web Application 1

#### 4.1.1 Create Application Registration

1. Log in as **core-admin@company.com** (Core business unit context)
2. Navigate to **Applications**
3. Click **+ Create Application** (or **+ Register Application**)
4. Select application type: **Web Application**
5. Fill in application details:

   | Field | Value | Notes |
   |-------|-------|-------|
   | **Application Name** | Core Web Application 1 | User-friendly name |
   | **Application Description** | Primary web application for Core business unit customers | Purpose statement |
   | **Application Type** | Web Application | Standard web app |
   | **Protocol** | OAuth 2.0 / OIDC | Required for authentication pattern |
   | **Grant Types** | Authorization Code + PKCE | Phase 1 architecture pattern |

6. **Redirect URIs** (configure based on deployment environment):

   ```
   # Development
   http://localhost:3000/auth/callback
   http://localhost:3000/auth/session
   
   # Staging
   https://core-web-staging.company.com/auth/callback
   https://core-web-staging.company.com/auth/session
   
   # Production
   https://core-web-prod.company.com/auth/callback
   https://core-web-prod.company.com/auth/session
   ```

7. **Logout URI** (post-logout redirect):
   ```
   https://core-web-prod.company.com/auth/logout
   ```

8. **PKCE Configuration**:
   - Require PKCE for Authorization Code: **✓ Mandatory**
   - PKCE Code Challenge Method: **S256** (SHA-256)

9. Click **Register**

#### 4.1.2 Retrieve Application Credentials

After registration, Asgardeo generates:
- **Client ID**: `[core_web_app_1_client_id]`
- **Client Secret**: `[core_web_app_1_client_secret]`
- **OIDC Issuer URL**: `https://[core-org-id].asgardeo.io`

**Save for BFF configuration:**
```
CORE_WEB_APP_1_CLIENT_ID=[value]
CORE_WEB_APP_1_CLIENT_SECRET=[value]
CORE_OIDC_ISSUER=https://[core-org-id].asgardeo.io
```

#### 4.1.3 Configure Authentication Policy for Core Web App 1

1. Go to **Policies** → **Authentication Policies** (or **Conditional Authentication**)
2. Select Core Web App 1
3. Configure authentication flow:

   **Step 1: Basic Authentication**
   ```
   - Allow email + password (Phase 1)
   - Allow biometric/WebAuthn (Phase 2 onwards)
   - Require PKCE verifier validation
   ```

   **Step 2: Risk-Based MFA (Phase 2A onwards)**
   ```
   - If risk score > 60: Trigger MFA
   - MFA options: OTP (email/SMS), FIDO2 biometric
   ```

4. Click **Save**

---

### 4.2 Core Business Unit — Web Application 2

Repeat the process for Core Web Application 2:

1. **Application Name:** Core Web Application 2
2. **Redirect URIs:** Updated URLs for Web App 2 (e.g., different domain or path)
3. **Same authentication policy** as Core Web App 1 (consistent pattern)
4. Retrieve and save credentials:
   ```
   CORE_WEB_APP_2_CLIENT_ID=[value]
   CORE_WEB_APP_2_CLIENT_SECRET=[value]
   ```

---

### 4.3 Core Business Unit — Mobile Application 1

#### 4.3.1 Create Mobile Application Registration

1. Click **+ Create Application**
2. Select application type: **Mobile Application**
3. Fill in application details:

   | Field | Value |
   |-------|-------|
   | **Application Name** | Core Mobile Application 1 |
   | **Application Description** | Primary mobile app for Core business unit customers (iOS/Android) |
   | **Application Type** | Mobile Application |
   | **Protocol** | OAuth 2.0 / OIDC |
   | **Grant Types** | Authorization Code + PKCE |

4. **Redirect Scheme** (configure for mobile):
   ```
   # iOS
   core-mobile-app-1://oauth/callback
   
   # Android
   core.mobile.app1://oauth/callback
   ```

5. **Deep Linking** (optional, for app-to-app navigation):
   ```
   core://auth/complete
   ```

6. **PKCE Configuration**:
   - Require PKCE: **✓ Mandatory**
   - Code Challenge Method: **S256**

7. **Certificate Pinning** (Phase 2A+):
   - Public Key Hash (SHA-256): [BFF certificate public key]
   - Enable: ✓

8. Click **Register**

#### 4.3.2 Retrieve Mobile Credentials

```
CORE_MOBILE_APP_1_CLIENT_ID=[value]
CORE_MOBILE_APP_1_CLIENT_SECRET=[value]
```

---

### 4.4 Core Business Unit — Mobile Application 2

Repeat for Core Mobile Application 2 with updated redirect scheme:
```
core-mobile-app-2://oauth/callback
core.mobile.app2://oauth/callback
```

Save credentials:
```
CORE_MOBILE_APP_2_CLIENT_ID=[value]
CORE_MOBILE_APP_2_CLIENT_SECRET=[value]
```

---

### 4.5 Travel Business Unit — Applications (Web 1, Web 2, Mobile 1, Mobile 2)

Repeat the exact same registration process for Travel business unit, maintaining **identical authentication policies** but ensuring **strict isolation**:

**Travel Web Application 1:**
```
TRAVEL_WEB_APP_1_CLIENT_ID=[value]
TRAVEL_WEB_APP_1_CLIENT_SECRET=[value]
Redirect URI: https://travel-web-prod.company.com/auth/callback
```

**Travel Web Application 2:**
```
TRAVEL_WEB_APP_2_CLIENT_ID=[value]
TRAVEL_WEB_APP_2_CLIENT_SECRET=[value]
```

**Travel Mobile Application 1:**
```
TRAVEL_MOBILE_APP_1_CLIENT_ID=[value]
TRAVEL_MOBILE_APP_1_CLIENT_SECRET=[value]
Redirect Scheme: travel-mobile-app-1://oauth/callback
```

**Travel Mobile Application 2:**
```
TRAVEL_MOBILE_APP_2_CLIENT_ID=[value]
TRAVEL_MOBILE_APP_2_CLIENT_SECRET=[value]
Redirect Scheme: travel-mobile-app-2://oauth/callback
```

---

## Step 5: Configure Common Authentication Pattern

### 5.1 Unified Authentication Flow (OAuth 2.0 PKCE + OIDC)

All 8 applications (4 per business unit) follow the **identical authentication pattern**:

```
┌─────────────────────────────────────────────────────────────┐
│                    Mobile / Web App                         │
│                (Business Unit Specific)                     │
└────────────────────────┬────────────────────────────────────┘
                         │
                         │ 1. Initiate PKCE flow
                         │    (generate code_challenge)
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                 Backend-for-Frontend (BFF)                  │
│              Express.js Orchestration Layer                 │
│            (Common across all business units)               │
└────────────────────────┬────────────────────────────────────┘
                         │
                         │ 2. POST /auth/initiate
                         │    (email submission)
                         │
                         │ 3. POST /auth/submit
                         │    (password submission)
                         │
                         │ 4. Code exchange (server-side)
                         │    PKCE verifier validation
                         ▼
┌─────────────────────────────────────────────────────────────┐
│           Asgardeo WSO2 (Business Unit Tenant)              │
│        [Core] or [Travel] isolated credential store         │
│                                                              │
│  • User directory (business unit scoped)                    │
│  • FIDO2 credential store (business unit scoped)            │
│  • Token issuance (business unit scoped)                    │
│  • Audit logging (business unit scoped)                     │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 OIDC Configuration per Business Unit

#### Core Business Unit OIDC Configuration

1. Log in as **core-admin@company.com**
2. Navigate to **Settings** → **Identity Providers** → **OIDC Configuration**
3. Configure OIDC parameters:

   | Parameter | Value |
   |-----------|-------|
   | **Issuer** | `https://[core-org-id].asgardeo.io` |
   | **Token Endpoint** | `https://[core-org-id].asgardeo.io/oauth2/token` |
   | **Authorization Endpoint** | `https://[core-org-id].asgardeo.io/oauth2/authorize` |
   | **User Info Endpoint** | `https://[core-org-id].asgardeo.io/oauth2/userinfo` |
   | **Scopes Supported** | `openid profile email offline_access` |
   | **ID Token** | Signed (RS256), include email + displayName + sub |
   | **Access Token** | Bearer token, 1-hour expiry |
   | **Refresh Token** | Enabled, 7-day sliding window |

4. **Claims Mapping:**
   ```json
   {
     "sub": "user_id",
     "email": "email_address",
     "displayName": "full_name",
     "given_name": "first_name",
     "family_name": "last_name",
     "picture": "profile_picture_url",
     "crmId": "crm_customer_id"
   }
   ```

5. Click **Save**

#### Travel Business Unit OIDC Configuration

Repeat identical configuration for Travel business unit:
- **Issuer**: `https://[travel-org-id].asgardeo.io`
- **Token Endpoint**: `https://[travel-org-id].asgardeo.io/oauth2/token`
- Same claims mapping and scopes

---

## Step 6: Configure Isolation & Security Policies

### 6.1 Tenant Isolation Verification

For **each business unit**, verify isolation is enforced:

1. Navigate to **Settings** → **Security Policies**
2. Confirm the following are enabled:

   | Policy | Status | Purpose |
   |--------|--------|---------|
   | **Cross-Organization Data Sharing** | ✗ Disabled | Prevents Core ↔ Travel data access |
   | **Cross-Tenant User Access** | ✗ Disabled | Users in Core cannot authenticate with Travel credentials |
   | **Shared Credential Store** | ✗ Disabled | Credentials isolated per business unit |
   | **Unified Session Management** | ✗ Disabled | Sessions not shareable across business units |

3. Click **Save**

### 6.2 Role-Based Access Control (RBAC)

#### Core Business Unit RBAC

1. Navigate to **Roles** (Core context)
2. Create application-specific roles (optional, for future use):

   | Role | Permissions |
   |------|-------------|
   | **Core_Customer** | View own profile, manage credentials, revoke sessions |
   | **Core_Support** | View customer profiles (read-only), manage lockouts, view audit logs |
   | **Core_Admin** | Full access to Core applications, users, policies, audit |

3. Assign roles to Core administrators

#### Travel Business Unit RBAC

Repeat for Travel with Travel-specific roles:
- **Travel_Customer**
- **Travel_Support**
- **Travel_Admin**

**Important:** Ensure Travel roles do NOT grant access to Core resources, and Core roles do NOT grant access to Travel resources.

### 6.3 Rate Limiting & Account Lockout (Phase 2A)

For **each business unit**, configure security policies:

1. Navigate to **Settings** → **Security** → **Brute Force Protection**
2. Configure rate limiting:

   | Setting | Value | Notes |
   |---------|-------|-------|
   | **Max Failed Attempts** | 5 | Per 15-minute window |
   | **Lockout Duration** | 30 minutes | Automatic unlock after 30 min |
   | **Exponential Backoff** | Enabled | 1s → 2s → 4s → 8s → 16s delays |
   | **IP-Based Rate Limit** | 5 attempts/15min | Per IP address |
   | **Email-Based Rate Limit** | 5 attempts/15min | Per email address |

3. Click **Save**

### 6.4 Audit Logging Configuration (Phase 2A)

1. Navigate to **Audit Logs** → **Settings**
2. Configure immutable logging:

   | Setting | Value |
   |---------|-------|
   | **Enable Audit Logging** | ✓ |
   | **Log All Authentication Events** | ✓ (login_initiated, login_success, login_failure, lockout_triggered, etc.) |
   | **Cryptographic Signing** | ✓ (HMAC-SHA256) |
   | **Retention Period** | 90+ days (compliance requirement) |
   | **Archive Destination** | DynamoDB / S3 (immutable storage) |
   | **Real-Time Alerts** | ✓ (on suspicious events) |

3. Click **Save**

---

## Step 7: Configure Biometric / FIDO2 Authentication (Phase 2)

### 7.1 Enable FIDO2 / WebAuthn (Core Business Unit)

1. Log in as **core-admin@company.com** (Core context)
2. Navigate to **Authentication Methods** → **FIDO2**
3. Click **Enable FIDO2**
4. Configure FIDO2 settings:

   | Setting | Value | Purpose |
   |---------|-------|---------|
   | **Attestation Conveyance** | Direct | Platform verification required |
   | **User Verification** | Required | Biometric confirmation mandatory |
   | **Resident Key** | Preferred | Device-resident keys (secure enclave/StrongBox) |
   | **Timeout** | 60 seconds | User has 60s to complete biometric |
   | **RP ID** | `[core-org-id].asgardeo.io` | Relying Party identifier |
   | **RP Name** | Core FIDO2 Platform | User-friendly name |
   | **Credential Counter** | Enforced | Detects cloning attacks |

5. Click **Enable**

### 7.2 Configure WebAuthn Libraries (Core)

1. Navigate to **Integrations** → **WebAuthn**
2. Select library for integration:

   | Library | Status | Notes |
   |---------|--------|-------|
   | **react-native-passkey** | Recommended | Mobile app integration |
   | **Asgardeo JavaScript SDK** | Supported | Web app integration |

3. Configure library parameters:
   ```json
   {
     "rpId": "[core-org-id].asgardeo.io",
     "rpName": "Core FIDO2 Platform",
     "origin": "https://[core-org-id].asgardeo.io",
     "attestationConveyancePreference": "direct",
     "userVerificationRequirement": "required",
     "timeout": 60000
   }
   ```

4. Click **Save**

### 7.3 Enable FIDO2 for Travel Business Unit

Repeat identical configuration for Travel:
1. Enable FIDO2 with same attestation/verification settings
2. Configure with **Travel** RP ID: `[travel-org-id].asgardeo.io`
3. Select same libraries for consistency

---

## Step 8: Session Management Configuration

### 8.1 Configure Session Duration (Phase 2+)

#### Core Business Unit Session Policy

1. Log in as **core-admin@company.com** (Core context)
2. Navigate to **Settings** → **Session Management**
3. Configure session parameters:

   | Parameter | Value | Notes |
   |-----------|-------|-------|
   | **Session Duration (Default)** | 15 days | Balances UX and security |
   | **Session Duration (Maximum)** | 90 days | Absolute cap (non-negotiable) |
   | **Configurable via Environment** | ✓ | BFF sets `SESSION_DURATION_DAYS` |
   | **Cookie Attributes** | HttpOnly, Secure, SameSite=Strict | Security hardening |
   | **Sliding Window Renewal** | Enabled | Session extends on activity |
   | **Absolute Maximum** | 90 days | Hard cap enforced regardless of activity |

4. Click **Save**

#### Travel Business Unit Session Policy

Repeat for Travel with identical settings (same 15–90 day window, same cookie attributes).

### 8.2 Configure Device Fingerprinting (Phase 2A)

1. Navigate to **Settings** → **Device Management**
2. Enable device fingerprinting:

   | Setting | Value |
   |---------|-------|
   | **Device Fingerprinting** | ✓ Enabled |
   | **Fingerprint Algorithm** | SHA256(OS + Model + AppVersion + DeviceID + CertificateHash) |
   | **Session Binding** | Required (sessions locked to device) |
   | **Mismatch Handling** | Trigger MFA re-authentication |
   | **Binding Lifetime** | 90 days (same as session max) |

3. Click **Save**

---

## Step 9: Environment Variable Configuration

### 9.1 BFF Configuration Values per Business Unit

Create environment configuration files for Backend-for-Frontend:

#### .env.core (Core Business Unit BFF)

```bash
# Asgardeo Configuration
ASGARDEO_CLIENT_ID=core_web_app_1_client_id
ASGARDEO_CLIENT_SECRET=core_web_app_1_client_secret
ASGARDEO_ISSUER=https://[core-org-id].asgardeo.io
ASGARDEO_REDIRECT_URI=http://localhost:3000/auth/callback

# Session Configuration
SESSION_DURATION_DAYS=15
SESSION_MAX_DAYS=90
SESSION_SECRET=[cryptographically-generated-32-byte-key]

# Business Unit Context
BUSINESS_UNIT=core
ENVIRONMENT=production

# Security
LOG_LEVEL=info
ENABLE_AUDIT_LOGGING=true
CERTIFICATE_PIN_ENABLED=true
RATE_LIMITING_ENABLED=true
DEVICE_FINGERPRINTING_ENABLED=true
```

#### .env.travel (Travel Business Unit BFF)

```bash
# Asgardeo Configuration
ASGARDEO_CLIENT_ID=travel_web_app_1_client_id
ASGARDEO_CLIENT_SECRET=travel_web_app_1_client_secret
ASGARDEO_ISSUER=https://[travel-org-id].asgardeo.io
ASGARDEO_REDIRECT_URI=http://localhost:3000/auth/callback

# Session Configuration
SESSION_DURATION_DAYS=15
SESSION_MAX_DAYS=90
SESSION_SECRET=[cryptographically-generated-32-byte-key]

# Business Unit Context
BUSINESS_UNIT=travel
ENVIRONMENT=production

# Security
LOG_LEVEL=info
ENABLE_AUDIT_LOGGING=true
CERTIFICATE_PIN_ENABLED=true
RATE_LIMITING_ENABLED=true
DEVICE_FINGERPRINTING_ENABLED=true
```

### 9.2 Secrets Management

**Important:** Store all secrets in a secure secrets management system (AWS Secrets Manager, HashiCorp Vault, Azure Key Vault):

```
Secrets to Protect:
├── ASGARDEO_CLIENT_SECRET (Core)
├── ASGARDEO_CLIENT_SECRET (Travel)
├── SESSION_SECRET (Core)
├── SESSION_SECRET (Travel)
├── JWT_SIGNING_KEY (for DPoP signatures)
├── HMAC_AUDIT_LOG_KEY (for immutable logging)
└── CERTIFICATE_PINNING_KEYS (public key hashes)
```

---

## Step 10: Testing & Validation

### 10.1 Verify Tenant Isolation

**Test:** Core admin should NOT access Travel resources

```bash
# Test 1: Core Admin Access
Login as: core-admin@company.com
Expected Visibility:
  ✓ Core Business Unit
  ✓ Core Web App 1 + 2
  ✓ Core Mobile App 1 + 2
  ✓ Core user list
  ✓ Core audit logs
  ✗ Travel Business Unit (should NOT appear)
  ✗ Travel applications (should NOT appear)
  ✗ Travel users (should NOT appear)

# Test 2: Travel Admin Access
Login as: travel-admin@company.com
Expected Visibility:
  ✗ Core Business Unit (should NOT appear)
  ✗ Core applications (should NOT appear)
  ✓ Travel Business Unit
  ✓ Travel Web App 1 + 2
  ✓ Travel Mobile App 1 + 2
  ✓ Travel user list
  ✓ Travel audit logs
```

### 10.2 Verify Authentication Pattern (Phase 1)

**Test:** Email + Password authentication via BFF

```bash
# Step 1: Initiate PKCE flow
POST /auth/initiate
Body: { "email": "test-user@example.com" }
Expected Response: { "success": true, "challenge": "...", "timeout": 60000 }

# Step 2: Submit password
POST /auth/submit
Body: { "email": "test-user@example.com", "password": "password123" }
Expected Response: { "success": true, "sub": "user-id", "email": "...", "sessionDuration": 1296000000 }
Response Headers: Set-Cookie: connect.sid=...; HttpOnly; Secure; SameSite=Strict; Max-Age=1296000000

# Step 3: Verify session
GET /auth/session
Cookie: connect.sid=[from previous response]
Expected Response: { "sessionId": "...", "user": {...}, "expiresAt": "..." }
```

### 10.3 Verify FIDO2 Enrollment (Phase 2)

**Test:** Biometric credential enrollment (Core Business Unit)

```bash
# Step 1: Get attestation challenge
POST /auth/fido2/register/challenge
Body: { "email": "test-user@example.com" }
Expected Response: { "success": true, "challenge": "...", "attestation": "direct", "rp": {...}, "user": {...} }

# Step 2: Submit biometric attestation
POST /auth/fido2/register/complete
Body: { "email": "test-user@example.com", "attestationResponse": {...} }
Expected Response: { "success": true, "credentialId": "...", "message": "Credential enrolled successfully" }

# Step 3: List enrolled credentials
GET /auth/fido2/credentials
Cookie: connect.sid=[from previous session]
Expected Response: { "success": true, "credentials": [{...}, {...}] }
```

### 10.4 Verify Rate Limiting (Phase 2A)

**Test:** Brute-force attack prevention

```bash
# Test: 6 consecutive failed login attempts
Loop 6 times:
  POST /auth/submit
  Body: { "email": "test-user@example.com", "password": "wrongpassword" }

Expected Response (after 5 attempts):
  HTTP 429 Too Many Requests
  Response: { "error": "Account locked", "retryAfter": 1800 }
  Headers: Retry-After: 1800

Expected Response (attempt 6):
  HTTP 429 Too Many Requests (still locked for 30 minutes)
```

### 10.5 Verify Audit Logging (Phase 2A)

**Test:** Immutable audit trail creation

```bash
# Query audit logs (Core Business Unit)
GET /audit/login-history
Cookie: connect.sid=[authenticated session]

Expected Response:
{
  "events": [
    {
      "timestamp": "2026-05-20T14:22:00Z",
      "eventType": "login_success",
      "userId": "sha256-hash-of-email",
      "ipAddress": "192.168.1.1",
      "deviceFingerprint": "sha256-device-hash",
      "statusCode": 200,
      "signature": "hmac-sha256-of-log-entry"
    }
  ]
}

# Verify: Signature = HMAC-SHA256(log_entry, server_key)
# Tampering test: Modify timestamp → signature should be invalid
```

---

## Step 11: Monitoring & Maintenance

### 11.1 Real-Time Monitoring Dashboard

Configure monitoring for both business units:

| Metric | Target | Alert Threshold |
|--------|--------|-----------------|
| **Authentication Success Rate** | > 98% | < 95% |
| **Average Auth Latency (Phase 1)** | < 3 seconds | > 5 seconds |
| **Biometric Success Rate (Phase 2)** | > 95% | < 90% |
| **Rate Limit Hit Rate** | < 5% (legitimate traffic) | > 10% |
| **Failed Login Attempts (per hour)** | < 100 | > 500 (potential attack) |
| **Audit Log Completeness** | 100% | < 99.9% |
| **Session Revocation Latency** | < 10 seconds | > 30 seconds |

### 11.2 Regular Audit Reviews

**Monthly Review (Core + Travel separately):**
1. Review audit logs for anomalies
2. Audit administrator access (who accessed what resources)
3. Verify zero cross-business-unit access attempts
4. Review failed authentication patterns
5. Validate rate limiting effectiveness

### 11.3 Certificate & Key Rotation

**Quarterly Rotation Schedule:**
- JWT signing keys (OIDC tokens)
- HMAC audit log keys
- Certificate pinning public keys
- Session secrets

**Rotation Process:**
1. Generate new key
2. Deploy new key with old key in "fallback" mode
3. Verify new key acceptance for 48 hours
4. Deactivate old key (no new operations)
5. Keep old key archived for 90 days for verification

---

## Step 12: Troubleshooting Common Issues

### Issue 1: "Cross-Unit Access Detected"

**Symptom:** Core admin accidentally sees Travel application

**Root Cause:** Tenant isolation policy not enforced

**Resolution:**
1. Verify "Cross-Organization Data Sharing" is **disabled** in Security Policies
2. Check user role assignments (should be business-unit-scoped)
3. Clear browser cache and re-login
4. Contact Asgardeo support if issue persists

### Issue 2: "Authentication Failed - Invalid Organization"

**Symptom:** Users see "Invalid organization" error during login

**Root Cause:** BFF is using wrong ASGARDEO_ISSUER URL for business unit

**Resolution:**
1. Verify ASGARDEO_ISSUER matches business unit:
   - Core: `https://[core-org-id].asgardeo.io`
   - Travel: `https://[travel-org-id].asgardeo.io`
2. Verify Client ID/Secret belongs to same business unit as ISSUER
3. Restart BFF service
4. Clear session cookies and retry

### Issue 3: "Rate Limiting Blocks Legitimate Users"

**Symptom:** Legitimate user locked out after failed password attempts

**Root Cause:** User exceeded rate limit threshold

**Resolution:**
1. Verify 30-minute lockout has elapsed
2. User can request early unlock via recovery email
3. If false positives exceed 2%, adjust rate limit threshold:
   - Increase from 5 attempts to 7 attempts per 15 minutes
   - Document adjustment and monitor for attack resurgence

### Issue 4: "Device Fingerprint Mismatch on Device Update"

**Symptom:** User's fingerprint changes after iOS/Android update; session revoked and MFA required

**Root Cause:** Device OS version changed (part of fingerprint hash); ~2% expected false positive rate

**Resolution:**
1. User completes MFA step-up authentication
2. Device re-enrolls with new fingerprint
3. Session restored
4. (Future) Implement sliding fingerprint validation to reduce disruption

---

## Security Checklist

Before go-live, verify all security controls:

- [ ] Tenant isolation enabled and tested (Core ↔ Travel access blocked)
- [ ] RBAC configured per business unit (no cross-unit roles)
- [ ] Rate limiting configured (5 attempts/15 min per IP + email)
- [ ] Account lockout enabled (30-minute auto-unlock)
- [ ] Audit logging enabled (immutable, HMAC-SHA256 signed)
- [ ] Certificate pinning configured (mobile apps)
- [ ] PKCE enforced (S256 code challenge method)
- [ ] HttpOnly + Secure + SameSite=Strict cookies configured
- [ ] Session duration set (15-day default, 90-day maximum, configurable)
- [ ] Secrets stored securely (AWS Secrets Manager / Vault, not in code)
- [ ] TLS 1.3 enforced on all endpoints
- [ ] FIDO2/WebAuthn enabled per business unit (Phase 2+)
- [ ] Anomaly detection configured (Phase 2B+)
- [ ] DPoP token binding ready for Phase 2B deployment

---

## Appendix A: Quick Reference — Organization IDs

Document and maintain for reference:

```
┌─────────────────────────────────────────────────────────────┐
│                 ORGANIZATION ID REFERENCE                   │
├──────────────────────────┬──────────────────────────────────┤
│ PARENT_ORG_ID            │ [INSERT VALUE]                   │
│ PARENT_ORG_NAME          │ FIDO2 Authentication Platform    │
│ PARENT_OIDC_ISSUER       │ https://[parent].asgardeo.io     │
├──────────────────────────┼──────────────────────────────────┤
│ CORE_ORG_ID              │ [INSERT VALUE]                   │
│ CORE_ADMIN_EMAIL         │ core-admin@company.com           │
│ CORE_OIDC_ISSUER         │ https://[core].asgardeo.io       │
│                          │                                  │
│ CORE_WEB_APP_1_CLIENT_ID │ [INSERT VALUE]                   │
│ CORE_WEB_APP_2_CLIENT_ID │ [INSERT VALUE]                   │
│ CORE_MOBILE_APP_1_ID     │ [INSERT VALUE]                   │
│ CORE_MOBILE_APP_2_ID     │ [INSERT VALUE]                   │
├──────────────────────────┼──────────────────────────────────┤
│ TRAVEL_ORG_ID            │ [INSERT VALUE]                   │
│ TRAVEL_ADMIN_EMAIL       │ travel-admin@company.com         │
│ TRAVEL_OIDC_ISSUER       │ https://[travel].asgardeo.io     │
│                          │                                  │
│ TRAVEL_WEB_APP_1_ID      │ [INSERT VALUE]                   │
│ TRAVEL_WEB_APP_2_ID      │ [INSERT VALUE]                   │
│ TRAVEL_MOBILE_APP_1_ID   │ [INSERT VALUE]                   │
│ TRAVEL_MOBILE_APP_2_ID   │ [INSERT VALUE]                   │
└──────────────────────────┴──────────────────────────────────┘
```

---

## Appendix B: BFF Configuration Template

Reference implementation for Backend-for-Frontend:

```typescript
// bff/config/asgardeo.ts
export const asgardeoConfig = {
  core: {
    clientId: process.env.CORE_ASGARDEO_CLIENT_ID,
    clientSecret: process.env.CORE_ASGARDEO_CLIENT_SECRET,
    issuer: process.env.CORE_ASGARDEO_ISSUER || 'https://[core-id].asgardeo.io',
    redirectUri: process.env.CORE_REDIRECT_URI || 'http://localhost:3000/auth/callback',
    scope: ['openid', 'profile', 'email', 'offline_access'],
    pkce: {
      enabled: true,
      method: 'S256' // SHA-256 code challenge
    }
  },
  travel: {
    clientId: process.env.TRAVEL_ASGARDEO_CLIENT_ID,
    clientSecret: process.env.TRAVEL_ASGARDEO_CLIENT_SECRET,
    issuer: process.env.TRAVEL_ASGARDEO_ISSUER || 'https://[travel-id].asgardeo.io',
    redirectUri: process.env.TRAVEL_REDIRECT_URI || 'http://localhost:3001/auth/callback',
    scope: ['openid', 'profile', 'email', 'offline_access'],
    pkce: {
      enabled: true,
      method: 'S256'
    }
  }
};

// Session configuration (common pattern, configurable duration)
export const sessionConfig = {
  duration: {
    default: parseInt(process.env.SESSION_DURATION_DAYS || '15'),
    maximum: 90, // absolute cap
  },
  cookie: {
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
    maxAge: (days: number) => days * 24 * 60 * 60 * 1000
  }
};
```

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Configuration Ready for Implementation  
**Next Review:** After Phase 1 go-live (2026-05-15)
