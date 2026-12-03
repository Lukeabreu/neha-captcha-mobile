import React from 'react';
import { StyleSheet, Text } from 'react-native';

import { useAppColors } from '../theme';
import { APP_VERSION } from '../version';

export function VersionNote() {
  const colors = useAppColors();
  return (
    <Text
      style={[styles.note, { color: colors.secondaryText }]}
      accessibilityLabel={`Neha Captcha version ${APP_VERSION}`}
      testID="app-version">
      Neha Captcha {APP_VERSION}
    </Text>
  );
}

const styles = StyleSheet.create({
  note: {
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 12,
  },
});
