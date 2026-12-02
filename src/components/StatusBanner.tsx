import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ConnectionStatus, StatusDetail } from '../net/connection';
import { useAppColors } from '../theme';

interface StatusBannerProps {
  status: ConnectionStatus;
  detail?: StatusDetail;
}

export function statusText(
  status: ConnectionStatus,
  detail?: StatusDetail,
): string {
  switch (status) {
    case 'idle':
      return 'Not connected';
    case 'connecting':
      return 'Connecting to PC…';
    case 'handshake':
      return 'Authenticating…';
    case 'ready':
      return 'Connected';
    case 'reconnecting': {
      const seconds =
        detail?.retryDelayMs !== undefined
          ? Math.max(1, Math.ceil(detail.retryDelayMs / 1000))
          : null;
      return seconds !== null
        ? `Connection lost. Retrying in ${seconds} seconds…`
        : 'Connection lost. Reconnecting…';
    }
    case 'offline':
      return 'Offline. Reconnect attempts paused.';
    case 'unauthorized':
      return 'Pairing expired. This PC needs to be paired again.';
    case 'pairing_failed':
      return 'Pairing failed.';
    case 'error':
      return detail?.message
        ? `Connection error: ${detail.message}`
        : 'Connection error.';
    default:
      return '';
  }
}

/** Text-first connection status; color is only an accent. */
export function StatusBanner({ status, detail }: StatusBannerProps) {
  const colors = useAppColors();
  const accent =
    status === 'ready'
      ? colors.success
      : status === 'connecting' || status === 'handshake' || status === 'reconnecting'
        ? colors.warning
        : colors.destructive;

  return (
    <View
      style={[styles.container, { backgroundColor: colors.card }]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={`Connection status: ${statusText(status, detail)}`}>
      <View style={[styles.dot, { backgroundColor: accent }]} />
      <Text style={[styles.text, { color: colors.text }]}>
        {statusText(status, detail)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginHorizontal: 16,
    marginTop: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  text: {
    fontSize: 15,
    flexShrink: 1,
  },
});
