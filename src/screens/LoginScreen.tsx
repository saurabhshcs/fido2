import React, {useState, useCallback, useEffect, useRef} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import Button from '../components/Button';
import InputField from '../components/InputField';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';
import {radius, fontSize, spacing} from '../theme/spacing';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface FormErrors {
  email?: string;
  password?: string;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(email: string, password: string): FormErrors {
  const errors: FormErrors = {};
  if (!email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }
  if (!password) {
    errors.password = 'Password is required.';
  } else if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const LoginScreen: React.FC = () => {
  const {state, login, loginBiometric, clearError} = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  // Inline error shown below the biometric button (not as an Alert).
  const [biometricError, setBiometricError] = useState<string | null>(null);
  // Tracks whether the last state.error came from a biometric attempt so we
  // can show it inline rather than surfacing it as an Alert.
  const biometricAttemptedRef = useRef(false);

  // Biometric login is available only when the user has previously enrolled.
  const hasBiometric = state.biometricEnrolled;

  // Show BFF/network errors from password login as an Alert.
  // Biometric errors are shown inline (handled by biometricAttemptedRef).
  useEffect(() => {
    if (!state.error) {
      setBiometricError(null);
      return;
    }
    if (biometricAttemptedRef.current) {
      setBiometricError('Biometric verification failed. Please use your password instead.');
      biometricAttemptedRef.current = false;
      clearError();
    } else {
      Alert.alert('Sign In Failed', state.error, [
        {text: 'OK', onPress: clearError},
      ]);
    }
  }, [state.error, clearError]);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  const handleEmailLogin = useCallback(async () => {
    const formErrors = validate(email, password);
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      return;
    }
    setErrors({});
    setBiometricError(null);
    // login() dispatches LOGIN_SUCCESS (→ navigator switches to AppStack)
    // or LOGIN_FAIL (→ state.error set → useEffect above shows Alert). Never throws.
    await login(email.trim(), password);
  }, [email, password, login]);

  const handleBiometricLogin = useCallback(async () => {
    setBiometricError(null);
    biometricAttemptedRef.current = true;
    // loginBiometric dispatches FIDO2_ASSERT_START → SUCCESS | FAIL.
    // Never throws — error surfaces via state.error → useEffect above.
    await loginBiometric(email.trim());
  }, [email, loginBiometric]);

  const handleForgotPassword = () => {
    Alert.alert('Reset Password', 'A reset link will be sent to your email address.');
  };

  const isLoading = state.status === 'loading';

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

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

          {/* ── Header ─────────────────────────────────────────── */}
          <View style={styles.header}>
            <View style={styles.logoBadge}>
              <Text style={styles.logoText}>F2</Text>
            </View>
            <Text style={styles.appName}>SecureConnect</Text>
            <Text style={styles.tagline}>Your identity. Your control.</Text>
          </View>

          {/* ── Card ───────────────────────────────────────────── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sign in</Text>
            <Text style={styles.cardSubtitle}>
              Use your email and password, or your registered passkey.
            </Text>

            {/* Biometric button (shown only when passkey enrolled) */}
            {hasBiometric && (
              <>
                <Button
                  label="Use Biometric"
                  onPress={handleBiometricLogin}
                  loading={isLoading}
                  style={styles.biometricBtn}
                />

                {/* Inline biometric error */}
                {biometricError && (
                  <Text style={styles.biometricError}>{biometricError}</Text>
                )}

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerLabel}>or sign in with email</Text>
                  <View style={styles.dividerLine} />
                </View>
              </>
            )}

            {/* Email field */}
            <InputField
              label="Email address"
              value={email}
              onChangeText={text => {
                setEmail(text);
                if (errors.email) setErrors(e => ({...e, email: undefined}));
                if (state.error) clearError();
              }}
              placeholder="you@example.com"
              keyboardType="email-address"
              returnKeyType="next"
              error={errors.email}
              editable={!isLoading}
            />

            {/* Password field */}
            <InputField
              label="Password"
              value={password}
              onChangeText={text => {
                setPassword(text);
                if (errors.password) setErrors(e => ({...e, password: undefined}));
                if (state.error) clearError();
              }}
              placeholder="••••••••"
              secureTextEntry
              secureToggle
              returnKeyType="done"
              onSubmitEditing={handleEmailLogin}
              error={errors.password}
              editable={!isLoading}
            />

            {/* Forgot password */}
            <TouchableOpacity
              onPress={handleForgotPassword}
              style={styles.forgotBtn}
              hitSlop={{top: 10, bottom: 10}}>
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>

            {/* Sign In */}
            <Button
              label="Sign In"
              onPress={handleEmailLogin}
              loading={isLoading}
              style={styles.signInBtn}
            />
          </View>

          {/* ── Security badge ─────────────────────────────────── */}
          <View style={styles.badgeRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>FIDO2.1</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>ISO 27001</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>GDPR</Text>
            </View>
          </View>

          <Text style={styles.footer}>
            By signing in you agree to our Terms of Service and Privacy Policy.
          </Text>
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
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  logoBadge: {
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    shadowColor: colors.primary,
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.32,
    shadowRadius: 10,
    elevation: 8,
  },
  logoText: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 1,
  },
  appName: {
    fontSize: fontSize.xl,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: 0.3,
  },
  tagline: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginTop: 4,
  },
  card: {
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
  cardTitle: {
    fontSize: fontSize.xxl,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  cardSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
    lineHeight: 20,
  },
  biometricBtn: {
    marginBottom: spacing.xs,
  },
  biometricError: {
    fontSize: fontSize.sm,
    color: '#DC2626',
    marginBottom: spacing.sm,
    lineHeight: 20,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerLabel: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    marginHorizontal: spacing.sm,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginBottom: spacing.md,
    marginTop: -spacing.sm,
  },
  forgotText: {
    fontSize: fontSize.sm,
    color: colors.primary,
    fontWeight: '500',
  },
  signInBtn: {
    marginBottom: spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.primaryLight,
  },
  badgeText: {
    fontSize: fontSize.xs,
    color: colors.primary,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  footer: {
    textAlign: 'center',
    fontSize: fontSize.xs,
    color: colors.textDisabled,
    lineHeight: 17,
    paddingHorizontal: spacing.md,
  },
});

export default LoginScreen;
