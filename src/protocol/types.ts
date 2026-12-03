import { PicturePoint } from './pointer';

export interface PairingQrPayload {
  v: 1;
  kind: 'neha-captcha-pair';
  url: string;
  pc_id: string;
  name: string;
  pairing_token: string;
  /** Unix seconds */
  expires_at: number;
}

export type QrErrorReason =
  | 'invalid_json'
  | 'invalid_shape'
  | 'unsupported_version'
  | 'wrong_kind'
  | 'invalid_url'
  | 'insecure_scheme'
  | 'public_host'
  | 'missing_field'
  | 'expired';

export class QrValidationError extends Error {
  readonly reason: QrErrorReason;

  constructor(reason: QrErrorReason, detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason);
    this.name = 'QrValidationError';
    this.reason = reason;
  }
}

export type ResultStatus =
  | 'sent'
  | 'stale'
  | 'stream_off'
  | 'focus_mode'
  | 'macro_off'
  | 'push_off'
  | 'push_failed'
  | 'needs_admin'
  | 'no_window'
  | 'not_focused'
  | 'invalid'
  | 'error';

/**
 * The PC's macro pause key as it last left it. `none` means no key is set.
 * The PC cannot read the macro tool, so running/paused only counts presses.
 */
export type MacroState = 'none' | 'running' | 'paused';

/** Settings of the PC that the phone mirrors. */
export interface PcSettings {
  interactive: boolean;
  macro: MacroState;
  /** The ntfy server the PC publishes alerts to; null while they are off. */
  pushServer: string | null;
}

export type LiveKey = 'backspace' | 'enter' | 'tab' | 'esc';

export type CaptchaEvent = 'appeared' | 'updated' | 'gone';

export interface CaptchaPayload {
  sessionId: number;
  frameId: number;
  width: number;
  height: number;
  profile: string | null;
  interactive: boolean;
  /** Unix milliseconds; first appearance + 120000 */
  expiresAtMs: number;
  /** data:image/jpeg;base64,... */
  imageDataUri: string;
  /** The PC's pointer when it is over the captcha; the picture leaves it out. */
  pointer: PicturePoint | null;
}

export type ServerMessage =
  | {
      type: 'paired';
      pcId: string;
      name: string;
      authToken: string;
      interactive: boolean;
    }
  | ({
      type: 'ready';
      pcId: string;
      name: string;
      /** This phone's ntfy topic on that PC; null until alerts are turned on. */
      pushTopic: string | null;
    } & PcSettings)
  | { type: 'waiting'; interactive: boolean }
  | ({ type: 'state' } & PcSettings)
  | { type: 'push'; topic: string | null }
  | ({ type: 'captcha'; event: 'appeared' | 'updated' } & CaptchaPayload)
  | {
      type: 'captcha';
      event: 'gone';
      sessionId: number;
      interactive: boolean;
    }
  | { type: 'result'; status: ResultStatus }
  | { type: 'unauthorized' }
  | { type: 'error'; status: string };

export interface NormalizedPoint {
  x: number;
  y: number;
  /** Milliseconds since the gesture began; the desktop paces a drag by it. */
  t?: number;
}

export type ClientCommand =
  | { type: 'click'; frame_id: number; x: number; y: number }
  | { type: 'drag'; frame_id: number; points: NormalizedPoint[] }
  /** Clicks the captcha's answer field on the PC, so typing lands there. */
  | { type: 'focus_input'; frame_id: number }
  /** Clicks the captcha's Confirm button on the PC, which the picture leaves out. */
  | { type: 'confirm'; frame_id: number }
  | { type: 'text'; frame_id: number; text: string }
  | { type: 'key'; frame_id: number; key: LiveKey }
  | { type: 'macro_toggle' }
  | { type: 'push_register' }
  | { type: 'push_unregister' }
  | { type: 'push_test' };

export interface SavedPc {
  pcId: string;
  name: string;
  url: string;
  deviceId: string;
  interactive: boolean;
  /** Unix milliseconds */
  pairedAt: number;
}
