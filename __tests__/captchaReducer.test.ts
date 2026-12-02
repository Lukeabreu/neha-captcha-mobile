import { ServerMessage } from '../src/protocol/types';
import {
  initialCaptchaScreenState,
  isExpired,
  reduceServerMessage,
  remainingMs,
} from '../src/state/captchaReducer';

const EXPIRY = 1_790_000_120_000;

function appeared(overrides: Record<string, unknown> = {}): ServerMessage {
  return {
    type: 'captcha',
    event: 'appeared',
    sessionId: 4,
    frameId: 31,
    width: 234,
    height: 186,
    imageDataUri: 'data:image/jpeg;base64,AAAA',
    profile: 'daeva',
    interactive: false,
    expiresAtMs: EXPIRY,
    ...overrides,
  } as ServerMessage;
}

describe('captcha reducer', () => {
  it('shows a captcha on appeared and notifies once', () => {
    const first = reduceServerMessage(
      initialCaptchaScreenState(),
      appeared(),
      Date.now(),
    );
    expect(first.state.captcha?.frameId).toBe(31);
    expect(first.notifyCaptcha?.sessionId).toBe(4);
    expect(first.state.notifiedSessionIds).toEqual([4]);

    // Same session appearing again (e.g. duplicate frame) never re-notifies.
    const second = reduceServerMessage(
      first.state,
      appeared({ frameId: 32 }),
      Date.now(),
    );
    expect(second.notifyCaptcha).toBeNull();
    expect(second.state.captcha?.frameId).toBe(32);
  });

  it('updated replaces image/frame but keeps the original expiry', () => {
    const first = reduceServerMessage(
      initialCaptchaScreenState(),
      appeared(),
      Date.now(),
    );
    const second = reduceServerMessage(
      first.state,
      appeared({ event: 'updated', frameId: 44, imageDataUri: 'data:image/jpeg;base64,BBBB' }),
      Date.now(),
    );
    expect(second.state.captcha?.frameId).toBe(44);
    expect(second.state.captcha?.imageDataUri).toContain('BBBB');
    expect(second.state.captcha?.expiresAtMs).toBe(EXPIRY);
    expect(second.notifyCaptcha).toBeNull();
  });

  it('gone clears only the matching session', () => {
    const shown = reduceServerMessage(
      initialCaptchaScreenState(),
      appeared(),
      Date.now(),
    ).state;
    const otherGone: ServerMessage = {
      type: 'captcha',
      event: 'gone',
      sessionId: 99,
      interactive: false,
    };
    expect(reduceServerMessage(shown, otherGone, Date.now()).state.captcha).not.toBeNull();

    const gone: ServerMessage = {
      type: 'captcha',
      event: 'gone',
      sessionId: 4,
      interactive: false,
    };
    expect(reduceServerMessage(shown, gone, Date.now()).state.captcha).toBeNull();
  });

  it('uses the supplied original expiry when reconnecting to an existing captcha', () => {
    // Fresh screen state (as after reconnect): the server re-sends the
    // current captcha with its original expiry.
    const reconnected = reduceServerMessage(
      initialCaptchaScreenState(),
      appeared({ sessionId: 4, expiresAtMs: EXPIRY }),
      EXPIRY - 30_000,
    );
    expect(remainingMs(reconnected.state.captcha, EXPIRY - 30_000)).toBe(30_000);
    expect(isExpired(reconnected.state.captcha, EXPIRY)).toBe(true);
    expect(isExpired(reconnected.state.captcha, EXPIRY - 1)).toBe(false);
  });

  it('an updated event without a current captcha shows it without notifying', () => {
    const outcome = reduceServerMessage(
      initialCaptchaScreenState(),
      appeared({ event: 'updated' }),
      Date.now(),
    );
    expect(outcome.state.captcha).not.toBeNull();
    expect(outcome.notifyCaptcha).toBeNull();
  });

  it('waiting clears the captcha and state toggles interactive', () => {
    const shown = reduceServerMessage(
      initialCaptchaScreenState(),
      appeared(),
      Date.now(),
    ).state;
    const withState = reduceServerMessage(
      shown,
      { type: 'state', interactive: true },
      Date.now(),
    ).state;
    expect(withState.captcha?.interactive).toBe(true);

    const waiting = reduceServerMessage(
      withState,
      { type: 'waiting', interactive: false },
      Date.now(),
    ).state;
    expect(waiting.captcha).toBeNull();
  });

  it('records the last result status', () => {
    const outcome = reduceServerMessage(
      initialCaptchaScreenState(),
      { type: 'result', status: 'stale' },
      123,
    );
    expect(outcome.state.lastResult).toEqual({ status: 'stale', atMs: 123 });
  });
});
