import React from 'react';
import { StyleSheet, Text } from 'react-native';

import { ResultStatus } from '../protocol/types';
import { useAppColors } from '../theme';

export function resultText(status: ResultStatus): string {
  switch (status) {
    case 'sent':
      return 'Sent to PC.';
    case 'stale':
      return 'Too late — the captcha on the PC already changed.';
    case 'stream_off':
      return 'Answering from the phone is off on the PC. Turn on Settings › Phone › Allow answers there.';
    case 'focus_mode':
      return 'The PC is in focus mode and ignored the input.';
    case 'macro_off':
      return 'The PC has no macro pause key set.';
    case 'push_off':
      return 'Remote alerts are off on the PC, so no test was sent.';
    case 'push_failed':
      return 'The PC could not reach the alert server, so no test was sent. Check its internet connection and firewall.';
    case 'needs_admin':
      return 'The game runs as administrator and Neha Captcha on the PC does not. Update it there, or start it as administrator.';
    case 'no_window':
      return 'The PC could not find the captcha window.';
    case 'not_focused':
      return 'The PC could not bring the captcha window to the front, so nothing was entered.';
    case 'invalid':
      return 'The PC rejected the input as invalid.';
    default:
      return 'The PC reported an error.';
  }
}

/** What the PC answered to the last input. A refusal stands out; a success stays quiet. */
export function ResultNote({ status }: { status: ResultStatus }) {
  const colors = useAppColors();
  const refused = status !== 'sent';
  return (
    <Text
      style={[
        styles.note,
        refused
          ? [styles.refused, { color: colors.destructive }]
          : { color: colors.secondaryText },
      ]}
      accessibilityLiveRegion={refused ? 'assertive' : 'polite'}
    >
      {resultText(status)}
    </Text>
  );
}

const styles = StyleSheet.create({
  note: {
    marginTop: 12,
    marginHorizontal: 16,
    fontSize: 14,
    textAlign: 'center',
  },
  refused: {
    fontSize: 16,
    fontWeight: '600',
  },
});
