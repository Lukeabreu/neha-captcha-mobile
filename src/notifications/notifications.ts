import notifee, {
  AndroidImportance,
  AuthorizationStatus,
} from '@notifee/react-native';
import { Platform } from 'react-native';

const CHANNEL_ID = 'captcha-alerts';
const NOTIFICATION_ID_PREFIX = 'captcha-session-';

/**
 * Notification permission is only requested from explicit user action
 * (the "Enable notifications" buttons), never silently.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  const settings = await notifee.requestPermission();
  return settings.authorizationStatus >= AuthorizationStatus.AUTHORIZED;
}

export async function hasNotificationPermission(): Promise<boolean> {
  const settings = await notifee.getNotificationSettings();
  return settings.authorizationStatus >= AuthorizationStatus.AUTHORIZED;
}

/**
 * Local, foreground/app-running notification. No APNs: if iOS suspends the
 * app the socket drops and no notification can be shown.
 */
export async function notifyCaptchaAppeared(
  sessionId: number,
  pcName: string,
): Promise<void> {
  const granted = await hasNotificationPermission();
  if (!granted) {
    return;
  }
  if (Platform.OS === 'android') {
    await notifee.createChannel({
      id: CHANNEL_ID,
      name: 'Captcha alerts',
      importance: AndroidImportance.HIGH,
    });
  }
  await notifee.displayNotification({
    id: `${NOTIFICATION_ID_PREFIX}${sessionId}`,
    title: 'Captcha appeared',
    body: `${pcName} needs a captcha solved. Open Neha Captcha.`,
    ios: {
      sound: 'default',
    },
    android: {
      channelId: CHANNEL_ID,
      pressAction: { id: 'default' },
    },
  });
}

export async function cancelCaptchaNotification(sessionId: number): Promise<void> {
  await notifee.cancelNotification(`${NOTIFICATION_ID_PREFIX}${sessionId}`);
}
