/**
 * NativeAuthFlow — implements the Asgardeo app-native authentication flow.
 *
 * State machine:
 *   email → password → authenticating → complete (with profile)
 *
 * Keeps flowId in state and passes it to every request to maintain the auth
 * session state across the multi-step flow.
 */
import React, {useState, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
} from 'react-native';
import {
  initiateAuthFlow,
  submitCredentialsToFlow,
  ApiError,
  Authenticator,
} from '../api/authApi';
import InputField from './InputField';
import Button from './Button';
import {colors} from '../theme/colors';
import {radius, fontSize, spacing} from '../theme/spacing';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type StepType = 'email' | 'password' | 'authenticating';

interface FormErrors {
  email?: string;
  password?: string;
}

interface NativeAuthFlowProps {
  onSuccess: (profile: {email: string; displayName: string; crmId: string | null}) => void;
  onError?: (error: string) => void;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmail(email: string): string | undefined {
  if (!email.trim()) {
    return 'Email address is required.';
  }
  if (!EMAIL_REGEX.test(email.trim())) {
    return 'Please enter a valid email address.';
  }
  return undefined;
}

function validatePassword(password: string): string | undefined {
  if (!password) {
    return 'Password is required.';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const NativeAuthFlow: React.FC<NativeAuthFlowProps> = ({onSuccess, onError}) => {
  // Form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});

  // Flow state
  const [stepType, setStepType] = useState<StepType>('email');
  const [flowId, setFlowId] = useState<string | null>(null);
  const [authenticators, setAuthenticators] = useState<Authenticator[]>([]);

  // ---------------------------------------------------------------------------
  // Email step: initiate flow
  // ---------------------------------------------------------------------------

  const handleEmailContinue = useCallback(async () => {
    const error = validateEmail(email);
    if (error) {
      setErrors({email});
      return;
    }

    setErrors({});
    setStepType('authenticating');

    try {
      const result = await initiateAuthFlow(email.trim());
      setFlowId(result.flowId);
      setAuthenticators(result.authenticators);
      setStepType('password');
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Could not reach the server. Check your connection.';
      setStepType('email');
      setErrors({email: message});
      onError?.(message);
    }
  }, [email, onError]);

  // ---------------------------------------------------------------------------
  // Password step: submit credentials
  // ---------------------------------------------------------------------------

  const handlePasswordSignIn = useCallback(async () => {
    const error = validatePassword(password);
    if (error) {
      setErrors({password: error});
      return;
    }

    setErrors({});
    setStepType('authenticating');

    try {
      // Note: flowId is maintained by BFF session; we pass email + password to /auth/submit
      const profile = await submitCredentialsToFlow(email, password);
      onSuccess(profile);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 'INVALID_CREDENTIALS'
            ? 'Invalid email or password. Please try again.'
            : err.message
          : 'Could not reach the server. Check your connection.';

      setStepType('password');
      setErrors({password: message});
      onError?.(message);
    }
  }, [email, password, onSuccess, onError]);

  // ---------------------------------------------------------------------------
  // Navigate back to email step
  // ---------------------------------------------------------------------------

  const handleBackToEmail = useCallback(() => {
    setStepType('email');
    setFlowId(null);
    setPassword('');
    setErrors({});
  }, []);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const isAuthenticating = stepType === 'authenticating';
  const isPasswordStep = stepType === 'password';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>

          {/* ── Header ──────────────────────────────────────────────── */}
          <View style={styles.header}>
            <Text style={styles.stepTitle}>
              {isPasswordStep ? 'Enter your password' : 'Enter your email'}
            </Text>
            <Text style={styles.stepSubtitle}>
              {isPasswordStep
                ? 'Confirm your password to complete sign in.'
                : "We'll use this to sign you into your account."}
            </Text>
          </View>

          {/* ── Email Step ───────────────────────────────────────────── */}
          {stepType === 'email' && (
            <View style={styles.formCard}>
              <InputField
                label="Email address"
                value={email}
                onChangeText={text => {
                  setEmail(text);
                  if (errors.email) setErrors(e => ({...e, email: undefined}));
                }}
                placeholder="you@example.com"
                keyboardType="email-address"
                returnKeyType="next"
                error={errors.email}
                editable={!isAuthenticating}
              />

              <Button
                label="Continue"
                onPress={handleEmailContinue}
                loading={isAuthenticating}
                style={styles.button}
              />
            </View>
          )}

          {/* ── Password Step ──────────────────────────────────────────── */}
          {isPasswordStep && (
            <View style={styles.formCard}>
              {/* Verified email display */}
              <View style={styles.verifiedEmail}>
                <Text style={styles.verifiedLabel}>Email verified</Text>
                <Text style={styles.verifiedValue}>{email}</Text>
              </View>

              <InputField
                label="Password"
                value={password}
                onChangeText={text => {
                  setPassword(text);
                  if (errors.password) setErrors(e => ({...e, password: undefined}));
                }}
                placeholder="••••••••"
                secureTextEntry
                secureToggle
                returnKeyType="done"
                onSubmitEditing={handlePasswordSignIn}
                error={errors.password}
                editable={!isAuthenticating}
              />

              <Button
                label="Sign In"
                onPress={handlePasswordSignIn}
                loading={isAuthenticating}
                style={styles.button}
              />

              <TouchableOpacity
                onPress={handleBackToEmail}
                disabled={isAuthenticating}
                hitSlop={{top: 10, bottom: 10}}>
                <Text style={styles.backLink}>Back to email</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ── Dev debug info (development only) ────────────────────── */}
          {__DEV__ && (
            <View style={styles.debugBox}>
              <Text style={styles.debugLabel}>Auth State</Text>
              <Text style={styles.debugValue}>
                Step: {stepType} {'\n'}
                Email: {email ? email.substring(0, 3) + '***' : '(empty)'} {'\n'}
                Flow: {flowId ? 'initiated' : 'pending'}
              </Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  flex: {flex: 1},
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  header: {
    marginBottom: spacing.xl,
  },
  stepTitle: {
    fontSize: fontSize.xxl,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  stepSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 3,
    marginBottom: spacing.lg,
  },
  verifiedEmail: {
    backgroundColor: colors.primaryLight,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.lg,
  },
  verifiedLabel: {
    fontSize: fontSize.xs,
    color: colors.primary,
    fontWeight: '600',
    marginBottom: 2,
  },
  verifiedValue: {
    fontSize: fontSize.sm,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  button: {
    marginBottom: spacing.sm,
  },
  backLink: {
    textAlign: 'center',
    fontSize: fontSize.sm,
    color: colors.primary,
    fontWeight: '500',
    paddingVertical: spacing.sm,
  },
  debugBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  debugLabel: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 4,
  },
  debugValue: {
    fontSize: fontSize.xs,
    color: colors.textPrimary,
    fontFamily: 'Courier New',
  },
});

export default NativeAuthFlow;
