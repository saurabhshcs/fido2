# Phase 1: Developer Guide

---

## Prerequisites

### Development Environment
- **Node.js:** v18+ (LTS)
- **npm:** v9+
- **Git:** v2.30+
- **Android SDK:** API level 26+ (for mobile testing)
- **Xcode:** v14+ (for iOS, if applicable)
- **WSO2 Asgardeo Account:** Tenant access with OIDC application configured

### Tools & IDE
- **IDE:** Visual Studio Code with TypeScript extension
- **Terminal:** bash, zsh, or PowerShell
- **Git Client:** Command line or GitHub Desktop
- **API Testing:** Postman or cURL

---

## Local Setup

### 1. Clone Repository

```bash
cd /path/to/workshop/app/fido-biometric
git clone <repo-url> fido2
git clone <repo-url> fido-bff
cd fido-bff
```

### 2. Install Dependencies (BFF)

```bash
# BFF
cd ../fido-bff
npm install

# Verify TypeScript installation
npx tsc --version  # Should be 5.4.5+
```

### 3. Install Dependencies (Mobile App)

```bash
# Mobile app
cd ../fido2
npm install

# Android setup (if testing on Android)
cd android
./gradlew clean
cd ..
```

### 4. Environment Configuration (BFF)

Create `.env` file in `fido-bff/`:

```bash
# Server configuration
PORT=3001
NODE_ENV=development

# Session security
SESSION_SECRET=your-secret-key-here-min-32-chars-random

# Asgardeo configuration
ASGARDEO_BASE_URL=https://api.eu.asgardeo.io/t/your-tenant-name
ASGARDEO_CLIENT_ID=your-client-id-from-asgardeo-console
ASGARDEO_CLIENT_SECRET=your-client-secret-from-asgardeo-console
ASGARDEO_REDIRECT_URI=http://localhost:3001/callback
ASGARDEO_SCOPES=openid email profile

# CORS configuration (React Native app port)
CORS_ORIGIN=http://localhost:8081

# Mock auth (for offline development, set to 'false' to use real Asgardeo)
MOCK_AUTH=false
MOCK_EMAIL=demo@example.com
MOCK_DISPLAY_NAME=Demo User
MOCK_CRM_ID=CRM-mock-001
```

### 5. Environment Configuration (Mobile App)

Edit `src/api/authApi.ts`:

```typescript
const BFF_BASE_URL = __DEV__ ? 'http://localhost:3001' : 'https://your-prod-bff-url';
```

### 6. Start the BFF

```bash
cd fido-bff
npm run dev
# Output: "BFF listening on port 3001"
```

### 7. Start the Mobile App

**Option A: Metro Bundler (for RN development)**
```bash
cd fido2
npm start
```

**Option B: Android Emulator**
```bash
cd fido2
npm run android
# Wait for emulator to boot, Metro will compile app
```

**Option C: Physical Android Device**
```bash
# Connect device via USB, enable USB debugging
adb reverse tcp:3001 tcp:3001  # (if using localhost BFF)
npm run android
```

---

## Testing the Happy Path

### Step 1: Verify BFF is Running
```bash
curl http://localhost:3001/health
# Expected: { "ok": true }
```

### Step 2: Manual Authentication Flow (cURL)

```bash
# Step 1: Initiate (get flowId)
curl -X POST http://localhost:3001/auth/initiate \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com"}' \
  -c cookies.txt

# Response should contain flowId

# Step 2: Submit (exchange for tokens)
curl -X POST http://localhost:3001/auth/submit \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"YourPassword"}' \
  -b cookies.txt \
  -c cookies.txt

# Response should contain user profile

# Step 3: Validate Session
curl -X GET http://localhost:3001/auth/session \
  -b cookies.txt

# Response should return authenticated user
```

### Step 3: Test via Mobile App UI

1. Launch app on emulator/device
2. Splash screen displays (1.5 seconds)
3. Navigate to LoginScreen
4. Enter email: `user@example.com`
5. Tap "Continue"
6. Enter password: (your Asgardeo password)
7. Tap "Sign In"
8. Verify you navigate to HomeScreen
9. Verify profile displays (email, displayName, crmId)

---

## Code Organization

### BFF Structure (`fido-bff/src/`)
```
src/
├── index.ts                 # Entry point, OIDC discovery
├── app.ts                   # Express app factory
├── config.ts                # 12-factor config loader
├── session.ts               # Session store setup
├── types.ts                 # API contract types (request/response)
├── routes/
│   └── auth.ts             # Auth endpoints (initiate, submit, session, logout)
├── services/
│   ├── asgardeo.ts         # Asgardeo API calls (PKCE flow)
│   └── pkce.ts             # PKCE verifier/challenge generation
└── middleware/
    ├── errorHandler.ts      # Central error handler
    └── requireSession.ts     # Session guard middleware
```

### Mobile App Structure (`fido2/src/`)
```
src/
├── api/
│   └── authApi.ts           # HTTP client, BFF communication
├── components/
│   ├── Button.tsx           # Reusable button
│   ├── InputField.tsx       # Reusable input field
│   └── NativeAuthFlow.tsx   # Two-step auth component (not yet wired)
├── context/
│   └── AuthContext.tsx      # State machine (useReducer)
├── navigation/
│   └── AppNavigator.tsx     # Root navigator (AuthStack, AppStack)
├── screens/
│   ├── SplashScreen.tsx     # Session restore
│   ├── LoginScreen.tsx      # Email + password form
│   └── HomeScreen.tsx       # Post-auth dashboard
└── theme/
    ├── colors.ts            # Brand palette
    └── spacing.ts           # Design tokens
```

---

## Debugging

### BFF Debugging

**Enable Debug Logging:**
```bash
DEBUG=* npm run dev
# or
DEBUG=app,routes,services npm run dev
```

**Inspect Network Requests:**
```bash
# Log all HTTP requests
npm install --save-dev morgan
# Then use: app.use(morgan('dev'))
```

**Check Session State:**
```bash
# Add console.log in routes/auth.ts
console.log('Session authFlow:', req.session.authFlow);
console.log('Session user:', req.session.user);
```

**Validate JWT Token:**
```bash
# Use jwt.io to inspect token
# Or: node -e "console.log(JSON.stringify(jwt_token)); "
```

### Mobile App Debugging

**React Native Debugger:**
```bash
npm install -g react-native-debugger
react-native-debugger
# Then: cmd-d (iOS) or cmd-m (Android) → "Debug JS Remotely"
```

**Network Inspection (Flipper):**
```bash
# Install Flipper (Facebook's mobile debugger)
# Android: automatically integrated
# View → Network tab → all BFF requests visible
```

**AuthContext State Inspection:**
```typescript
// In AuthContext.tsx, log state changes:
useEffect(() => {
  console.log('[AuthContext] State:', state);
}, [state]);
```

**Email Validation Debugging:**
```typescript
// In LoginScreen.tsx
const handleEmailChange = (text: string) => {
  console.log('[LoginScreen] Email:', text, 'Valid:', EMAIL_REGEX.test(text));
  setEmail(text);
};
```

---

## Common Issues & Solutions

### Issue: "Cannot find module 'openid-client'"
**Solution:**
```bash
cd fido-bff
npm install openid-client
npm run type-check  # Verify types resolved
```

### Issue: "CORS error" when mobile app calls BFF
**Solution:**
- Verify `CORS_ORIGIN` in `.env` matches React Native Metro port (default: `http://localhost:8081`)
- Check BFF is running: `curl http://localhost:3001/health`
- For Android emulator: ensure network routing is correct (`adb reverse tcp:3001 tcp:3001`)

### Issue: "Asgardeo authentication fails" (401 flowStatus incomplete)
**Solution:**
- Verify credentials are correct
- Check Asgardeo tenant URL in `.env`
- Verify client ID and secret are correct in Asgardeo console
- Check that Asgardeo app allows username/password authentication

### Issue: "Session cookie not sent back to BFF"
**Solution:**
- Ensure mobile app is using `credentials: 'include'` in fetch (already done in `authApi.ts`)
- Check network proxy/firewall allows cookies
- On physical device: check device clock is synchronized (cookies use timestamps)

### Issue: "Jest tests fail with 'Cannot find module' errors"
**Solution:**
```bash
npm run type-check  # Verify TypeScript compilation
npm test -- --clearCache  # Clear test cache
npm install  # Reinstall dependencies
```

---

## Running Tests

### Unit Tests
```bash
npm test -- unit/ --coverage
# Coverage report in coverage/lcov-report/index.html
```

### Integration Tests
```bash
npm test -- integration/
```

### All Tests
```bash
npm test
```

### Specific Test File
```bash
npm test -- authApi.test.ts
```

### Watch Mode (auto-rerun on changes)
```bash
npm test -- --watch
```

---

## Linting & Formatting

### Check Code Style
```bash
npm run lint
```

### Auto-Fix Linting Issues
```bash
npm run lint -- --fix
```

### Format Code (Prettier)
```bash
npx prettier --write src/
```

---

## Type Checking

### Check TypeScript Compilation
```bash
npm run type-check
```

### Build (Compile TypeScript to JavaScript)
```bash
npm run build
# Output in dist/ directory
```

---

## Deployment Checklist

**Before pushing to production:**
- [ ] `npm run type-check` passes (no TypeScript errors)
- [ ] `npm test` passes (all tests pass)
- [ ] `npm run lint` passes (no linting errors)
- [ ] `.env` has production values (not localhost URLs)
- [ ] Session cookie is configured for production: `secure: true`, `sameSite: strict`
- [ ] HSTS header is enabled
- [ ] Asgardeo DPA is signed
- [ ] Monitoring and alerting configured

---

## Performance Profiling

### BFF Profiling
```bash
node --prof fido-bff/dist/index.js
# Creates isolate-*.log file
node --prof-process isolate-*.log > profile.txt
```

### Mobile App Profiling
```bash
# In Android Studio: Profiler tab → CPU, Memory, Network
# In Xcode: Debug → View Memory Graph
```

---

## Documentation Standards

When modifying code, ensure:
1. Critical code paths have inline comments explaining **why** (not what)
2. Function signatures are TypeScript-typed
3. Error handling is explicit (no silent failures)
4. Security implications are documented
5. RFC references are included (e.g., RFC 7636 for PKCE)

---

## Useful Commands Reference

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start BFF in dev mode (with ts-node) |
| `npm run build` | Compile TypeScript to dist/ |
| `npm start` | Start BFF from compiled dist/ (production) |
| `npm test` | Run all tests |
| `npm run lint` | Check code style |
| `npm run type-check` | Verify TypeScript compilation |

---

## Support & Escalation

| Issue | Contact | SLA |
|-------|---------|-----|
| BFF not starting | Backend lead | 1 hour |
| Mobile app crashes | Mobile lead | 1 hour |
| Asgardeo integration issue | Platform engineering | 4 hours |
| Security concern | Security team | ASAP |

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Complete (Phase 1 delivered)
