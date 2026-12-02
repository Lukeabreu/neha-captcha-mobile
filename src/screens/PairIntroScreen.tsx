import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { openSettings } from 'react-native-permissions';

import { PrimaryButton } from '../components/PrimaryButton';
import { RootStackParamList } from '../navigation/types';
import { ensureCameraPermission } from '../permissions';
import { useAppColors } from '../theme';

type Navigation = NativeStackNavigationProp<RootStackParamList, 'PairIntro'>;

export function PairIntroScreen() {
  const colors = useAppColors();
  const navigation = useNavigation<Navigation>();
  const [permissionBlocked, setPermissionBlocked] = useState(false);

  const startScan = useCallback(async () => {
    const state = await ensureCameraPermission();
    if (state === 'granted') {
      setPermissionBlocked(false);
      navigation.navigate('ScanQr');
    } else {
      setPermissionBlocked(true);
    }
  }, [navigation]);

  return (
    <ScrollView
      style={{ backgroundColor: colors.groupedBackground }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.container}>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        Pair a PC
      </Text>
      <Text style={[styles.body, { color: colors.secondaryText }]}>
        On your computer, open the Neha Captcha desktop app and show its
        pairing QR code. Both devices must be on the same local network.
      </Text>
      <Text style={[styles.body, { color: colors.secondaryText }]}>
        Scanning the QR code connects this phone to your PC over your local
        network. The camera is only used to read the QR code.
      </Text>
      {permissionBlocked && (
        <View
          style={[styles.deniedCard, { backgroundColor: colors.card }]}
          accessibilityLiveRegion="polite">
          <Text style={[styles.deniedTitle, { color: colors.text }]}>
            Camera access is off
          </Text>
          <Text style={[styles.body, { color: colors.secondaryText }]}>
            Neha Captcha needs the camera once to scan the pairing QR code.
            Enable it in Settings, then come back.
          </Text>
          <PrimaryButton
            title="Open Settings"
            onPress={() => {
              void openSettings().catch(() => Linking.openSettings());
            }}
            accessibilityHint="Opens the system settings for Neha Captcha"
          />
        </View>
      )}
      <View style={styles.actions}>
        <PrimaryButton
          title="Scan QR Code"
          onPress={() => void startScan()}
          accessibilityHint="Opens the camera to scan the pairing QR code"
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 12,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 12,
  },
  deniedCard: {
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  deniedTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 6,
  },
  actions: {
    marginTop: 16,
  },
});
