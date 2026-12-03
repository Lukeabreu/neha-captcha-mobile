import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { MacroCard } from '../components/MacroCard';
import { PrimaryButton } from '../components/PrimaryButton';
import { RemoteAlertsCard } from '../components/RemoteAlertsCard';
import { StatusBanner } from '../components/StatusBanner';
import { useCaptchaGestures } from '../hooks/useCaptchaGestures';
import { formatCountdown, useCountdown } from '../hooks/useCountdown';
import { RootStackParamList } from '../navigation/types';
import {
  ConnectionStatus,
  PcConnection,
  StatusDetail,
} from '../net/connection';
import {
  hasNotificationPermission,
  notifyCaptchaAppeared,
  requestNotificationPermission,
} from '../notifications/notifications';
import { buildAnswerCommand } from '../protocol/commands';
import {
  ClientCommand,
  ResultStatus,
  SavedPc,
  ServerMessage,
} from '../protocol/types';
import {
  CaptchaScreenState,
  initialCaptchaScreenState,
  reduceServerMessage,
} from '../state/captchaReducer';
import { deleteAuthToken, getAuthToken } from '../storage/credentials';
import { getSavedPc, removeSavedPc } from '../storage/pcStore';
import { useAppColors } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Captcha'>;

interface ReducerAction {
  message: ServerMessage;
}

function reducer(
  screen: CaptchaScreenState,
  action: ReducerAction,
): CaptchaScreenState {
  return reduceServerMessage(screen, action.message, Date.now()).state;
}

function resultText(status: ResultStatus): string {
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
    case 'invalid':
      return 'The PC rejected the input as invalid.';
    default:
      return 'The PC reported an error.';
  }
}

export function CaptchaScreen({ route, navigation }: Props) {
  const colors = useAppColors();
  const { pcId } = route.params;

  const [pc, setPc] = useState<SavedPc | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [statusDetail, setStatusDetail] = useState<StatusDetail | undefined>();
  const [notificationsOn, setNotificationsOn] = useState<boolean | null>(null);
  const [answer, setAnswer] = useState('');
  const [answerError, setAnswerError] = useState<string | null>(null);

  const [screen, dispatch] = useReducer(
    reducer,
    undefined,
    initialCaptchaScreenState,
  );

  const connectionRef = useRef<PcConnection | null>(null);
  const pcNameRef = useRef('PC');

  useEffect(() => {
    navigation.setOptions({ title: pc?.name ?? 'Captcha' });
  }, [navigation, pc?.name]);

  useEffect(() => {
    void hasNotificationPermission().then(setNotificationsOn);
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const saved = await getSavedPc(pcId);
      if (cancelled) {
        return;
      }
      if (!saved) {
        setLoadError('This PC is no longer paired on this phone.');
        return;
      }
      const token = await getAuthToken(pcId);
      if (cancelled) {
        return;
      }
      if (!token) {
        setLoadError(
          'The stored credentials for this PC are missing. Pair again.',
        );
        return;
      }
      setPc(saved);
      pcNameRef.current = saved.name;

      const connection = new PcConnection({
        url: saved.url,
        auth: {
          kind: 'token',
          pcId: saved.pcId,
          deviceId: saved.deviceId,
          token,
        },
        handlers: {
          onStatus: (next, detail) => {
            setStatus(next);
            setStatusDetail(detail);
          },
          onMessage: message => {
            dispatch({ message });
          },
        },
      });
      connectionRef.current = connection;
      connection.start();
    })();

    return () => {
      cancelled = true;
      connectionRef.current?.stop();
      connectionRef.current = null;
    };
  }, [pcId]);

  const captcha = screen.captcha;
  const { remainingMs, expired } = useCountdown(
    captcha ? captcha.expiresAtMs : null,
  );

  const canInteract =
    status === 'ready' && captcha !== null && !expired && captcha.interactive;

  const notifyIfNeeded = useCallback((sessionId: number) => {
    void (async () => {
      if (await hasNotificationPermission()) {
        await notifyCaptchaAppeared(sessionId, pcNameRef.current);
      }
    })();
  }, []);

  // Notify once per captcha session when a new captcha appears.
  const lastNotifiedRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      captcha &&
      screen.notifiedSessionIds.includes(captcha.sessionId) &&
      lastNotifiedRef.current !== captcha.sessionId
    ) {
      lastNotifiedRef.current = captcha.sessionId;
      notifyIfNeeded(captcha.sessionId);
    }
  }, [captcha, screen.notifiedSessionIds, notifyIfNeeded]);

  const sendAnswer = useCallback(() => {
    if (!captcha || !canInteract) {
      return;
    }
    try {
      const command = buildAnswerCommand(captcha.frameId, answer);
      if (connectionRef.current?.sendCommand(command)) {
        setAnswer('');
        setAnswerError(null);
      } else {
        setAnswerError('Not connected. Your answer was not sent.');
      }
    } catch (error) {
      setAnswerError(
        error instanceof Error ? error.message : 'Answer is not valid.',
      );
    }
  }, [answer, captcha, canInteract]);

  const send = useCallback((command: ClientCommand) => {
    connectionRef.current?.sendCommand(command);
  }, []);
  const toggleMacro = useCallback(
    () => send({ type: 'macro_toggle' }),
    [send],
  );
  const turnAlertsOn = useCallback(
    () => send({ type: 'push_register' }),
    [send],
  );
  const turnAlertsOff = useCallback(
    () => send({ type: 'push_unregister' }),
    [send],
  );
  const testAlerts = useCallback(() => send({ type: 'push_test' }), [send]);
  const gestures = useCaptchaGestures({
    canInteract,
    frameId: captcha ? captcha.frameId : null,
    send,
  });

  const enableNotifications = useCallback(() => {
    void (async () => {
      const granted = await requestNotificationPermission();
      setNotificationsOn(granted);
      if (!granted) {
        Alert.alert(
          'Notifications are off',
          'Enable notifications for Neha Captcha in Settings to get an alert when a captcha appears while the app is open.',
        );
      }
    })();
  }, []);

  const rePair = useCallback(() => {
    Alert.alert(
      'Pair again?',
      'This removes the saved pairing on this phone. You will need a fresh QR code from the desktop app.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove and Pair',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              // While the PC can still be told, so it stops alerting this phone.
              connectionRef.current?.sendCommand({ type: 'push_unregister' });
              connectionRef.current?.stop();
              await deleteAuthToken(pcId);
              await removeSavedPc(pcId);
              navigation.popToTop();
              navigation.navigate('PairIntro');
            })();
          },
        },
      ],
    );
  }, [navigation, pcId]);

  const retry = useCallback(() => {
    connectionRef.current?.start();
  }, []);

  if (loadError !== null) {
    return (
      <View
        style={[styles.center, { backgroundColor: colors.groupedBackground }]}
      >
        <Text style={[styles.errorText, { color: colors.text }]}>
          {loadError}
        </Text>
        <PrimaryButton title="Back" onPress={() => navigation.goBack()} />
      </View>
    );
  }

  const showUnauthorized = status === 'unauthorized';

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.groupedBackground }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        scrollEnabled={!gestures.touching}
        keyboardShouldPersistTaps="handled"
      >
        <StatusBanner status={status} detail={statusDetail} />

        {status === 'offline' && (
          <View style={styles.actions}>
            <PrimaryButton
              title="Retry Connection"
              onPress={retry}
              accessibilityHint="Starts reconnecting to this PC"
            />
          </View>
        )}

        {showUnauthorized && (
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Pairing needs renewal
            </Text>
            <Text style={[styles.body, { color: colors.secondaryText }]}>
              The PC no longer recognizes this phone. Remove this pairing and
              scan a fresh QR code from the desktop app.
            </Text>
            <PrimaryButton
              title="Remove and Pair Again"
              destructive
              onPress={rePair}
            />
          </View>
        )}

        {!showUnauthorized && (
          <MacroCard
            macro={screen.macro}
            connected={status === 'ready'}
            onToggle={toggleMacro}
          />
        )}

        {!showUnauthorized && captcha === null && status === 'ready' && (
          <View style={styles.waiting}>
            <Text style={[styles.waitingTitle, { color: colors.text }]}>
              Waiting for a captcha
            </Text>
            <Text style={[styles.body, { color: colors.secondaryText }]}>
              Keep this screen open. When a captcha appears on{' '}
              {pc?.name ?? 'your PC'}, it will show up here.
            </Text>
            {notificationsOn === false && (
              <View style={styles.actions}>
                <PrimaryButton
                  title="Enable Notifications"
                  onPress={enableNotifications}
                  accessibilityHint="Asks for permission to show captcha alerts while the app is running"
                />
              </View>
            )}
          </View>
        )}

        {!showUnauthorized && captcha !== null && (
          <View>
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <Image
                source={{ uri: captcha.imageDataUri }}
                style={[
                  styles.captchaImage,
                  { aspectRatio: captcha.width / captcha.height },
                ]}
                resizeMode="contain"
                fadeDuration={0}
                {...gestures.panHandlers}
                onLayout={gestures.onLayout}
                accessibilityLabel="Captcha image"
                accessibilityHint={
                  captcha.interactive
                    ? 'Tap to click or drag to draw on the captcha'
                    : undefined
                }
                accessibilityIgnoresInvertColors
              />
            </View>

            <Text
              style={[
                styles.countdown,
                { color: expired ? colors.destructive : colors.text },
              ]}
              accessibilityLiveRegion="polite"
              accessibilityLabel={
                expired
                  ? 'Captcha expired'
                  : `Time remaining ${formatCountdown(remainingMs)}`
              }
            >
              {expired
                ? 'Captcha expired'
                : `Time remaining ${formatCountdown(remainingMs)}`}
            </Text>

            {!captcha.interactive && (
              <Text
                style={[
                  styles.body,
                  styles.openGame,
                  { color: colors.secondaryText },
                ]}
              >
                Open the game on your PC. To answer from this phone instead,
                turn on Settings › Phone › Allow answers on the PC.
              </Text>
            )}

            {captcha.interactive && (
              <View style={styles.interactive}>
                <Text
                  style={[styles.label, { color: colors.secondaryText }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                >
                  Answer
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
                  value={answer}
                  onChangeText={setAnswer}
                  placeholder="Type the captcha answer"
                  placeholderTextColor={colors.secondaryText as string}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="send"
                  maxLength={128}
                  editable={canInteract}
                  accessibilityLabel="Captcha answer"
                  onSubmitEditing={sendAnswer}
                />
                {answerError !== null && (
                  <Text
                    style={[styles.inlineError, { color: colors.destructive }]}
                    accessibilityLiveRegion="polite"
                  >
                    {answerError}
                  </Text>
                )}
                <View style={styles.actions}>
                  <PrimaryButton
                    title="Send Answer"
                    onPress={sendAnswer}
                    disabled={!canInteract || answer.trim().length === 0}
                    accessibilityHint="Sends the typed answer to your PC"
                  />
                </View>
                <Text style={[styles.hint, { color: colors.secondaryText }]}>
                  You can also tap or drag directly on the captcha image.
                </Text>
              </View>
            )}
          </View>
        )}

        {!showUnauthorized && screen.lastResult !== null && (
          <Text
            style={[styles.result, { color: colors.secondaryText }]}
            accessibilityLiveRegion="polite"
          >
            {resultText(screen.lastResult.status as ResultStatus)}
          </Text>
        )}

        {!showUnauthorized && captcha === null && pc !== null && (
          <RemoteAlertsCard
            pcName={pc.name}
            pushServer={screen.pushServer}
            topic={screen.pushTopic}
            connected={status === 'ready'}
            onTurnOn={turnAlertsOn}
            onTurnOff={turnAlertsOff}
            onTest={testAlerts}
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: {
    paddingBottom: 32,
    flexGrow: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 22,
  },
  actions: {
    margin: 16,
  },
  card: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 12,
    padding: 12,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 6,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 12,
  },
  waiting: {
    margin: 24,
    alignItems: 'center',
  },
  waitingTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  captchaImage: {
    width: '100%',
    borderRadius: 8,
    backgroundColor: '#000000',
  },
  countdown: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  openGame: {
    textAlign: 'center',
    marginTop: 8,
  },
  interactive: {
    marginHorizontal: 16,
    marginTop: 16,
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
  inlineError: {
    marginTop: 8,
    fontSize: 14,
  },
  hint: {
    fontSize: 13,
    textAlign: 'center',
  },
  result: {
    marginTop: 12,
    marginHorizontal: 16,
    fontSize: 14,
    textAlign: 'center',
  },
});
