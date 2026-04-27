/**
 * PasskeyListScreen — stub for Phase 2.
 * Full credential management (list / rename / delete) is out of scope for this session.
 */
import React from 'react';
import {View, Text, StyleSheet, SafeAreaView, TouchableOpacity} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {AppStackParamList} from '../navigation/AppNavigator';
import {colors} from '../theme/colors';
import {fontSize, spacing} from '../theme/spacing';

type Props = NativeStackScreenProps<AppStackParamList, 'PasskeyList'>;

const PasskeyListScreen: React.FC<Props> = ({navigation}) => (
  <SafeAreaView style={styles.safeArea}>
    <View style={styles.container}>
      <Text style={styles.title}>My Passkeys</Text>
      <Text style={styles.subtitle}>
        Credential management coming in a future release.
      </Text>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
        <Text style={styles.backText}>← Back</Text>
      </TouchableOpacity>
    </View>
  </SafeAreaView>
);

const styles = StyleSheet.create({
  safeArea: {flex: 1, backgroundColor: colors.background},
  container: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl},
  title: {fontSize: fontSize.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md},
  subtitle: {fontSize: fontSize.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 22},
  back: {marginTop: spacing.xl},
  backText: {fontSize: fontSize.sm, color: colors.primary, fontWeight: '500'},
});

export default PasskeyListScreen;
