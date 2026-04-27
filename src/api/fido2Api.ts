/**
 * FIDO2 BFF client — WebAuthn registration and assertion ceremonies.
 *
 * All functions reuse the shared request<T>() helper from authApi so that
 * credentials: 'include', Content-Type, and error handling are consistent.
 *
 * Envelope: BFF wraps every response in { success: boolean; data: T }.
 * Each function unwraps and returns only `data` — callers never see the envelope.
 */
import {request} from './authApi';
import type {
  PasskeyCreateRequest,
  PasskeyCreateResult,
  PasskeyGetRequest,
  PasskeyGetResult,
} from 'react-native-passkey';

// ---------------------------------------------------------------------------
// BFF envelope
// ---------------------------------------------------------------------------

interface Fido2Envelope<T> {
  success: boolean;
  data: T;
}

// ---------------------------------------------------------------------------
// Response shapes (matching API_SPECIFICATION.md v1.1)
// ---------------------------------------------------------------------------

export interface RegistrationResult {
  credentialId: string;
  signCount: number;
}

export interface AssertionUser {
  sub: string;
  email: string;
  displayName: string;
  crmId: string | null;
  trustTier: 2;
  sessionDuration: number;
}

// ---------------------------------------------------------------------------
// Registration ceremony (enrollment)
// ---------------------------------------------------------------------------

/**
 * GET /auth/fido2/start-registration
 * Fetches a challenge from the BFF. The returned options are passed directly
 * to Passkey.create() — the shape is a superset of PasskeyCreateRequest.
 * Requires an authenticated PKCE session (session cookie sent automatically).
 */
export async function startRegistration(): Promise<PasskeyCreateRequest> {
  const res = await request<Fido2Envelope<PasskeyCreateRequest>>(
    '/auth/fido2/start-registration',
  );
  return res.data;
}

/**
 * POST /auth/fido2/finish-registration
 * Sends the attestation from Passkey.create() to the BFF for verification.
 * On success the credential is stored in Asgardeo and the session is elevated
 * to trustTier 2.
 */
export async function finishRegistration(
  attestation: PasskeyCreateResult,
): Promise<RegistrationResult> {
  const res = await request<Fido2Envelope<RegistrationResult>>(
    '/auth/fido2/finish-registration',
    {method: 'POST', body: JSON.stringify(attestation)},
  );
  return res.data;
}

// ---------------------------------------------------------------------------
// Assertion ceremony (authentication)
// ---------------------------------------------------------------------------

/**
 * GET /auth/fido2/start-assertion?email=<email>
 * Unauthenticated endpoint — looks up the user's enrolled credentials by email
 * and returns assertion options for Passkey.get().
 */
export async function startAssertion(email: string): Promise<PasskeyGetRequest> {
  const res = await request<Fido2Envelope<PasskeyGetRequest>>(
    `/auth/fido2/start-assertion?email=${encodeURIComponent(email)}`,
  );
  return res.data;
}

/**
 * POST /auth/fido2/finish-assertion
 * Sends the assertion from Passkey.get() to the BFF. On success the BFF
 * verifies the signature, validates the signCount (cloning detection), and
 * creates a new session with trustTier 2 + 90-day expiry.
 */
export async function finishAssertion(
  assertion: PasskeyGetResult,
): Promise<AssertionUser> {
  const res = await request<Fido2Envelope<AssertionUser>>(
    '/auth/fido2/finish-assertion',
    {method: 'POST', body: JSON.stringify(assertion)},
  );
  return res.data;
}
