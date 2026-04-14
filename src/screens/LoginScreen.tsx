import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';

type LoginMode = 'mfa' | 'biometric';

interface LoginScreenProps {
  onLoginWithPassword: (email: string, password: string) => Promise<void>;
  onLoginWithBiometric: () => Promise<void>;
  hasBiometricEnrolled?: boolean;
}

const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginWithPassword,
  onLoginWithBiometric,
  hasBiometricEnrolled = false,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<LoginMode>(
    hasBiometricEnrolled ? 'biometric' : 'mfa',
  );
  const [error, setError] = useState<string | null>(null);

  const handlePasswordLogin = async () => {
    if (!email.trim() || !password.trim()) {
      setError('Please enter your email and password.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onLoginWithPassword(email.trim(), password);
    } catch (e: any) {
      setError(e?.message ?? 'Sign in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await onLoginWithBiometric();
    } catch (e: any) {
      setError(e?.message ?? 'Biometric sign in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.container}>

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.logoContainer}>
              <Text style={styles.logoText}>F2</Text>
            </View>
            <Text style={styles.appName}>SecureConnect</Text>
            <Text style={styles.tagline}>Your identity. Your control.</Text>
          </View>

          {/* Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {mode === 'biometric' ? 'Welcome back' : 'Sign in'}
            </Text>

            {/* Biometric mode */}
            {mode === 'biometric' && (
              <View style={styles.biometricSection}>
                <TouchableOpacity
                  style={styles.biometricButton}
                  onPress={handleBiometricLogin}
                  disabled={loading}
                  activeOpacity={0.85}>
                  {loading ? (
                    <ActivityIndicator color={colors.white} size="small" />
                  ) : (
                    <>
                      <Text style={styles.biometricIcon}>&#x1F4F1;</Text>
                      <Text style={styles.biometricButtonText}>
                        Use Fingerprint / Face ID
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.switchModeLink}
                  onPress={() => { setMode('mfa'); setError(null); }}>
                  <Text style={styles.switchModeLinkText}>
                    Sign in with email instead
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* MFA / email+password mode */}
            {mode === 'mfa' && (
              <View style={styles.mfaSection}>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Email address</Text>
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    editable={!loading}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Password</Text>
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Enter your password"
                    placeholderTextColor={colors.placeholder}
                    secureTextEntry
                    returnKeyType="done"
                    onSubmitEditing={handlePasswordLogin}
                    editable={!loading}
                  />
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, loading && styles.buttonDisabled]}
                  onPress={handlePasswordLogin}
                  disabled={loading}
                  activeOpacity={0.85}>
                  {loading ? (
                    <ActivityIndicator color={colors.white} size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Sign In</Text>
                  )}
                </TouchableOpacity>

                {hasBiometricEnrolled && (
                  <>
                    <View style={styles.dividerRow}>
                      <View style={styles.dividerLine} />
                      <Text style={styles.dividerLabel}>or</Text>
                      <View style={styles.dividerLine} />
                    </View>

                    <TouchableOpacity
                      style={styles.outlineButton}
                      onPress={() => { setMode('biometric'); setError(null); }}
                      disabled={loading}
                      activeOpacity={0.85}>
                      <Text style={styles.outlineButtonText}>
                        &#x1F4F1;  Use Biometric Passkey
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}

            {/* Error message */}
            {error && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
          </View>

          {/* Footer */}
          <Text style={styles.footer}>
            Protected by FIDO2.1 · ISO 27001 · GDPR
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const colors = {
  background: '#F5F7FA',
  white: '#FFFFFF',
  primary: '#1A56DB',
  primaryDark: '#1342B0',
  text: '#111928',
  subtext: '#6B7280',
  placeholder: '#9CA3AF',
  border: '#E5E7EB',
  error: '#DC2626',
  errorBg: '#FEF2F2',
  logoText: '#FFFFFF',
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },

  // Header
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoContainer: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  logoText: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.logoText,
    letterSpacing: 1,
  },
  appName: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: 0.3,
  },
  tagline: {
    fontSize: 13,
    color: colors.subtext,
    marginTop: 4,
  },

  // Card
  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 24,
  },

  // Biometric
  biometricSection: {
    alignItems: 'center',
  },
  biometricButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 24,
    width: '100%',
    gap: 10,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  biometricIcon: {
    fontSize: 22,
  },
  biometricButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.white,
  },
  switchModeLink: {
    marginTop: 20,
    paddingVertical: 8,
  },
  switchModeLinkText: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '500',
  },

  // MFA
  mfaSection: {},
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 6,
  },
  input: {
    height: 48,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.white,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.white,
    letterSpacing: 0.3,
  },

  // Divider
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerLabel: {
    fontSize: 13,
    color: colors.subtext,
    marginHorizontal: 12,
  },

  // Outline button (secondary)
  outlineButton: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  outlineButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.primary,
  },

  // Error
  errorBanner: {
    backgroundColor: colors.errorBg,
    borderRadius: 8,
    padding: 12,
    marginTop: 16,
  },
  errorText: {
    fontSize: 13,
    color: colors.error,
    fontWeight: '500',
    textAlign: 'center',
  },

  // Footer
  footer: {
    textAlign: 'center',
    fontSize: 11,
    color: colors.subtext,
    marginTop: 28,
    letterSpacing: 0.3,
  },
});

export default LoginScreen;
