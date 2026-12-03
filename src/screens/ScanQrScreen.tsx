import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Camera, CameraType } from 'react-native-camera-kit';

import { PrimaryButton } from '../components/PrimaryButton';
import { RootStackParamList } from '../navigation/types';
import { hasCameraPermission } from '../permissions';
import { parsePairingQr } from '../protocol/qr';
import { QrErrorReason } from '../protocol/types';
import { brand } from '../theme';

type Navigation = NativeStackNavigationProp<RootStackParamList, 'ScanQr'>;

function messageForReason(reason: QrErrorReason): string {
  switch (reason) {
    case 'expired':
      return 'This QR code has expired. Show a fresh pairing code in the desktop app and try again.';
    case 'wrong_kind':
      return 'This QR code is not a Neha Captcha pairing code.';
    case 'unsupported_version':
      return 'This QR code uses a newer pairing format. Update the app and try again.';
    case 'public_host':
      return 'This QR code points to an address outside your local network.';
    case 'insecure_scheme':
    case 'invalid_url':
      return 'This QR code has an invalid connection address.';
    default:
      return 'This QR code could not be read as a pairing code.';
  }
}

export function ScanQrScreen() {
  const navigation = useNavigation<Navigation>();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    void hasCameraPermission().then(setAllowed);
  }, []);

  const onReadCode = useCallback(
    (event: { nativeEvent: { codeStringValue: string } }) => {
      if (handledRef.current) {
        return;
      }
      handledRef.current = true;
      const raw = event.nativeEvent.codeStringValue;
      try {
        const qr = parsePairingQr(raw);
        navigation.replace('PairSetup', { qr });
      } catch (error) {
        const reason =
          error instanceof Error && 'reason' in error
            ? (error as { reason: QrErrorReason }).reason
            : 'invalid_json';
        Alert.alert('Cannot use this QR code', messageForReason(reason), [
          {
            text: 'Scan Again',
            onPress: () => {
              handledRef.current = false;
            },
          },
          {
            text: 'Cancel',
            style: 'cancel',
            onPress: () => navigation.goBack(),
          },
        ]);
      }
    },
    [navigation],
  );

  if (allowed === false) {
    return (
      <View style={styles.center}>
        <Text style={styles.deniedText} accessibilityLiveRegion="polite">
          Camera access is off. Enable it in Settings to scan the pairing QR
          code.
        </Text>
        <PrimaryButton title="Back" onPress={() => navigation.goBack()} />
      </View>
    );
  }

  if (allowed === null) {
    return <View style={styles.center} />;
  }

  return (
    <View style={styles.container}>
      <Camera
        style={styles.camera}
        cameraType={CameraType.Back}
        scanBarcode
        scanThrottleDelay={1000}
        onReadCode={onReadCode}
        showFrame
        frameColor={brand.dark}
        laserColor={brand.dark}
        accessibilityLabel="Camera view. Point at the pairing QR code shown by the desktop app."
      />
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Point the camera at the pairing QR code shown by the desktop app.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  camera: { flex: 1 },
  footer: {
    padding: 20,
    paddingBottom: 32,
  },
  footerText: {
    color: '#FFFFFF',
    fontSize: 15,
    textAlign: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#000000',
  },
  deniedText: {
    color: '#FFFFFF',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 22,
  },
});
