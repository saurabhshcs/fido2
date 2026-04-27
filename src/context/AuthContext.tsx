/**
 * AuthContext — single source of truth for authentication state in the app.
 *
 * All screens read user identity from useAuth() instead of route params.
 * The navigator reads authState.status to decide which stack to render.
 *
 * Auth state machine:
 *   initializing → (session check) → unauthenticated | authenticated
 *   unauthenticated → (login) → loading → authenticated | unauthenticated
 *   unauthenticated → (loginBiometric) → loading → authenticated | unauthenticated
 *   authenticated → (enrollBiometric) → authenticated (biometricEnrolled: true)
 *   authenticated → (logout) → unauthenticated
 */
import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from 'react';
import {AppState} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Passkey} from 'react-native-passkey';
import {
  loginWithEmail,
  getSession,
  logout as bffLogout,
  AuthProfile,
  ApiError,
} from '../api/authApi';
import {
  startRegistration,
  finishRegistration,
  startAssertion,
  finishAssertion,
} from '../api/fido2Api';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AuthStatus =
  | 'initializing'    // Boot: checking existing session
  | 'loading'         // A login/logout/biometric call is in-flight
  | 'authenticated'   // Valid session — AppStack is rendered
  | 'unauthenticated'; // No session — AuthStack is rendered

export interface AuthState {
  status: AuthStatus;
  user: AuthProfile | null;
  error: string | null;
  /** True if the user has enrolled a passkey on this device (AsyncStorage flag). */
  biometricEnrolled: boolean;
}

interface AuthContextValue {
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  clearError: () => void;
  enrollBiometric: () => Promise<void>;
  loginBiometric: (email: string) => Promise<void>;
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

type AuthAction =
  | {type: 'RESTORE_START'}
  | {type: 'RESTORE_SUCCESS'; payload: AuthProfile}
  | {type: 'RESTORE_FAIL'}
  | {type: 'LOGIN_START'}
  | {type: 'LOGIN_SUCCESS'; payload: AuthProfile}
  | {type: 'LOGIN_FAIL'; payload: string}
  | {type: 'LOGOUT_SUCCESS'}
  | {type: 'CLEAR_ERROR'}
  | {type: 'SET_BIOMETRIC_ENROLLED'; enrolled: boolean}
  | {type: 'FIDO2_ENROLL_START'}
  | {type: 'FIDO2_ENROLL_SUCCESS'}
  | {type: 'FIDO2_ENROLL_FAIL'; error: string}
  | {type: 'FIDO2_ASSERT_START'}
  | {type: 'FIDO2_ASSERT_SUCCESS'; payload: AuthProfile}
  | {type: 'FIDO2_ASSERT_FAIL'; error: string};

const initialState: AuthState = {
  status: 'initializing',
  user: null,
  error: null,
  biometricEnrolled: false,
};

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'RESTORE_START':
      return {...state, status: 'initializing', error: null};
    case 'RESTORE_SUCCESS':
      return {
        ...state,
        status: 'authenticated',
        user: action.payload,
        error: null,
      };
    case 'RESTORE_FAIL':
      return {...state, status: 'unauthenticated', user: null, error: null};
    case 'LOGIN_START':
      return {...state, status: 'loading', error: null};
    case 'LOGIN_SUCCESS':
      return {status: 'authenticated', user: action.payload, biometricEnrolled: state.biometricEnrolled, error: null};
    case 'LOGIN_FAIL':
      return {...state, status: 'unauthenticated', user: null, error: action.payload};
    case 'LOGOUT_SUCCESS':
      // biometricEnrolled is a device flag — preserved across logout so the
      // biometric button reappears on the login screen after sign-out.
      return {...state, status: 'unauthenticated', user: null, error: null};
    case 'CLEAR_ERROR':
      return {...state, error: null};
    case 'SET_BIOMETRIC_ENROLLED':
      return {...state, biometricEnrolled: action.enrolled};

    // ── FIDO2 Enrolment (happens while authenticated) ──────────────────────
    // Status is intentionally NOT changed to 'loading' — the user is already
    // in the authenticated stack; the screen manages its own loading state.
    case 'FIDO2_ENROLL_START':
      return {...state, error: null};
    case 'FIDO2_ENROLL_SUCCESS':
      return {...state, biometricEnrolled: true, error: null};
    case 'FIDO2_ENROLL_FAIL':
      return {...state, error: action.error};

    // ── FIDO2 Assertion (unauthenticated → authenticated) ──────────────────
    case 'FIDO2_ASSERT_START':
      return {...state, status: 'loading', error: null};
    case 'FIDO2_ASSERT_SUCCESS':
      return {
        status: 'authenticated',
        user: action.payload,
        biometricEnrolled: true,
        error: null,
      };
    case 'FIDO2_ASSERT_FAIL':
      return {...state, status: 'unauthenticated', error: action.error};

    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({children}: {children: ReactNode}) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // Keep a ref so the AppState handler always reads the latest status
  // without needing to be re-registered on every state change.
  const statusRef = useRef(state.status);
  useEffect(() => {
    statusRef.current = state.status;
  }, [state.status]);

  // Register the foreground revalidation listener exactly once on mount.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active' && statusRef.current === 'authenticated') {
        getSession().then(user => {
          if (!user) dispatch({type: 'LOGOUT_SUCCESS'});
        });
      }
    });
    return () => subscription.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const restoreSession = useCallback(async () => {
    dispatch({type: 'RESTORE_START'});
    try {
      // Load session + enrolment flag in parallel so neither blocks the other.
      const [user, enrolledValue] = await Promise.all([
        getSession(),
        AsyncStorage.getItem('hasEnrolledBiometric'),
      ]);
      dispatch({type: 'SET_BIOMETRIC_ENROLLED', enrolled: enrolledValue === 'true'});
      if (user) {
        dispatch({type: 'RESTORE_SUCCESS', payload: user});
      } else {
        dispatch({type: 'RESTORE_FAIL'});
      }
    } catch {
      dispatch({type: 'RESTORE_FAIL'});
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    dispatch({type: 'LOGIN_START'});
    try {
      const user = await loginWithEmail(email, password);
      dispatch({type: 'LOGIN_SUCCESS', payload: user});
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 'INVALID_CREDENTIALS'
            ? 'Invalid email or password. Please try again.'
            : err.message
          : 'Could not reach the server. Check your connection.';
      dispatch({type: 'LOGIN_FAIL', payload: message});
      // Do NOT re-throw — LoginScreen shows the error via the state.error useEffect.
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await bffLogout();
    } finally {
      // Always clear local state, even if server logout fails
      dispatch({type: 'LOGOUT_SUCCESS'});
    }
  }, []);

  const clearError = useCallback(() => {
    dispatch({type: 'CLEAR_ERROR'});
  }, []);

  /**
   * Enrolment ceremony — called from BiometricEnrollmentScreen.
   * User must already have a valid PKCE session (trustTier ≥ 1).
   * Does NOT throw — stores error in state.error for the screen to display.
   */
  const enrollBiometric = useCallback(async () => {
    dispatch({type: 'FIDO2_ENROLL_START'});
    try {
      const options = await startRegistration();
      let attestation;
      try {
        attestation = await Passkey.create(options);
      } catch {
        // Map platform/user-cancellation errors to ApiError so the outer
        // catch always deals with a single error type.
        throw new ApiError(
          'PASSKEY_CANCELLED',
          'Biometric enrolment was cancelled or is not available on this device.',
          0,
        );
      }
      await finishRegistration(attestation);
      await AsyncStorage.setItem('hasEnrolledBiometric', 'true');
      dispatch({type: 'FIDO2_ENROLL_SUCCESS'});
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Biometric enrolment failed. Please try again.';
      dispatch({type: 'FIDO2_ENROLL_FAIL', error: message});
      // Do NOT re-throw — BiometricEnrollmentScreen reads state.error.
    }
  }, []);

  /**
   * Assertion ceremony — called from LoginScreen.
   * Establishes a new FIDO2 session (trustTier 2, 90-day duration).
   * Does NOT throw — stores error in state.error for the screen to display.
   *
   * Security: only credentialId (truncated) is logged; signature,
   * authenticatorData, and clientDataJSON are never logged.
   */
  const loginBiometric = useCallback(async (email: string) => {
    dispatch({type: 'FIDO2_ASSERT_START'});
    try {
      const options = await startAssertion(email);
      let assertion;
      try {
        assertion = await Passkey.get(options);
      } catch {
        throw new ApiError(
          'PASSKEY_CANCELLED',
          'Biometric verification was cancelled or is not available on this device.',
          0,
        );
      }
      if (__DEV__) {
        // Only log credentialId, never assertion crypto material.
        console.log('[FIDO2] assertion credentialId:', assertion.id?.slice(0, 8) + '…');
      }
      const result = await finishAssertion(assertion);
      dispatch({
        type: 'FIDO2_ASSERT_SUCCESS',
        payload: {
          email: result.email,
          displayName: result.displayName,
          crmId: result.crmId,
        },
      });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Biometric verification failed. Please use your password instead.';
      dispatch({type: 'FIDO2_ASSERT_FAIL', error: message});
      // Do NOT re-throw — LoginScreen reads state.error.
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{state, login, logout, restoreSession, clearError, enrollBiometric, loginBiometric}}>
      {children}
    </AuthContext.Provider>
  );
}

/** Must be called inside an <AuthProvider>. Throws if used outside. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
