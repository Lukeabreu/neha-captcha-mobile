import notifee, { AuthorizationStatus } from '@notifee/react-native';

import { formatCountdown } from '../src/hooks/useCountdown';
import {
  hasNotificationPermission,
  notifyCaptchaAppeared,
  requestNotificationPermission,
} from '../src/notifications/notifications';

const notifeeMock = notifee as any;

beforeEach(() => {
  jest.clearAllMocks();
  notifeeMock.__setAuthorizationStatus(AuthorizationStatus.NOT_DETERMINED);
});

describe('notifications', () => {
  it('requests permission only through the explicit flow', async () => {
    expect(await hasNotificationPermission()).toBe(false);
    expect(await requestNotificationPermission()).toBe(true);
    expect(notifee.requestPermission).toHaveBeenCalledTimes(1);
    expect(await hasNotificationPermission()).toBe(true);
  });

  it('shows a notification for an appeared captcha when granted', async () => {
    notifeeMock.__setAuthorizationStatus(AuthorizationStatus.AUTHORIZED);
    await notifyCaptchaAppeared(4, 'Office PC');
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    const notification = notifeeMock.displayNotification.mock.calls[0][0];
    expect(notification.id).toBe('captcha-session-4');
    expect(notification.body).toContain('Office PC');
    expect(JSON.stringify(notification)).not.toContain('base64');
  });

  it('stays silent when permission was never granted', async () => {
    notifeeMock.__setAuthorizationStatus(AuthorizationStatus.DENIED);
    await notifyCaptchaAppeared(4, 'Office PC');
    expect(notifee.displayNotification).not.toHaveBeenCalled();
  });
});

describe('formatCountdown', () => {
  it('formats two-minute captcha windows', () => {
    expect(formatCountdown(120_000)).toBe('2:00');
    expect(formatCountdown(61_000)).toBe('1:01');
    expect(formatCountdown(59_500)).toBe('1:00');
    expect(formatCountdown(500)).toBe('0:01');
    expect(formatCountdown(0)).toBe('0:00');
  });
});
