import { PicturePoint } from '../protocol/pointer';
import { MacroState, ServerMessage } from '../protocol/types';

export interface ActiveCaptcha {
  sessionId: number;
  frameId: number;
  width: number;
  height: number;
  imageDataUri: string;
  /** Unix milliseconds from the server; the only countdown source. */
  expiresAtMs: number;
  interactive: boolean;
  profile: string | null;
  /** The PC's pointer over the captcha as of this picture; null when it is elsewhere. */
  pointer: PicturePoint | null;
}

export interface CaptchaScreenState {
  captcha: ActiveCaptcha | null;
  /** Sessions already notified; bounded so memory stays flat. */
  notifiedSessionIds: number[];
  lastResult: { status: string; atMs: number } | null;
  /** Last known interactive flag from waiting/state messages. */
  streamInteractive: boolean;
  macro: MacroState;
  /** The ntfy server the PC alerts through; null while its remote alerts are off. */
  pushServer: string | null;
  /** This phone's ntfy topic on the PC; null while alerts are off for this phone. */
  pushTopic: string | null;
}

export interface ReduceOutcome {
  state: CaptchaScreenState;
  /** Non-null when a local notification should fire for this captcha. */
  notifyCaptcha: ActiveCaptcha | null;
}

const MAX_NOTIFIED_SESSIONS = 8;

export function initialCaptchaScreenState(): CaptchaScreenState {
  return {
    captcha: null,
    notifiedSessionIds: [],
    lastResult: null,
    streamInteractive: false,
    macro: 'none',
    pushServer: null,
    pushTopic: null,
  };
}

function rememberNotified(ids: number[], sessionId: number): number[] {
  const next = ids.includes(sessionId) ? ids : [...ids, sessionId];
  return next.slice(-MAX_NOTIFIED_SESSIONS);
}

function wasNotified(ids: number[], sessionId: number): boolean {
  return ids.includes(sessionId);
}

/**
 * Pure reduction of server messages into screen state.
 * - `appeared` for a new session shows the captcha and notifies once.
 * - `updated` (or a repeated `appeared` for the same session) replaces the
 *   image/frame but keeps the original expiry and never re-notifies.
 * - `gone` clears the captcha.
 */
export function reduceServerMessage(
  state: CaptchaScreenState,
  message: ServerMessage,
  atMs: number,
): ReduceOutcome {
  switch (message.type) {
    case 'ready':
      return {
        state: {
          ...state,
          streamInteractive: message.interactive,
          macro: message.macro,
          pushServer: message.pushServer,
          pushTopic: message.pushTopic,
        },
        notifyCaptcha: null,
      };
    case 'push':
      return {
        state: { ...state, pushTopic: message.topic },
        notifyCaptcha: null,
      };
    case 'waiting':
      return {
        state: {
          ...state,
          captcha: null,
          streamInteractive: message.interactive,
        },
        notifyCaptcha: null,
      };
    case 'state':
      return {
        state: {
          ...state,
          streamInteractive: message.interactive,
          macro: message.macro,
          pushServer: message.pushServer,
          captcha: state.captcha
            ? { ...state.captcha, interactive: message.interactive }
            : null,
        },
        notifyCaptcha: null,
      };
    case 'captcha': {
      if (message.event === 'gone') {
        if (state.captcha && state.captcha.sessionId === message.sessionId) {
          return {
            state: { ...state, captcha: null },
            notifyCaptcha: null,
          };
        }
        return { state, notifyCaptcha: null };
      }

      const next: ActiveCaptcha = {
        sessionId: message.sessionId,
        frameId: message.frameId,
        width: message.width,
        height: message.height,
        imageDataUri: message.imageDataUri,
        expiresAtMs: message.expiresAtMs,
        interactive: message.interactive,
        profile: message.profile,
        pointer: message.pointer,
      };

      const isSameSession =
        state.captcha !== null &&
        state.captcha.sessionId === message.sessionId;

      if (message.event === 'updated' || isSameSession) {
        // Replace frame/image, keep the countdown source untouched.
        return {
          state: { ...state, captcha: next },
          notifyCaptcha: null,
        };
      }

      const alreadyNotified = wasNotified(
        state.notifiedSessionIds,
        message.sessionId,
      );
      return {
        state: {
          ...state,
          captcha: next,
          // What the PC said about the previous captcha does not describe this one.
          lastResult: null,
          notifiedSessionIds: rememberNotified(
            state.notifiedSessionIds,
            message.sessionId,
          ),
        },
        notifyCaptcha: alreadyNotified ? null : next,
      };
    }
    case 'result':
      return {
        state: {
          ...state,
          lastResult: { status: message.status, atMs },
        },
        notifyCaptcha: null,
      };
    default:
      return { state, notifyCaptcha: null };
  }
}

export function remainingMs(
  captcha: ActiveCaptcha | null,
  nowMs: number,
): number {
  if (!captcha) {
    return 0;
  }
  return Math.max(0, captcha.expiresAtMs - nowMs);
}

export function isExpired(captcha: ActiveCaptcha | null, nowMs: number): boolean {
  return captcha !== null && nowMs >= captcha.expiresAtMs;
}
