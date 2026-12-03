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
  | 'invalid'
  | 'error';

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
}

export type ServerMessage =
  | {
      type: 'paired';
      pcId: string;
      name: string;
      authToken: string;
      interactive: boolean;
    }
  | { type: 'ready'; pcId: string; name: string; interactive: boolean }
  | { type: 'waiting'; interactive: boolean }
  | { type: 'state'; interactive: boolean }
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
  | { type: 'answer'; frame_id: number; answer: string }
  | { type: 'click'; frame_id: number; x: number; y: number }
  | { type: 'drag'; frame_id: number; points: NormalizedPoint[] };

export interface SavedPc {
  pcId: string;
  name: string;
  url: string;
  deviceId: string;
  interactive: boolean;
  /** Unix milliseconds */
  pairedAt: number;
}
