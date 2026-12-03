import React, { useCallback } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  NTFY_APP_STORE_URL,
  NTFY_PLAY_STORE_URL,
  ntfyServerHost,
  ntfySubscribeUrl,
} from '../notifications/remoteAlerts';
import { useAppColors } from '../theme';
import { PrimaryButton } from './PrimaryButton';

interface RemoteAlertsCardProps {
  pcName: string;
  /** The ntfy server the PC publishes to; null while its remote alerts are off. */
  pushServer: string | null;
  /** This phone's topic on that PC; null while alerts are off for this phone. */
  topic: string | null;
  connected: boolean;
  onTurnOn: () => void;
  onTurnOff: () => void;
  onTest: () => void;
}

function TextButton({
  title,
  onPress,
  disabled = false,
  destructive = false,
  accessibilityHint,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
  accessibilityHint?: string;
}) {
  const colors = useAppColors();
  return (
    <TouchableOpacity
      style={[styles.textButton, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}>
      <Text
        style={[
          styles.textButtonTitle,
          { color: destructive ? colors.destructive : colors.tint },
        ]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function openStore(): void {
  void Linking.openURL(
    Platform.OS === 'ios' ? NTFY_APP_STORE_URL : NTFY_PLAY_STORE_URL,
  ).catch(() => undefined);
}

/**
 * Alerts for a closed app travel through the ntfy app, which holds the
 * system push connection this app does not have.
 */
export function RemoteAlertsCard({
  pcName,
  pushServer,
  topic,
  connected,
  onTurnOn,
  onTurnOff,
  onTest,
}: RemoteAlertsCardProps) {
  const colors = useAppColors();
  const host = pushServer === null ? null : ntfyServerHost(pushServer);

  const share = useCallback(() => {
    if (topic !== null) {
      void Share.share({ message: topic }).catch(() => undefined);
    }
  }, [topic]);

  const subscribe = useCallback(() => {
    const url =
      pushServer !== null && topic !== null
        ? ntfySubscribeUrl(pushServer, topic)
        : null;
    const explain = () =>
      Alert.alert(
        'Subscribe in the ntfy app',
        `Install ntfy if you have not. In ntfy, tap + and enter the topic shown here${
          host !== null && host !== 'ntfy.sh' ? `, using the server ${host}` : ''
        }.`,
        [
          { text: 'Get ntfy', onPress: openStore },
          { text: 'Share Topic', onPress: share },
          { text: 'OK', style: 'cancel' },
        ],
      );
    if (url === null) {
      explain();
      return;
    }
    void Linking.openURL(url).catch(explain);
  }, [pushServer, topic, host, share]);

  const test = useCallback(() => {
    onTest();
    Alert.alert(
      'Test alert requested',
      'It should arrive from the ntfy app within a few seconds. The line below says whether the PC could send it. If it was sent and does not arrive, check that ntfy is subscribed to the topic and allowed to notify.',
    );
  }, [onTest]);

  const turnOff = useCallback(() => {
    Alert.alert(
      'Turn off alerts while closed?',
      `${pcName} will forget this phone's topic. You can also remove the topic in the ntfy app.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Turn Off', style: 'destructive', onPress: onTurnOff },
      ],
    );
  }, [pcName, onTurnOff]);

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <Text
        style={[styles.title, { color: colors.text }]}
        accessibilityRole="header">
        Alerts while the app is closed
      </Text>

      {topic === null ? (
        <>
          <Text style={[styles.body, { color: colors.secondaryText }]}>
            {pushServer === null
              ? `Remote alerts are off on ${pcName}. Turn on Settings › Phone › Remote alerts there first.`
              : 'Get an alert from the free ntfy app even when Neha Captcha is closed. It never contains the captcha picture or answer.'}
          </Text>
          {pushServer !== null && (
            <PrimaryButton
              title="Turn On"
              onPress={onTurnOn}
              disabled={!connected}
              accessibilityHint="Asks the PC for a private alert topic for this phone"
            />
          )}
        </>
      ) : (
        <>
          <Text style={[styles.body, { color: colors.secondaryText }]}>
            {pushServer === null
              ? `Remote alerts are switched off on ${pcName}, so nothing is sent until they are turned on there.`
              : `Subscribe the ntfy app to this topic${
                  host !== null ? ` on ${host}` : ''
                }. Keep it private: anyone who has it can see the alerts.`}
          </Text>
          <Text
            style={[
              styles.topic,
              { color: colors.text, borderColor: colors.separator },
            ]}
            selectable
            accessibilityLabel="Alert topic">
            {topic}
          </Text>
          <PrimaryButton
            title="Subscribe in ntfy"
            onPress={subscribe}
            accessibilityHint="Opens the ntfy app with this topic"
          />
          <View style={styles.row}>
            <TextButton title="Share Topic" onPress={share} />
            <TextButton
              title="Send Test"
              onPress={test}
              disabled={!connected || pushServer === null}
              accessibilityHint="Asks the PC to send a test alert to this phone"
            />
            <TextButton
              title="Turn Off"
              onPress={turnOff}
              disabled={!connected}
              destructive
            />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 12,
    padding: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 6,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 12,
  },
  topic: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  textButton: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  textButtonTitle: {
    fontSize: 16,
  },
  disabled: {
    opacity: 0.4,
  },
});
