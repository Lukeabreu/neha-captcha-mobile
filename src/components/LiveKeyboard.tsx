import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  liveKeyCommand,
  liveTypingCommands,
  typeable,
} from '../protocol/liveKeys';
import { ClientCommand, LiveKey } from '../protocol/types';
import { useAppColors } from '../theme';

const EMPTIED_GRACE_MS = 80;

interface LiveKeyboardProps {
  enabled: boolean;
  frameId: number | null;
  /** A new captcha starts with an empty field on the PC, so the echo is cleared. */
  sessionId: number | null;
  send: (command: ClientCommand) => void;
}

/**
 * Types on the PC as the phone keyboard is used. The field only echoes what
 * was typed here; the PC's own field is what counts.
 */
export function LiveKeyboard({
  enabled,
  frameId,
  sessionId,
  send,
}: LiveKeyboardProps) {
  const colors = useAppColors();
  const [echo, setEcho] = useState('');
  // Key events can arrive faster than a render, so the diff reads this instead of state.
  const echoRef = useRef('');
  const emptiedAtRef = useRef(0);

  const show = useCallback((next: string) => {
    echoRef.current = next;
    setEcho(next);
  }, []);

  useEffect(() => {
    show('');
  }, [sessionId, show]);

  const target = enabled ? frameId : null;
  const active = target !== null;

  const onChangeText = useCallback(
    (raw: string) => {
      if (target === null) {
        return;
      }
      const next = typeable(raw);
      liveTypingCommands(target, echoRef.current, next).forEach(send);
      if (next === '' && echoRef.current !== '') {
        emptiedAtRef.current = Date.now();
      }
      show(next);
    },
    [target, send, show],
  );

  const press = useCallback(
    (key: LiveKey) => {
      if (target === null) {
        return;
      }
      send(liveKeyCommand(target, key));
      if (key === 'backspace') {
        show(Array.from(echoRef.current).slice(0, -1).join(''));
      } else if (key === 'enter') {
        show('');
      }
    },
    [target, send, show],
  );

  // Deleting past the echo still reaches the PC, whose field may hold more.
  // The key event of the delete that just emptied the echo may arrive after
  // its text change, and must not count twice.
  const onBackspaceKey = useCallback(() => {
    if (
      echoRef.current === '' &&
      Date.now() - emptiedAtRef.current > EMPTIED_GRACE_MS
    ) {
      press('backspace');
    }
  }, [press]);

  const onFocus = useCallback(() => {
    if (target !== null) {
      send({ type: 'focus_input', frame_id: target });
    }
  }, [target, send]);

  return (
    <View>
      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: colors.card,
            color: colors.text,
            borderColor: colors.separator,
          },
          !active && styles.disabled,
        ]}
        value={echo}
        onChangeText={onChangeText}
        onFocus={onFocus}
        onKeyPress={event => {
          if (event.nativeEvent.key === 'Backspace') {
            onBackspaceKey();
          }
        }}
        onSubmitEditing={() => press('enter')}
        submitBehavior="submit"
        placeholder="Tap to type on the PC"
        placeholderTextColor={colors.secondaryText as string}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        importantForAutofill="no"
        textContentType="none"
        smartInsertDelete={false}
        returnKeyType="send"
        editable={active}
        accessibilityLabel="Type on the PC"
        accessibilityHint="Each key is entered in the captcha on your PC as you type"
      />
      <View style={styles.keys}>
        <KeyButton
          title="Esc"
          label="Esc on the PC"
          disabled={!active}
          onPress={() => press('esc')}
        />
        <KeyButton
          title="Tab"
          label="Tab on the PC"
          disabled={!active}
          onPress={() => press('tab')}
        />
        <KeyButton
          title="⌫"
          label="Backspace on the PC"
          disabled={!active}
          onPress={() => press('backspace')}
        />
        <KeyButton
          title="⏎ Enter"
          label="Enter on the PC"
          disabled={!active}
          onPress={() => press('enter')}
        />
      </View>
    </View>
  );
}

interface KeyButtonProps {
  title: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
}

function KeyButton({ title, label, disabled, onPress }: KeyButtonProps) {
  const colors = useAppColors();
  return (
    <TouchableOpacity
      style={[
        styles.key,
        { backgroundColor: colors.card, borderColor: colors.separator },
        disabled && styles.disabled,
      ]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Text
        style={[styles.keyTitle, { color: colors.text }]}
        maxFontSizeMultiplier={1.6}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 17,
  },
  keys: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  key: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  keyTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.4,
  },
});
