import React, {useEffect, useRef} from 'react';
import {
  View,
  Text,
  Animated,
  StyleSheet,
  StatusBar,
  Dimensions,
} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {RootStackParamList} from '../navigation/AppNavigator';
import {colors} from '../theme/colors';
import {fontSize, spacing} from '../theme/spacing';

const {width} = Dimensions.get('window');
const BAR_WIDTH = width * 0.55;

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

const SplashScreen: React.FC<Props> = ({navigation}) => {
  // Animation values
  const logoScale = useRef(new Animated.Value(0.4)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const progressWidth = useRef(new Animated.Value(0)).current;
  const progressOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      // 1. Logo appears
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
      // 2. Title fades in
      Animated.timing(titleOpacity, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }),
      // 3. Tagline + progress bar appear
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
      // 4. Progress bar fills
      Animated.timing(progressWidth, {
        toValue: BAR_WIDTH,
        duration: 1200,
        useNativeDriver: false, // width animation cannot use native driver
      }),
    ]).start(() => {
      // Navigate to Login after animation completes
      navigation.replace('Login');
    });
  }, [logoScale, logoOpacity, titleOpacity, taglineOpacity, progressOpacity, progressWidth, navigation]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

      {/* Logo badge */}
      <Animated.View
        style={[
          styles.logoBadge,
          {opacity: logoOpacity, transform: [{scale: logoScale}]},
        ]}>
        <Text style={styles.logoText}>F2</Text>
      </Animated.View>

      {/* App name */}
      <Animated.Text style={[styles.appName, {opacity: titleOpacity}]}>
        SecureConnect
      </Animated.Text>

      {/* Tagline */}
      <Animated.Text style={[styles.tagline, {opacity: taglineOpacity}]}>
        FIDO2.1 Biometric Authentication
      </Animated.Text>

      {/* Progress bar */}
      <Animated.View style={[styles.progressTrack, {opacity: progressOpacity}]}>
        <Animated.View style={[styles.progressBar, {width: progressWidth}]} />
      </Animated.View>

      {/* Footer */}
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

  // Logo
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

  // Text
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

  // Progress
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

  // Footer
  footer: {
    position: 'absolute',
    bottom: spacing.xl,
    fontSize: fontSize.xs,
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 0.5,
  },
});

export default SplashScreen;
