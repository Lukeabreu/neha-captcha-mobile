import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { PrimaryButton } from '../components/PrimaryButton';
import { RootStackParamList } from '../navigation/types';
import { PcConnection } from '../net/connection';
import { ServerMessage } from '../protocol/types';
import { saveAuthToken } from '../storage/credentials';
import {
  generateDeviceId,
  removeSavedPc,
  upsertSavedPc,
} from '../storage/pcStore';
import { useAppColors } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'PairSetup'>;

const PAIR_TIMEOUT_MS = 20000;

export function deviceDisplayName(): string {
  if (Platform.OS === 'ios') {
    return Platform.isPad ? 'iPad' : 'iPhone';
  }
  return 'Phone';
}

export function PairSetupScreen({ route, navigation }: Props) {
  const colors = useAppColors();
  const { qr } = route.params;
  const [name, setName] = useState(qr.name);
  const [pairing, setPairing] = useState(false);
  const [statusTextValue, setStatusText] = useState<string | null>(null);
  const connectionRef = useRef<PcConnection | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanup = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    connectionRef.current?.stop();
    connectionRef.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const fail = useCallback(
    (title: string, body: string, offerRescan: boolean) => {
      cleanup();
      setPairing(false);
      setStatusText(null);
      Alert.alert(title, body, [
        ...(offerRescan
          ? [
              {
                text: 'Scan Again',
                onPress: () => navigation.replace('ScanQr'),
              },
            ]
          : []),
        {
          text: 'Cancel',
          style: 'cancel' as const,
          onPress: () => navigation.goBack(),
        },
      ]);
    },
    [cleanup, navigation],
  );

  const startPairing = useCallback(() => {
    Keyboard.dismiss();
    if (pairing) {
      return;
    }
    const displayName = name.trim() || qr.name;
    const deviceId = generateDeviceId();
    setPairing(true);
    setStatusText('Contacting PC…');

    const connection = new PcConnection({
      url: qr.url,
      auth: {
        kind: 'pair',
        pcId: qr.pc_id,
        deviceId,
        deviceName: deviceDisplayName(),
        pairingToken: qr.pairing_token,
      },
      handlers: {
        onStatus: (status, detail) => {
          if (status === 'pairing_failed') {
            fail(
              'Pairing failed',
              'The PC rejected this QR code. It may have expired or already been used. Show a fresh pairing code in the desktop app and scan again.',
              true,
            );
          } else if (status === 'error') {
            fail(
              'Connection error',
              detail?.message ??
                'Something went wrong while pairing. Try again.',
              true,
            );
          }
        },
        onMessage: (message: ServerMessage) => {
          if (message.type !== 'paired') {
            return;
          }
          void (async () => {
            try {
              await saveAuthToken(qr.pc_id, message.authToken);
              await removeSavedPc(qr.pc_id);
              await upsertSavedPc({
                pcId: qr.pc_id,
                name: displayName,
                url: qr.url,
                deviceId,
                interactive: message.interactive,
                pairedAt: Date.now(),
              });
            } catch {
              fail(
                'Could not save pairing',
                'The pairing credentials could not be stored on this device. Try again.',
                false,
              );
              return;
            }
            cleanup();
            setPairing(false);
            navigation.replace('Captcha', { pcId: qr.pc_id });
          })();
        },
      },
    });
    connectionRef.current = connection;

    connection.start();

    timeoutRef.current = setTimeout(() => {
      if (connectionRef.current?.getStatus() !== 'ready') {
        fail(
          'No response from PC',
          'The PC did not answer the pairing request. Check that both devices are on the same network and that the desktop app is running.',
          true,
        );
      }
    }, PAIR_TIMEOUT_MS);
  }, [pairing, name, qr, cleanup, fail, navigation]);

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.groupedBackground }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled">
        <Text style={[styles.body, { color: colors.secondaryText }]}>
          Choose the name this PC will have on your phone.
        </Text>
        <Text
          style={[styles.label, { color: colors.secondaryText }]}
          accessibilityElementsHidden
          importantForAccessibility="no">
          PC display name
        </Text>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: colors.card,
              color: colors.text,
              borderColor: colors.separator,
            },
          ]}
          value={name}
          onChangeText={setName}
          placeholder={qr.name}
          placeholderTextColor={colors.secondaryText as string}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          maxLength={64}
          editable={!pairing}
          accessibilityLabel="PC display name"
          onSubmitEditing={() => void startPairing()}
        />
        {statusTextValue !== null && (
          <Text
            style={[styles.status, { color: colors.secondaryText }]}
            accessibilityLiveRegion="polite">
            {statusTextValue}
          </Text>
        )}
        <View style={styles.actions}>
          <PrimaryButton
            title="Save and Connect"
            onPress={() => void startPairing()}
            loading={pairing}
            accessibilityHint="Pairs with this PC and saves it on your phone"
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: {
    padding: 24,
    flexGrow: 1,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 20,
  },
  label: {
    fontSize: 13,
    textTransform: 'uppercase',
    marginBottom: 6,
    marginLeft: 4,
  },
  input: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 17,
  },
  status: {
    marginTop: 14,
    fontSize: 15,
  },
  actions: {
    marginTop: 24,
  },
});
