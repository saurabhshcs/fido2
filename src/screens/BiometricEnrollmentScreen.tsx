/**
 * BiometricEnrollmentScreen — shown post-PKCE-login when the user has not yet
 * enrolled a passkey on this device.
 *
 * Flow:
 *   1. User logs in via PKCE (email + password) → navigator routes here.
 *   2. User taps "Set Up Biometric" → enrollBiometric() ceremony → Home.
 *   3. User taps "Skip for now" → Home (no enrolment, no flag set).
 *
 * The screen is skipped entirely on subsequent launches once the
 * 'hasEnrolledBiometric' AsyncStorage flag is 'true'.
 */
import React, {useState, useCallback, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {AppStackParamList} from '../navigation/AppNavigator';
import {useAuth} from '../context/AuthContext';
import Button from '../components/Button';
import {colors} from '../theme/colors';
import {fontSize, radius, spacing} from '../theme/spacing';

type Props = NativeStackScreenProps<AppStackParamList, 'BiometricEnrollment'>;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const BiometricEnrollmentScreen: React.FC<Props> = ({navigation}) => {
  const {state, enrollBiometric, clearError} = useAuth();
  const [isEnrolling, setIsEnrolling] = useState(false);

  // Navigate to Home automatically once enrolment succeeds.
  useEffect(() => {
    if (state.biometricEnrolled) {
      navigation.navigate('Home');
    }
  }, [state.biometricEnrolled, navigation]);

  const handleSetUp = useCallback(async () => {
    // TODO: implement this function (5–8 lines)
    // - Clear any prior error before starting a fresh attempt
    // - Set isEnrolling to true, await enrollBiometric(), set to false
    // - The useEffect above handles navigation on success
    // - state.error will be set if the ceremony failed; display it inline
    clearError();
    setIsEnrolling(true);
    await enrollBiometric();
    setIsEnrolling(false);
  }, [enrollBiometric, clearError]);

  const handleSkip = useCallback(() => {
    navigation.navigate('Home');
  }, [navigation]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />

      <View style={styles.container}>
        {/* ── Icon badge ─────────────────────────────────────── */}
        <View style={styles.iconBadge}>
          <Text style={styles.iconText}>👆</Text>
        </View>

        {/* ── Heading ────────────────────────────────────────── */}
        <Text style={styles.heading}>Set up biometric login</Text>
        <Text style={styles.body}>
          Use Face ID or fingerprint to sign in faster — no password needed.
          Your biometric data never leaves this device.
        </Text>

        {/* ── Compliance note ────────────────────────────────── */}
        <View style={styles.fidoBadge}>
          <Text style={styles.fidoBadgeText}>FIDO2.1 · Hardware-backed key</Text>
        </View>

        {/* ── Inline error ───────────────────────────────────── */}
        {state.error && !isEnrolling && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{state.error}</Text>
          </View>
        )}

        {/* ── Loading indicator ──────────────────────────────── */}
        {isEnrolling && (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Waiting for biometric confirmation…</Text>
          </View>
        )}

        {/* ── Actions ────────────────────────────────────────── */}
        <View style={styles.actions}>
          <Button
            label={state.error ? 'Try Again' : 'Set Up Biometric'}
            onPress={handleSetUp}
            loading={isEnrolling}
            style={styles.primaryBtn}
          />

          <TouchableOpacity
            onPress={handleSkip}
            disabled={isEnrolling}
            style={styles.skipBtn}
            hitSlop={{top: 10, bottom: 10}}>
            <Text style={[styles.skipText, isEnrolling && styles.skipTextDisabled]}>
              Skip for now
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── Footer note ────────────────────────────────────── */}
        <Text style={styles.footerNote}>
          You can set this up later in Passkey Management.
        </Text>
      </View>
    </SafeAreaView>
  );
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  iconBadge: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  iconText: {
    fontSize: 36,
  },
  heading: {
    fontSize: fontSize.xxl,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  body: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  fidoBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.primaryLight,
    marginBottom: spacing.xl,
  },
  fidoBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.primary,
    letterSpacing: 0.3,
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
    width: '100%',
  },
  errorText: {
    fontSize: fontSize.sm,
    color: '#DC2626',
    textAlign: 'center',
    lineHeight: 20,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  loadingText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  actions: {
    width: '100%',
    alignItems: 'center',
  },
  primaryBtn: {
    width: '100%',
    marginBottom: spacing.md,
  },
  skipBtn: {
    paddingVertical: spacing.sm,
  },
  skipText: {
    fontSize: fontSize.sm,
    color: colors.primary,
    fontWeight: '500',
  },
  skipTextDisabled: {
    color: colors.textDisabled,
  },
  footerNote: {
    position: 'absolute',
    bottom: spacing.xl,
    fontSize: fontSize.xs,
    color: colors.textDisabled,
    textAlign: 'center',
  },
});

export default BiometricEnrollmentScreen;
