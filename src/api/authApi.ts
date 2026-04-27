/**
 * BFF HTTP client for authentication endpoints.
 *
 * Cookie handling in React Native:
 *   React Native's fetch is backed by the native HTTP stack (OkHttp on Android,
 *   NSURLSession on iOS). Both maintain a native cookie jar, so Set-Cookie
 *   headers with SameSite=Lax; HttpOnly are stored and replayed automatically
 *   on subsequent same-origin requests — no extra library needed for PoC.
 *
 *   If you observe that GET /auth/session always returns 401 (session not
 *   restored), install @react-native-cookies/cookies and call
 *   CookieManager.clearAll() on startup + setFromResponse() after login as
 *   a fallback for edge cases in React Native's cookie jar implementation.
 *
 * BFF URL:
 *   Android emulator   → 10.0.2.2 routes to the host machine (no adb reverse needed)
 *   Physical Android   → run `adb reverse tcp:3001 tcp:3001`, then use localhost:3001
 *   iOS Simulator      → localhost resolves to the host machine directly
 *   iOS Physical       → requires custom setup (localhost with reverseproxy or ngrok)
 */

// For physical Android device, use localhost after `adb reverse tcp:3001 tcp:3001`
// For Android emulator, both 10.0.2.2:3001 and localhost:3001 work with adb reverse
export const BFF_BASE_URL = __DEV__ ? 'http://localhost:3001' : 'https://YOUR_PROD_BFF_URL';

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BFF_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...options.headers,
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    // BFF error envelopes come in two shapes:
    //   { code, message }           — from most auth routes
    //   { error: { code, message }} — from middleware rejections (e.g. fido2Gate)
    const envelope = body as {code?: string; message?: string; error?: {code?: string; message?: string}};
    throw new ApiError(
      envelope.code ?? envelope.error?.code ?? 'UNKNOWN_ERROR',
      envelope.message ?? envelope.error?.message ?? 'An unexpected error occurred',
      response.status,
    );
  }

  return body as T;
}

// ---------------------------------------------------------------------------
// Auth API surface
// ---------------------------------------------------------------------------

export interface AuthProfile {
  email: string;
  displayName: string;
  crmId: string | null;
}

export interface Authenticator {
  authenticatorId: string;
  displayName?: string;
  requiredParams?: string[];
  idp?: string;
}

export interface InitiateFlowResponse {
  flowId: string;
  authenticators: Authenticator[];
}

interface InitiateResponse {
  success: boolean;
  data: {
    flowId: string;
    authenticators: Authenticator[];
  };
}

interface SubmitResponse {
  success: boolean;
  data: {
    sub: string;
    email: string;
    displayName: string;
    crmId: string | null;
  };
}

/**
 * Step 1 of app-native flow: POST /auth/initiate
 * Initiates the Asgardeo PKCE flow with email (login_hint).
 * Returns flowId and available authenticators for the next step.
 * PKCE verifier is stored server-side and never exposed to client.
 */
export async function initiateAuthFlow(email: string): Promise<InitiateFlowResponse> {
  const response = await request<InitiateResponse>('/auth/initiate', {
    method: 'POST',
    body: JSON.stringify({email}),
  });
  return {
    flowId: response.data.flowId,
    authenticators: response.data.authenticators,
  };
}

/**
 * Step 2 of app-native flow: POST /auth/submit
 * Submits credentials to complete the flow and obtain tokens.
 * Returns user profile on success (email, displayName, crmId).
 */
export async function submitCredentialsToFlow(
  email: string,
  password: string,
): Promise<{email: string; displayName: string; crmId: string | null}> {
  const response = await request<SubmitResponse>('/auth/submit', {
    method: 'POST',
    body: JSON.stringify({email, password}),
  });
  return {
    email: response.data.email,
    displayName: response.data.displayName,
    crmId: response.data.crmId,
  };
}

/** POST /auth/login — submits email + password, receives session cookie + profile. */
export async function loginWithEmail(
  email: string,
  password: string,
): Promise<AuthProfile> {
  return request<AuthProfile>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({email, password}),
  });
}

/**
 * GET /auth/session — checks whether a valid session cookie exists.
 * Returns the profile on success, null if not authenticated (401).
 * Used by SplashScreen to restore a session on app boot.
 */
export async function getSession(): Promise<AuthProfile | null> {
  try {
    return await request<AuthProfile>('/auth/session');
  } catch (err) {
    if (err instanceof ApiError && err.httpStatus === 401) {
      return null;
    }
    throw err;
  }
}

/** POST /auth/logout — destroys session on BFF, clears cookie. */
export async function logout(): Promise<void> {
  await request<void>('/auth/logout', {method: 'POST'});
}
