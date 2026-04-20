# Session A — BFF Implementation Prompt
## Phase 2 WebAuthn FIDO2: Backend-for-Frontend (Steps 1–4 + 10)

> **Paste this entire file as your first message in a new Claude Code session.**
> Working directory must be the repo root containing both `fido-bff/` and `fido2/`.

---

## Task: Implement Phase 2 WebAuthn FIDO2 — BFF Layer

### Skill to invoke first
Use the `feature-dev:feature-dev` skill to manage this task.

---

### Scope of this session

Implement the **BFF (server-side) half** of Phase 2 FIDO2.1 biometric authentication.
Mobile implementation is out of scope — handled separately in Session B after this is complete.

Deliverables:
- FIDO2 config + session type extensions
- Asgardeo FIDO2 service wrapper
- `fido2Gate` feature-flag middleware
- 4 FIDO2 route handlers (`start-registration`, `finish-registration`, `start-assertion`, `finish-assertion`)
- Jest + supertest test suite (12 test cases covering AC-001 through AC-015)
- TypeScript build passing: `npm run build` in `fido-bff/`
- Tests passing: `npm test` in `fido-bff/`

Spec: `fido2/architecture/specs/WEBAUTHN-ENROLLMENT-SPEC.md`
API contracts: `fido2/architecture/phase-2/API_SPECIFICATION.md` (v1.1)
Technical spec: `fido2/architecture/phase-2/TECHNICAL_SPECIFICATION.md`

---

### Codebase context — read these 8 files before designing anything

1. `fido-bff/src/config.ts` — env var patterns; how to add new config groups
2. `fido-bff/src/session.ts` — SessionData module augmentation; how to extend for FIDO2 fields
3. `fido-bff/src/middleware/errorHandler.ts` — AppError class; ALL errors must use this
4. `fido-bff/src/middleware/requireSession.ts` — auth guard pattern for new middleware
5. `fido-bff/src/routes/auth.ts` — route factory pattern; async try/catch error handling
6. `fido-bff/src/services/asgardeo.ts` — Asgardeo call patterns, mock mode, error handling
7. `fido-bff/src/app.ts` — router mounting order, middleware stack
8. `fido-bff/src/types.ts` — API response type conventions

---

### Implementation steps (in dependency order)

#### Step 1 — Config + Session types

**`fido-bff/src/config.ts`** — add a new `fido2` config group:
```typescript
fido2: {
  enabled: process.env.FIDO2_ENABLED === 'true',          // default false
  sessionDurationDays: Math.max(1, Math.min(              // clamp 1–90
    parseInt(process.env.SESSION_DURATION_DAYS || '15'),
    90
  )),
}
```

**`fido-bff/src/session.ts`** — extend `SessionData` with FIDO2 fields:
```typescript
trustTier?: 1 | 2;
authMethod?: 'pkce' | 'fido2';
fido2SignCount?: number;
fido2CredentialId?: string;
fido2Challenge?: string;
fido2ChallengeExpiry?: number;   // Date.now() + 300_000 (5 minutes)
```

#### Step 2 — Asgardeo FIDO2 service

**Create `fido-bff/src/services/asgardeo-fido2.ts`**

Follow identical patterns to `asgardeo.ts` (same error handling, same mock mode guard).
Use `config.asgardeo.baseUrl` — do NOT introduce `ASGARDEO_ISSUER`.

Functions:
- `startRegistration(accessToken: string)` → `POST /api/users/v2/me/webauthn/start-registration`
- `finishRegistration(body: AttestationResponse, accessToken: string)` → `POST /api/users/v2/me/webauthn/finish-registration`
- `startAssertion()` → `POST /api/users/v2/me/webauthn/start-assertion` (no auth)
- `finishAssertion(body: AssertionResponse)` → `POST /api/users/v2/me/webauthn/finish-assertion` (no auth)

All calls: `Authorization: Bearer {accessToken}` where applicable; throw `AppError` on non-2xx.

**Mock mode** (`config.mock.enabled === true`): return realistic stub responses:
```typescript
// startRegistration mock
{
  challenge: crypto.randomBytes(32).toString('base64url'),
  timeout: 60000,
  rp: { name: 'FIDO2 App', id: 'localhost' },
  user: { id: 'mock-user-id', name: 'mock@example.com', displayName: 'Mock User' },
  pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
  attestation: 'none',
}
// finishRegistration mock
{ credentialId: 'mock-credential-id', signCount: 0 }
// startAssertion mock
{ challenge: crypto.randomBytes(32).toString('base64url'), timeout: 30000, rpId: 'localhost', allowCredentials: [], userVerification: 'preferred' }
// finishAssertion mock
{ sub: 'mock-sub', email: 'mock@example.com', displayName: 'Mock User', signCount: 1 }
```

#### Step 3 — fido2Gate middleware

**Create `fido-bff/src/middleware/fido2Gate.ts`**

```typescript
import { RequestHandler } from 'express';
import { config } from '../config';

export const fido2Gate: RequestHandler = (_req, res, next) => {
  if (!config.fido2.enabled) {
    res.status(403).json({
      success: false,
      error: { code: 'FIDO2_DISABLED', message: 'FIDO2 biometric authentication is not yet available', statusCode: 403 },
    });
    return;
  }
  next();
};
```

#### Step 4 — FIDO2 routes

**Create `fido-bff/src/routes/fido2.ts`**

Use factory pattern matching `auth.ts`: `export function createFido2Router(): Router`.

Add this session-duration helper inside the file (not exported):
```typescript
function getSessionDurationMs(trustTier: 1 | 2): number {
  const days = config.fido2.sessionDurationDays; // already clamped 1–90
  return trustTier === 2
    ? Math.min(days, 90) * 86_400_000
    : days * 86_400_000;
}
```

**Endpoints (per `API_SPECIFICATION.md` v1.1):**

`GET /start-registration` — auth required (requireSession), gated (fido2Gate)
- Call `startRegistration(req.session.tokens!.accessToken)`
- Store `fido2Challenge` + `fido2ChallengeExpiry = Date.now() + 300_000` in session
- Return `PublicKeyCredentialCreationOptions`

`POST /finish-registration` — auth required (requireSession), gated (fido2Gate)
- Reject if `Date.now() > req.session.fido2ChallengeExpiry` → HTTP 400 `CHALLENGE_EXPIRED`
- Call `finishRegistration(req.body, req.session.tokens!.accessToken)`
- Store `req.session.fido2CredentialId` + `req.session.fido2SignCount = 0`
- Elevate `req.session.trustTier = 2`
- Return `{ success: true, data: { credentialId, signCount: 0 } }`

`GET /start-assertion` — no session required, gated (fido2Gate)
- Call `startAssertion()`
- Store challenge + expiry in session
- Return `PublicKeyCredentialRequestOptions`

`POST /finish-assertion` — no session required, gated (fido2Gate)
- Reject if challenge expired → HTTP 400 `CHALLENGE_EXPIRED`
- Call `finishAssertion(req.body)`
- **signCount validation** (STRICTLY greater-than):
  ```typescript
  const stored = req.session.fido2SignCount ?? 0;
  if (result.signCount <= stored) {
    req.session.destroy(() => {});
    throw new AppError('COUNTER_MISMATCH', 'Assertion rejected: credential cloning suspected', 401);
  }
  req.session.fido2SignCount = result.signCount;
  ```
- Create session: `trustTier = 2`, `authMethod = 'fido2'`, `expiresAt = Date.now() + getSessionDurationMs(2)`
- Set `asg-session` cookie: `httpOnly: true`, `secure: true`, `sameSite: 'strict'`, `maxAge: getSessionDurationMs(2)`
- Return `{ success: true, data: { sub, email, displayName, trustTier: 2, sessionDuration } }`

**Mount in `fido-bff/src/app.ts`:**
```typescript
app.use('/auth', createFido2Router()); // after existing auth router
```

**Error codes** (all via `AppError`):
| Code | HTTP |
|---|---|
| `FIDO2_DISABLED` | 403 |
| `CHALLENGE_EXPIRED` / `CHALLENGE_INVALID` | 400 |
| `ATTESTATION_FAILED` | 400 |
| `ASSERTION_FAILED` | 401 |
| `COUNTER_MISMATCH` | 401 |
| `CREDENTIAL_CONFLICT` | 409 |
| `CREDENTIAL_NOT_FOUND` | 404 |

#### Step 10 — Tests

**Install test deps (devDependencies):**
```bash
npm install -D jest @types/jest ts-jest supertest @types/supertest
```

**Create `fido-bff/jest.config.js`:**
```javascript
/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
};
```

**Add to `fido-bff/package.json` scripts:**
```json
"test": "jest"
```

**Create `fido-bff/src/routes/__tests__/fido2.test.ts`**

Mock `asgardeo-fido2` service: `jest.mock('../../services/asgardeo-fido2')`.
Set env: `process.env.FIDO2_ENABLED = 'true'` in `beforeAll`.

Test cases (tied to acceptance criteria):
1. `GET /auth/fido2/start-registration` → 200 with challenge (AC-001)
2. Challenge stored in session with 5-min expiry (AC-002)
3. `POST /auth/fido2/finish-registration` happy path → 200 + credentialId (AC-003)
4. Duplicate credential → mock returns conflict → 409 `CREDENTIAL_CONFLICT` (AC-004)
5. Invalid attestation → mock throws → 400 `ATTESTATION_FAILED` (AC-005)
6. `GET /auth/fido2/start-assertion` → 200 with allowCredentials (AC-006, AC-007)
7. `POST /auth/fido2/finish-assertion` → 200 + trustTier: 2 (AC-008, AC-010)
8. Counter mismatch (mock signCount = 0, stored = 1) → 401 `COUNTER_MISMATCH` (AC-009)
9. Session cookie `asg-session` maxAge = 90 days in ms (AC-011)
10. Expired challenge → 400 `CHALLENGE_EXPIRED` (AC-012)
11. `FIDO2_ENABLED=false` → all 4 endpoints return 403 `FIDO2_DISABLED` (AC-013)
12. Error response shape: `{ success: false, error: { code, message, statusCode } }` (AC-015)

---

### Hard constraints

1. **ALL** BFF errors use `AppError(code, message, httpStatus)` — never throw plain Error or custom class
2. Never log `accessToken`, `attestationObject`, or assertion `signature` — log only obfuscated identifiers
3. Challenge expiry: exactly `Date.now() + 300_000` ms; reject if `Date.now() > fido2ChallengeExpiry`
4. Cookie name is `asg-session` (not `connect.sid`) — verify against existing Phase 1 cookie name
5. `signCount` validation: STRICTLY `newSignCount > storedSignCount`; equal count = COUNTER_MISMATCH
6. Use `config.asgardeo.baseUrl` — do NOT add `ASGARDEO_ISSUER` environment variable
7. Feature flag = `config.fido2.enabled` (env var bool) — no external flag service
8. British English in all user-facing strings and code comments

---

### Acceptance verification (run before closing session)

```bash
# 1. TypeScript build must succeed
cd fido-bff && npm run build

# 2. All tests must pass
cd fido-bff && npm test

# 3. Feature flag off → 403
FIDO2_ENABLED=false node -e "/* quick smoke test */"

# 4. Mock mode end-to-end
MOCK_AUTH=true FIDO2_ENABLED=true npm run dev
# Then: curl http://localhost:3001/auth/fido2/start-registration -H "Cookie: asg-session=..."
# Should return challenge JSON, not 403/500
```

---

### Reference documents (do not re-read unless needed)
- `fido2/architecture/phase-2/API_SPECIFICATION.md` — endpoint contracts v1.1
- `fido2/architecture/phase-2/TECHNICAL_SPECIFICATION.md` — signCount code, session duration helper
- `fido2/architecture/phase-2/adr/ADR-005-asgardeo-fido2-direct-api.md` — Asgardeo endpoint paths
- `fido2/architecture/phase-2/adr/ADR-006-session-duration.md` — SESSION_DURATION_DAYS bounds

---

### Handoff note for Session B

When Session A is complete, the following contract is stable for mobile to consume:

| Endpoint | Method | Auth |
|---|---|---|
| `/auth/fido2/start-registration` | GET | Session cookie |
| `/auth/fido2/finish-registration` | POST | Session cookie |
| `/auth/fido2/start-assertion` | GET | None |
| `/auth/fido2/finish-assertion` | POST | None |

All responses: `{ success: true, data: {...} }` or `{ success: false, error: { code, message, statusCode } }`.
