import React, {useEffect, useRef} from 'react';
import {
  View,
  Text,
  Animated,
  StyleSheet,
  StatusBar,
  Dimensions,
} from 'react-native';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';
import {fontSize, spacing} from '../theme/spacing';

const {width} = Dimensions.get('window');
const BAR_WIDTH = width * 0.55;

/**
 * SplashScreen is rendered directly by AppNavigator while authState.status
 * is 'initializing'. It runs its animation and the BFF session check in
 * parallel; whichever finishes last causes the navigator to switch stacks.
 *
 * No navigation.replace() calls — the navigator handles the stack switch.
 */
const SplashScreen: React.FC = () => {
  const {restoreSession} = useAuth();

  const logoScale = useRef(new Animated.Value(0.4)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const progressWidth = useRef(new Animated.Value(0)).current;
  const progressOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Run animation and session restore in parallel.
    // The navigator switches stacks automatically when restoreSession() resolves,
    // so we don't need to call navigation.replace().
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.spring(logoScale, {
          toValue: 1,
          tension: 60,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(titleOpacity, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(taglineOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(progressOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(progressWidth, {
        toValue: BAR_WIDTH,
        duration: 1200,
        useNativeDriver: false,
      }),
    ]);

    // Run animation and session restore in parallel, but enforce a minimum
    // display of 1.5 s so the animation isn't cut short on fast networks.
    const minDisplay = new Promise<void>(resolve => setTimeout(resolve, 1500));

    animation.start();
    Promise.all([restoreSession(), minDisplay]);

    return () => animation.stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

      <Animated.View
        style={[
          styles.logoBadge,
          {opacity: logoOpacity, transform: [{scale: logoScale}]},
        ]}>
        <Text style={styles.logoText}>F2</Text>
      </Animated.View>

      <Animated.Text style={[styles.appName, {opacity: titleOpacity}]}>
        SecureConnect
      </Animated.Text>

      <Animated.Text style={[styles.tagline, {opacity: taglineOpacity}]}>
        FIDO2.1 Biometric Authentication
      </Animated.Text>

      <Animated.View style={[styles.progressTrack, {opacity: progressOpacity}]}>
        <Animated.View style={[styles.progressBar, {width: progressWidth}]} />
      </Animated.View>

      <Text style={styles.footer}>ISO 27001 · GDPR · FIDO2.1</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  logoBadge: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  logoText: {
    fontSize: 36,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 2,
  },
  appName: {
    fontSize: fontSize.xxxl,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  tagline: {
    fontSize: fontSize.sm,
    color: 'rgba(255,255,255,0.75)',
    fontWeight: '500',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: spacing.xxl,
  },
  progressTrack: {
    width: BAR_WIDTH,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: spacing.xxl,
  },
  progressBar: {
    height: 4,
    backgroundColor: colors.white,
    borderRadius: 2,
  },
  footer: {
    position: 'absolute',
    bottom: spacing.xl,
    fontSize: fontSize.xs,
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 0.5,
  },
});

export default SplashScreen;
