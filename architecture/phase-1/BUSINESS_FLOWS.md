# Phase 1: Business Flows
## Email + Password Authentication User Journeys

---

## Flow 1: Initial App Launch & Session Restoration

### Happy Path: User Has Active Session

```
User                          Mobile App                        BFF                           Asgardeo
  │                               │                               │                               │
  │ Opens app                      │                               │                               │
  ├──────────────────────────────>│                               │                               │
  │                          [Splash Screen]                       │                               │
  │                          (animated 1.5s)                       │                               │
  │                               │                               │                               │
  │                          [In parallel: restore session]        │                               │
  │                               ├──────── GET /auth/session ────>│                               │
  │                               │                          [Check req.session.user exists]     │
  │                               │<──── 200 { user, crmId } ─────┤                               │
  │                               │                               │                               │
  │                          [Session valid]                       │                               │
  │                          [Transition: authenticated]           │                               │
  │                               │                               │                               │
  │                          [Navigate to Home]                    │                               │
  │<──────────────────────────────┤                               │                               │
  │                          [Display dashboard]                   │                               │
  │                          (user email, crmId)                   │                               │
  │                               │                               │                               │
  ✓ Session Restored
```

### Exception: Session Expired

```
User                          Mobile App                        BFF
  │                               │                               │
  │ Opens app (after session      │                               │
  │ expired/cookies cleared)      │                               │
  ├──────────────────────────────>│                               │
  │                          [Splash Screen]                       │
  │                               ├──────── GET /auth/session ────>│
  │                               │                          [No req.session.user]
  │                               │<──── 401 SESSION_EXPIRED ──────┤
  │                               │                               │
  │                          [Session invalid]                     │
  │                          [Transition: unauthenticated]         │
  │                               │                               │
  │                          [Navigate to Login]                   │
  │<──────────────────────────────┤                               │
  │                          [Display login form]                  │
  │                               │                               │
  ✓ User Prompted to Re-authenticate
```

---

## Flow 2: Email-Password Authentication (Two-Step)

### Happy Path: Email Validation → Password Submission → Session Established

```
User                          Mobile App                        BFF                           Asgardeo
  │                               │                               │                               │
  │ Enters email                  │                               │                               │
  ├──────────── user@exam.com ───>│                               │                               │
  │                          [Validate email format]              │                               │
  │                               │                               │                               │
  │ Taps "Continue"              │                               │                               │
  ├──────────────────────────────>│                               │                               │
  │                          [State: authenticating]              │                               │
  │                               ├──── POST /auth/initiate ─────>│                               │
  │                               │          { email }            │                               │
  │                               │                          [Generate PKCE verifier+challenge]
  │                               │                          [Call Asgardeo authorize]         >│
  │                               │                               ├──── POST /authorize ───────>│
  │                               │                               │        (response_mode=direct)│
  │                               │                          <──────────── { flowId } ─────────┤
  │                               │                          [Store in session.authFlow]        │
  │                               │                          [Persist session]                 │
  │                               │<──── 200 { flowId, auths } ────┤                               │
  │                               │                               │                               │
  │                          [State: password]                     │                               │
  │                          [Display password step]              │                               │
  │                          "Email verified: user@exam.com"      │                               │
  │<──────────────────────────────┤                               │                               │
  │                               │                               │                               │
  │ Enters password               │                               │                               │
  ├──────────────────────────────>│                               │                               │
  │                          [Validate length >= 8 chars]         │                               │
  │                               │                               │                               │
  │ Taps "Sign In"               │                               │                               │
  ├──────────────────────────────>│                               │                               │
  │                          [State: authenticating]              │                               │
  │                               ├─ POST /auth/submit ──────────>│                               │
  │                               │      { email, password }      │                               │
  │                               │                          [Validate session.authFlow]        │
  │                               │                          [Validate email match]             │
  │                               │                          [Call Asgardeo authn]            >│
  │                               │                               ├──── POST /authn ──────────>│
  │                               │                               │  { flowId, creds }         │
  │                               │                          <──────── { flowStatus:OK, code }┤
  │                               │                          [Call openid-client token exchange]
  │                               │                          [Verify JWT signature vs JWKS]     │
  │                               │                          [Extract claims]                   │
  │                               │                          [Store user + tokens in session]   │
  │                               │                          [Delete authFlow]                  │
  │                               │                          [Set secure cookies]               │
  │                               │<──── 200 { user } ─────────────┤                               │
  │                               │  (+ Set-Cookie: connect.sid)   │                               │
  │                               │  (+ Set-Cookie: id_token)      │                               │
  │                               │                               │                               │
  │                          [State: complete]                     │                               │
  │                          [Dispatch LOGIN_SUCCESS]             │                               │
  │                          [Navigate to Home]                    │                               │
  │<──────────────────────────────┤                               │                               │
  │                          [Display home dashboard]             │                               │
  │                               │                               │                               │
  ✓ Authentication Complete, Session Established
```

### Exception: Invalid Email Format

```
User                          Mobile App
  │                               │
  │ Enters "invalidemail"        │
  ├──────────────────────────────>│
  │                          [Validate email format]
  │                          [Format invalid]
  │                               │
  │<──────────────────────────────┤
  │          Error: "Please enter a valid email address."
  │                               │
  │ Corrects to "user@exam.com"  │
  ├──────────────────────────────>│
  │                          [Validation passes]
  │                          [Error clears]
  │                               │
  ✓ User Can Proceed
```

### Exception: Invalid Credentials

```
User                          Mobile App                        BFF                           Asgardeo
  │                               │                               │                               │
  │                          [On password step]                    │                               │
  │ Enters incorrect password    │                               │                               │
  ├──────────────────────────────>│                               │                               │
  │ Taps "Sign In"               │                               │                               │
  │                               ├─ POST /auth/submit ──────────>│                               │
  │                               │      { email, password }      │                               │
  │                               │                          [Call Asgardeo authn]            >│
  │                               │                               ├──── POST /authn ──────────>│
  │                               │                          <────── flowStatus: INCOMPLETE ──┤
  │                               │                          [Treat as INVALID_CREDENTIALS]    │
  │                               │<──── 401 INVALID_CREDENTIALS ──┤                               │
  │                               │                               │                               │
  │<──────────────────────────────┤                               │                               │
  │          Error: "Invalid email or password. Please try again."
  │                               │                               │                               │
  │                          [State: password (remain on screen)]  │                               │
  │                          [Password field cleared]              │                               │
  │                          [Retry button enabled]                │                               │
  │                               │                               │                               │
  ✓ User Can Retry or Navigate Back to Email
```

### Exception: Network Timeout During Email Validation

```
User                          Mobile App                        BFF
  │                               │                               │
  │ Enters email                  │                               │
  ├──────────────────────────────>│                               │
  │ Taps "Continue"              │                               │
  │                               ├── POST /auth/initiate ───────>│
  │                               │     [Network timeout]         │
  │                               │<─ [No response, timeout]       │
  │                               │                               │
  │                          [State: email (return to step)]       │
  │<──────────────────────────────┤                               │
  │          Error: "Could not reach the server. Check your connection."
  │                               │                               │
  │ User has option to:           │                               │
  │  - Retry                      │                               │
  │  - Check connection           │                               │
  │  - Clear app cache            │                               │
  │                               │                               │
  ✓ Graceful Failure, User Informed
```

---

## Flow 3: Session Maintenance & Activity

### App Returns to Foreground (Session Still Valid)

```
User                          Mobile App                        AuthContext
  │                               │                               │
  │ App in background for        │                               │
  │ 5 minutes (session valid)     │                               │
  │                               │                               │
  │ User brings app to foreground │                               │
  │                               ├──────┬─ [Foreground Event] ────┤
  │                               │      │                         │
  │                               │      ├─ [Check status === authenticated]
  │                               │      │                         │
  │                               │      ├─ [Call GET /auth/session]
  │                               │      │  (not shown for brevity)│
  │                               │      │                         │
  │                               │      ├─ [Session valid (200)] │
  │                               │      │                         │
  │                               │      └─ [No state change] ─────┤
  │                               │                                 │
  │<──────────────────────────────┤                               │
  │                          [Same view displayed]                │
  │                          (Home screen, no interruption)        │
  │                               │                               │
  ✓ Seamless Background/Foreground Transition
```

### App Returns to Foreground (Session Expired)

```
User                          Mobile App                        AuthContext      BFF
  │                               │                               │                │
  │ App in background overnight  │                               │                │
  │ (session expired/cookie aged) │                               │                │
  │                               │                               │                │
  │ User brings app to foreground │                               │                │
  │                               ├──────┬─ [Foreground Event] ────┤                │
  │                               │      │                         │                │
  │                               │      ├─ [Call GET /auth/session]              │
  │                               │      ├───────────────────────────────────────>│
  │                               │      │                         │          [Session missing]
  │                               │      │<───── 401 SESSION_EXPIRED ──────────────┤
  │                               │      │                         │                │
  │                               │      ├─ [Dispatch LOGOUT_SUCCESS] ────────────┤
  │                               │      │                         │                │
  │                               │      └─ [Clear user state] ────┤                │
  │                               │                                 │                │
  │                          [Navigate to Login]                    │                │
  │<──────────────────────────────┤                               │                │
  │                          [Display login form]                  │                │
  │                               │                               │                │
  ✓ Session Timeout Detected, User Re-authenticated
```

---

## Flow 4: Session Logout

### User-Initiated Logout (Home Screen → Login)

```
User                          Mobile App                        BFF                        Asgardeo
  │                               │                               │                          │
  │ On Home screen                │                               │                          │
  │ (authenticated)               │                               │                          │
  │                               │                               │                          │
  │ Taps "Logout" button          │                               │                          │
  ├──────────────────────────────>│                               │                          │
  │                               ├──────── POST /auth/logout ───>│                          │
  │                               │                          [Check req.session.user exists] │
  │                               │                          [Call Asgardeo /oauth2/revoke] │
  │                               │                               ├── POST /revoke ────────>│
  │                               │                          [Best-effort: may fail]       │
  │                               │                          [Destroy session]             │
  │                               │                          [Clear connect.sid cookie]    │
  │                               │                          [Clear id_token cookie]       │
  │                               │<──────────── 204 No Content ──┤                          │
  │                               │                               │                          │
  │                          [Dispatch LOGOUT_SUCCESS]            │                          │
  │                          [Clear AuthContext.user]             │                          │
  │                          [Navigate to Login]                  │                          │
  │<──────────────────────────────┤                               │                          │
  │                          [Display login form]                 │                          │
  │                               │                               │                          │
  ✓ Session Destroyed, User Logged Out
```

---

## Flow 5: Error Recovery & Back Navigation

### User on Password Step, Wants to Change Email

```
User                          Mobile App
  │                               │
  │ On password step              │
  │ (realizes entered wrong email)│
  │                               │
  │ Taps "Back to email"          │
  ├──────────────────────────────>│
  │                          [Clear authFlow from state]
  │                          [Clear password field]
  │                          [Clear errors]
  │                          [Transition: email]
  │                               │
  │<──────────────────────────────┤
  │                          [Display email step]
  │                          (input field focused, ready for entry)
  │                               │
  │ Enters correct email          │
  ├──────────────────────────────>│
  │                          [Continues as normal]
  │                               │
  ✓ User Can Correct & Retry
```

---

## Flow 6: Password Visibility Toggle (Accessibility)

```
User                          Mobile App
  │                               │
  │ On password step              │
  │ (password field filled)       │
  │                               │
  │ Taps eye icon (show/hide)     │
  ├──────────────────────────────>│
  │                          [Toggle secureTextEntry flag]
  │                               │
  │<──────────────────────────────┤
  │                          [Password now visible: "Pass123"]
  │                               │
  │ Taps eye icon again           │
  ├──────────────────────────────>│
  │                          [Toggle secureTextEntry flag]
  │                               │
  │<──────────────────────────────┤
  │                          [Password now masked: "•••••••"]
  │                               │
  ✓ Accessibility Feature Enabled
```

---

## State Machine: Mobile App Auth States

```
                              ┌─────────────────┐
                              │  initializing   │◄─────────────┐
                              └────────┬────────┘              │
                                       │                       │
                                   (startup)                   │
                                       │                       │
                                       ▼                       │
                              ┌─────────────────┐              │
                              │ unauthenticated │◄─────────────┤
                              └────────┬────────┘              │
                                       │                       │
                          (email step, no session)             │
                                       │                       │
                      ┌────────────────┴────────────────┐      │
                      │                                 │      │
                  [user enters email]          [logout/session expires]
                      │                                 │      │
                      ▼                                 │      │
                ┌──────────────┐                        │      │
                │   loading    │                        │      │
                └──────┬───────┘                        │      │
                       │                                │      │
              [POST /auth/initiate in flight]          │      │
                       │                                │      │
         ┌─────────────┴─────────────┐                 │      │
         │ (success)      (error)    │                 │      │
         ▼                           ▼                 │      │
   ┌──────────────┐           ┌──────────────┐        │      │
   │  password    │           │ unauth       │────────┘      │
   │  (auth valid)│           │ (error msg)  │               │
   └──────┬───────┘           └──────────────┘               │
          │                                                   │
    [user enters password]                                    │
          │                                                   │
          ▼                                                   │
    ┌──────────────┐                                         │
    │   loading    │                                         │
    └──────┬───────┘                                         │
           │                                                 │
 [POST /auth/submit in flight]                              │
           │                                                 │
 ┌─────────┴─────────┐                                       │
 │                   │                                       │
(success)        (error)                                     │
 │                   │                                       │
 ▼                   ▼                                       │
┌──────────────┐  ┌──────────────┐                          │
│authenticated │  │password      │──────────────────────────┘
│(home screen) │  │(error msg)   │
└──────┬───────┘  └──────────────┘
       │
  (user logs out)
       │
       └─────────────────────────────────────────────────────┘
                           (to unauthenticated)
```

---

## Key Assumptions

1. **Network Connectivity:** All flows assume reliable network connection. Timeouts are caught and displayed to user.
2. **Asgardeo Availability:** Flows assume Asgardeo is available. Service unavailability is a P1 incident.
3. **Session Storage:** Mobile relies on platform native HTTP cookie jar (OkHttp / NSURLSession) to replay session cookies automatically.
4. **PKCE Verifier Protection:** BFF never transmits PKCE verifier to client; it is strictly server-side.
5. **Email Immutability:** Once flow is initiated with email, the email cannot be changed mid-flow without full restart.

---

**Document Version:** 1.0  
**Last Updated:** 2026-04-19  
**Status:** Complete (Phase 1 delivered)
