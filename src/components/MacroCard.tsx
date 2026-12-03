import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MacroState } from '../protocol/types';
import { useAppColors } from '../theme';
import { PrimaryButton } from './PrimaryButton';

interface MacroCardProps {
  macro: MacroState;
  connected: boolean;
  onToggle: () => void;
}

/** The PC's macro pause key. Hidden when the PC has none configured. */
export function MacroCard({ macro, connected, onToggle }: MacroCardProps) {
  const colors = useAppColors();
  if (macro === 'none') {
    return null;
  }
  const paused = macro === 'paused';
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <PrimaryButton
        title={paused ? 'Resume Macro' : 'Pause Macro'}
        onPress={onToggle}
        disabled={!connected}
        accessibilityHint="Presses the macro pause key on your PC"
      />
      <Text style={[styles.note, { color: colors.secondaryText }]}>
        {paused
          ? 'The pause key was pressed on the PC. Resume after the captcha is solved.'
          : 'Presses the pause key on the PC. The PC cannot see the macro itself, so check it really stopped.'}
      </Text>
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
  note: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 10,
    textAlign: 'center',
  },
});
