import React from 'react';
import { StyleSheet, View } from 'react-native';

import { PicturePoint } from '../protocol/pointer';
import { useAppColors } from '../theme';

const SIZE = 26;

/** The PC's pointer, drawn over the captcha picture. It never takes a touch. */
export function PointerMarker({ point }: { point: PicturePoint | null }) {
  const colors = useAppColors();
  if (point === null) {
    return null;
  }
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="pointer-marker"
      style={[
        styles.ring,
        {
          left: `${point.x * 100}%`,
          top: `${point.y * 100}%`,
          borderColor: colors.tint,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: colors.tint }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
    marginLeft: -SIZE / 2,
    marginTop: -SIZE / 2,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.5,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
