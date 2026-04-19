import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {AppStackParamList} from '../navigation/AppNavigator';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';
import {fontSize, radius, spacing} from '../theme/spacing';

type Props = NativeStackScreenProps<AppStackParamList, 'Home'>;

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

interface TileProps {
  icon: string;
  title: string;
  subtitle: string;
  onPress: () => void;
  accent?: string;
}

const Tile: React.FC<TileProps> = ({icon, title, subtitle, onPress, accent = colors.primary}) => (
  <TouchableOpacity style={styles.tile} onPress={onPress} activeOpacity={0.82}>
    <View style={[styles.tileIcon, {backgroundColor: accent + '1A'}]}>
      <Text style={[styles.tileIconText, {color: accent}]}>{icon}</Text>
    </View>
    <Text style={styles.tileTitle}>{title}</Text>
    <Text style={styles.tileSubtitle}>{subtitle}</Text>
  </TouchableOpacity>
);

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

const HomeScreen: React.FC<Props> = () => {
  // Auth state comes from context — no route params needed
  const {state, logout} = useAuth();

  // Guard: navigator guarantees we are only mounted when authenticated,
  // but during the logout dispatch → unmount window user can briefly be null.
  if (!state.user) return null;
  const {email, displayName, crmId} = state.user;

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Sign Out',
        style: 'destructive',
        // Logout clears context → AppNavigator switches to AuthStack automatically
        onPress: logout,
      },
    ]);
  };

  const handlePasskeySetup = () =>
    Alert.alert('Passkey Setup', 'FIDO2 passkey registration flow will launch here in Phase 2.');

  const handlePasskeyList = () =>
    Alert.alert('Registered Passkeys', 'Your enrolled passkeys will be listed here in Phase 2.');

  const handleSecurityLog = () =>
    Alert.alert('Security Log', 'Authentication events and audit log coming soon.');

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />

      {/* ── Top bar ─────────────────────────────────────────────── */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.greeting}>Welcome back,</Text>
          <Text style={styles.displayName}>{displayName}</Text>
        </View>
        <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>

        {/* ── Status card ───────────────────────────────────────── */}
        <View style={styles.statusCard}>
          <View style={styles.statusDot} />
          <View style={styles.statusTextGroup}>
            <Text style={styles.statusTitle}>Signed in securely</Text>
            <Text style={styles.statusSub}>{email}</Text>
            {crmId && <Text style={styles.statusSub}>ID: {crmId}</Text>}
          </View>
          <View style={styles.fidoBadge}>
            <Text style={styles.fidoBadgeText}>FIDO2</Text>
          </View>
        </View>

        {/* ── Section label ─────────────────────────────────────── */}
        <Text style={styles.sectionLabel}>Passkey Management</Text>

        {/* ── Tiles ─────────────────────────────────────────────── */}
        <View style={styles.tileGrid}>
          <Tile
            icon="+"
            title="Register Passkey"
            subtitle="Add biometric or security key"
            onPress={handlePasskeySetup}
            accent={colors.primary}
          />
          <Tile
            icon="K"
            title="My Passkeys"
            subtitle="View enrolled credentials"
            onPress={handlePasskeyList}
            accent={colors.success}
          />
        </View>

        <View style={styles.tileGrid}>
          <Tile
            icon="L"
            title="Security Log"
            subtitle="Authentication history"
            onPress={handleSecurityLog}
            accent={colors.warning}
          />
          <Tile
            icon="?"
            title="About FIDO2"
            subtitle="How passkeys protect you"
            onPress={() =>
              Alert.alert(
                'About FIDO2',
                'FIDO2 is an open standard for passwordless authentication using public-key cryptography.',
              )
            }
            accent={colors.textSecondary}
          />
        </View>

        {/* ── Compliance row ──────────────────────────────────────── */}
        <View style={styles.complianceRow}>
          {['FIDO2.1', 'ISO 27001', 'GDPR'].map(label => (
            <View key={label} style={styles.complianceBadge}>
              <Text style={styles.complianceBadgeText}>{label}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

// ---------------------------------------------------------------------------
// Styles (unchanged from original)
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  greeting: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  displayName: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.textPrimary,
    textTransform: 'capitalize',
  },
  signOutBtn: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  signOutText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  scroll: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.success,
    marginRight: spacing.sm,
  },
  statusTextGroup: {
    flex: 1,
  },
  statusTitle: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  statusSub: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  fidoBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: colors.primaryLight,
  },
  fidoBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 0.4,
  },
  sectionLabel: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  tileGrid: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.md,
    shadowColor: colors.black,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  tileIconText: {
    fontSize: fontSize.lg,
    fontWeight: '700',
  },
  tileTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  tileSubtitle: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  complianceRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  complianceBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.primaryLight,
  },
  complianceBadgeText: {
    fontSize: fontSize.xs,
    color: colors.primary,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});

export default HomeScreen;
