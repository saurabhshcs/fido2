/**
 * AuthContext — single source of truth for authentication state in the app.
 *
 * All screens read user identity from useAuth() instead of route params.
 * The navigator reads authState.status to decide which stack to render.
 *
 * Auth state machine:
 *   initializing → (session check) → unauthenticated | authenticated
 *   unauthenticated → (login) → loading → authenticated | unauthenticated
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
import {
  loginWithEmail,
  getSession,
  logout as bffLogout,
  AuthProfile,
  ApiError,
} from '../api/authApi';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AuthStatus =
  | 'initializing'   // Boot: checking existing session
  | 'loading'        // A login/logout call is in-flight
  | 'authenticated'  // Valid session — AppStack is rendered
  | 'unauthenticated'; // No session — AuthStack is rendered

export interface AuthState {
  status: AuthStatus;
  user: AuthProfile | null;
  error: string | null;
}

interface AuthContextValue {
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  clearError: () => void;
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
  | {type: 'CLEAR_ERROR'};

const initialState: AuthState = {
  status: 'initializing',
  user: null,
  error: null,
};

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'RESTORE_START':
      return {...state, status: 'initializing', error: null};
    case 'RESTORE_SUCCESS':
      return {status: 'authenticated', user: action.payload, error: null};
    case 'RESTORE_FAIL':
      return {status: 'unauthenticated', user: null, error: null};
    case 'LOGIN_START':
      return {...state, status: 'loading', error: null};
    case 'LOGIN_SUCCESS':
      return {status: 'authenticated', user: action.payload, error: null};
    case 'LOGIN_FAIL':
      return {status: 'unauthenticated', user: null, error: action.payload};
    case 'LOGOUT_SUCCESS':
      return {status: 'unauthenticated', user: null, error: null};
    case 'CLEAR_ERROR':
      return {...state, error: null};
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
      const user = await getSession();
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
      // Re-throwing would cause a double Alert.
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

  return (
    <AuthContext.Provider value={{state, login, logout, restoreSession, clearError}}>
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
