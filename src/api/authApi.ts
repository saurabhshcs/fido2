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
 */

const BFF_BASE_URL = __DEV__ ? 'http://10.0.2.2:3001' : 'https://YOUR_PROD_BFF_URL';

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

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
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
    throw new ApiError(
      (body as {code?: string}).code ?? 'UNKNOWN_ERROR',
      (body as {message?: string}).message ?? 'An unexpected error occurred',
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
