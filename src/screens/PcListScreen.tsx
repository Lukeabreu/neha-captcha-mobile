import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { PrimaryButton } from '../components/PrimaryButton';
import { VersionNote } from '../components/VersionNote';
import { RootStackParamList } from '../navigation/types';
import { SavedPc } from '../protocol/types';
import { deleteAuthToken } from '../storage/credentials';
import { listSavedPcs, removeSavedPc } from '../storage/pcStore';
import { useAppColors } from '../theme';

type Navigation = NativeStackNavigationProp<RootStackParamList, 'Home'>;

export function PcListScreen() {
  const colors = useAppColors();
  const navigation = useNavigation<Navigation>();
  const [pcs, setPcs] = useState<SavedPc[]>([]);

  const reload = useCallback(async () => {
    setPcs(await listSavedPcs());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const confirmRemove = useCallback(
    (pc: SavedPc) => {
      Alert.alert(
        `Remove ${pc.name}?`,
        'The pairing credentials on this device will be deleted. You can pair again with a new QR code.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                await deleteAuthToken(pc.pcId);
                setPcs(await removeSavedPc(pc.pcId));
              })();
            },
          },
        ],
      );
    },
    [],
  );

  const openPcOptions = useCallback(
    (pc: SavedPc) => {
      Alert.alert(pc.name, undefined, [
        {
          text: 'Rename',
          onPress: () => navigation.navigate('RenamePc', { pcId: pc.pcId }),
        },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => confirmRemove(pc),
        },
        { text: 'Cancel', style: 'cancel' },
      ]);
    },
    [navigation, confirmRemove],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView contentInsetAdjustmentBehavior="automatic">
        {pcs.length === 0 ? (
          <View style={styles.empty}>
            <Text
              style={[styles.emptyTitle, { color: colors.text }]}
              accessibilityRole="header">
              No PCs paired
            </Text>
            <Text style={[styles.emptyBody, { color: colors.secondaryText }]}>
              Pair this phone with the computer running Neha Captcha to get
              notified and solve captchas from here.
            </Text>
          </View>
        ) : (
          <View
            style={[styles.card, { backgroundColor: colors.card }]}
            accessibilityRole="list">
            {pcs.map((pc, index) => (
              <View key={pc.pcId}>
                {index > 0 && (
                  <View
                    style={[styles.separator, { backgroundColor: colors.separator }]}
                  />
                )}
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => navigation.navigate('Captcha', { pcId: pc.pcId })}
                  onLongPress={() => openPcOptions(pc)}
                  accessibilityRole="button"
                  accessibilityLabel={`${pc.name}. Opens the captcha screen.`}
                  accessibilityHint="Double tap to open. Long press for rename and remove options.">
                  <View style={styles.rowText}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>
                      {pc.name}
                    </Text>
                    <Text
                      style={[styles.rowSubtitle, { color: colors.secondaryText }]}>
                      {pc.url}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => openPcOptions(pc)}
                    style={styles.editButton}
                    accessibilityRole="button"
                    accessibilityLabel={`Options for ${pc.name}`}
                    accessibilityHint="Shows rename and remove actions">
                    <Text style={[styles.editText, { color: colors.tint }]}>
                      Edit
                    </Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
        <View style={styles.actions}>
          <PrimaryButton
            title="Pair a PC"
            onPress={() => navigation.navigate('PairIntro')}
            accessibilityHint="Starts pairing with a desktop PC using a QR code"
          />
        </View>
        <VersionNote />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  empty: {
    margin: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 22,
  },
  card: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 12,
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  rowText: {
    flex: 1,
    marginRight: 12,
  },
  rowTitle: {
    fontSize: 17,
  },
  rowSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  editButton: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  editText: {
    fontSize: 16,
  },
  actions: {
    margin: 16,
  },
});
