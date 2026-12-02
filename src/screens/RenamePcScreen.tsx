import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import {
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
import { SavedPc } from '../protocol/types';
import { getSavedPc, upsertSavedPc } from '../storage/pcStore';
import { useAppColors } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'RenamePc'>;

export function RenamePcScreen({ route, navigation }: Props) {
  const colors = useAppColors();
  const { pcId } = route.params;
  const [pc, setPc] = useState<SavedPc | null>(null);
  const [name, setName] = useState('');

  useEffect(() => {
    void (async () => {
      const saved = await getSavedPc(pcId);
      if (saved) {
        setPc(saved);
        setName(saved.name);
      }
    })();
  }, [pcId]);

  const save = async () => {
    if (!pc) {
      return;
    }
    const trimmed = name.trim();
    await upsertSavedPc({ ...pc, name: trimmed.length > 0 ? trimmed : pc.name });
    navigation.goBack();
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.groupedBackground }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled">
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
          placeholder={pc?.name ?? 'PC name'}
          placeholderTextColor={colors.secondaryText as string}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          maxLength={64}
          accessibilityLabel="PC display name"
          onSubmitEditing={() => void save()}
        />
        <View style={styles.actions}>
          <PrimaryButton
            title="Save"
            onPress={() => void save()}
            disabled={name.trim().length === 0}
            accessibilityHint="Saves the new display name for this PC"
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
  actions: {
    marginTop: 24,
  },
});
