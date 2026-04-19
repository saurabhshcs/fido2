# NativeAuthFlow Component Integration Guide

## Overview

The `NativeAuthFlow` component implements the two-step Asgardeo app-native authentication flow with progressive email and password disclosure.

## Architecture

### Flow State Machine
```
email (user enters email)
  ↓ [validate & call /auth/initiate]
password (user enters password, flowId maintained in session)
  ↓ [validate & call /auth/submit with email + password]
authenticating (in-flight)
  ↓ [success callback with profile]
complete (user authenticated)
```

### Key Design Decisions

1. **FlowId Management**: The BFF maintains `flowId` in the session, so the mobile client doesn't need to pass it in every request. The session cookie automatically includes it.

2. **Email Validation**: On `/auth/submit`, the BFF validates that the submitted email matches the email from `/auth/initiate` to prevent cross-request tampering.

3. **PKCE Verifier**: Never leaves the server—the BFF generates and stores it server-side during step 1, uses it during step 2.

4. **Progressive Disclosure**: Form fields are revealed progressively (email first, then password) for better UX and mental model clarity.

## Usage Example

Replace the form fields in `LoginScreen.tsx` with the NativeAuthFlow component:

```tsx
import NativeAuthFlow from '../components/NativeAuthFlow';
import { useAuth } from '../context/AuthContext';

export const LoginScreen: React.FC = () => {
  const { login } = useAuth();

  const handleAuthSuccess = useCallback(async (profile: {
    email: string;
    displayName: string;
    crmId: string | null;
  }) => {
    // Manually update auth context with the profile
    // Or modify AuthContext to accept a profile directly
    await login(profile.email, ''); // Password already validated server-side
  }, [login]);

  return (
    <NativeAuthFlow
      onSuccess={handleAuthSuccess}
      onError={(error) => console.error('Auth failed:', error)}
    />
  );
};
```

## Alternative: Direct Integration with AuthContext

Update `AuthContext` to support the multi-step flow:

```tsx
export interface AuthContextValue {
  // ... existing methods
  initiateAuth: (email: string) => Promise<Authenticator[]>;
  submitAuth: (email: string, password: string) => Promise<void>;
}

// Then use in NativeAuthFlow:
const handleAuthSuccess = useCallback(async (profile) => {
  dispatch({type: 'LOGIN_SUCCESS', payload: profile});
}, []);
```

## API Endpoint Mapping

| Step | Method | Endpoint | Request | Response |
|------|--------|----------|---------|----------|
| 1 | POST | `/auth/initiate` | `{email}` | `{flowId, authenticators}` |
| 2 | POST | `/auth/submit` | `{email, password}` | `{sub, email, displayName, crmId}` |

Note: The `flowId` is automatically managed via the session cookie (Set-Cookie header from step 1 is automatically resent in step 2).

## Error Handling

The component automatically handles:
- Validation errors (empty/invalid email, short password)
- Network errors (connection issues, timeouts)
- Authentication errors (wrong credentials)
- Session errors (flow expired, email mismatch)

All errors are displayed via the `onError` callback and in error fields above input boxes.

## Development Features

When `__DEV__` is true:
- Debug box shows current step, email prefix, and flow initiation status
- Useful for debugging session state issues

## Security Notes

1. **Never expose PKCE verifier to client**: ✅ Handled by BFF
2. **Validate email consistency**: ✅ BFF validates email matches between steps
3. **Use secure session cookies**: ✅ HttpOnly, Secure, SameSite flags set by BFF
4. **Obfuscate PII in logs**: ✅ BFF obfuscates emails in console output

## Testing Checklist

- [ ] Email validation (empty, invalid format)
- [ ] Call to `/auth/initiate` triggers 'password' step
- [ ] Authenticators are returned (if available)
- [ ] Back button returns to email step
- [ ] Password validation (empty, <8 chars)
- [ ] Call to `/auth/submit` with correct credentials returns profile
- [ ] Invalid credentials show appropriate error
- [ ] Session cookie is maintained between steps
- [ ] Network timeout handled gracefully
- [ ] Component unmounting during in-flight request handled
