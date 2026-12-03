import {
  CaptchaEvent,
  MacroState,
  PcSettings,
  ResultStatus,
  ServerMessage,
} from './types';
import { parsePointer } from './pointer';

/** Hard cap on one JSON text frame; anything larger is dropped. */
export const MAX_MESSAGE_CHARS = 4_000_000;
/** ~2 MB JPEG ceiling expressed in base64 characters. */
export const MAX_IMAGE_BASE64_CHARS = 2_800_000;

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const RESULT_STATUSES: readonly ResultStatus[] = [
  'sent',
  'stale',
  'stream_off',
  'focus_mode',
  'macro_off',
  'push_off',
  'push_failed',
  'needs_admin',
  'no_window',
  'not_focused',
  'invalid',
  'error',
];
const CAPTCHA_EVENTS: readonly CaptchaEvent[] = ['appeared', 'updated', 'gone'];
const MACRO_STATES: readonly MacroState[] = ['none', 'running', 'paused'];
const PUSH_TOPIC_RE = /^[-_A-Za-z0-9]{1,64}$/;

export class MessageValidationError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = 'MessageValidationError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireBool(obj: Record<string, unknown>, field: string): boolean {
  const value = obj[field];
  if (typeof value !== 'boolean') {
    throw new MessageValidationError(`field ${field} must be boolean`);
  }
  return value;
}

function requireNonEmptyString(
  obj: Record<string, unknown>,
  field: string,
  max = 256,
): string {
  const value = obj[field];
  if (typeof value !== 'string' || value.length === 0 || value.length > max) {
    throw new MessageValidationError(`field ${field} must be a non-empty string`);
  }
  return value;
}

function requirePositiveInt(
  obj: Record<string, unknown>,
  field: string,
): number {
  const value = obj[field];
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new MessageValidationError(`field ${field} must be a positive integer`);
  }
  return value;
}

/** Null for an absent field, so a desktop from before the field existed still parses. */
function optionalString(
  obj: Record<string, unknown>,
  field: string,
  max = 256,
): string | null {
  const value = obj[field];
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string' || value.length === 0 || value.length > max) {
    throw new MessageValidationError(`field ${field} must be a string or null`);
  }
  return value;
}

function parseTopic(obj: Record<string, unknown>, field: string): string | null {
  const topic = optionalString(obj, field, 64);
  if (topic !== null && !PUSH_TOPIC_RE.test(topic)) {
    throw new MessageValidationError(`field ${field} is not a topic`);
  }
  return topic;
}

function parseSettings(obj: Record<string, unknown>): PcSettings {
  const macro = obj.macro === undefined ? 'none' : obj.macro;
  if (
    typeof macro !== 'string' ||
    !MACRO_STATES.includes(macro as MacroState)
  ) {
    throw new MessageValidationError('macro state invalid');
  }
  const pushServer = optionalString(obj, 'push_server');
  if (pushServer !== null && !/^https?:\/\/[^\s/?#@]+$/.test(pushServer)) {
    throw new MessageValidationError('push_server is not a server address');
  }
  return {
    interactive: requireBool(obj, 'interactive'),
    macro: macro as MacroState,
    pushServer,
  };
}

function parseImage(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > MAX_IMAGE_BASE64_CHARS
  ) {
    throw new MessageValidationError('image size out of bounds');
  }
  if (value.length % 4 !== 0 || !BASE64_RE.test(value)) {
    throw new MessageValidationError('image is not valid base64');
  }
  return `data:image/jpeg;base64,${value}`;
}

function parseCaptcha(obj: Record<string, unknown>): ServerMessage {
  const event = obj.event;
  if (
    typeof event !== 'string' ||
    !CAPTCHA_EVENTS.includes(event as CaptchaEvent)
  ) {
    throw new MessageValidationError('captcha event invalid');
  }
  const sessionId = requirePositiveInt(obj, 'session_id');
  const interactive = obj.interactive === undefined ? false : requireBool(obj, 'interactive');

  if (event === 'gone') {
    return { type: 'captcha', event: 'gone', sessionId, interactive };
  }

  const expiresAtMs = obj.expires_at;
  if (
    typeof expiresAtMs !== 'number' ||
    !Number.isFinite(expiresAtMs) ||
    expiresAtMs <= 0
  ) {
    throw new MessageValidationError('expires_at must be unix ms');
  }

  let profile: string | null = null;
  if (typeof obj.profile === 'string' && obj.profile.length <= 128) {
    profile = obj.profile;
  }

  return {
    type: 'captcha',
    event: event as 'appeared' | 'updated',
    sessionId,
    frameId: requirePositiveInt(obj, 'frame_id'),
    width: requirePositiveInt(obj, 'width'),
    height: requirePositiveInt(obj, 'height'),
    profile,
    interactive,
    expiresAtMs,
    imageDataUri: parseImage(obj.image),
    pointer: parsePointer(obj.pointer),
  };
}

function parseResult(obj: Record<string, unknown>): ServerMessage {
  const status = obj.status;
  if (
    typeof status !== 'string' ||
    !RESULT_STATUSES.includes(status as ResultStatus)
  ) {
    throw new MessageValidationError('result status invalid');
  }
  return { type: 'result', status: status as ResultStatus };
}

function parseErrorMessage(obj: Record<string, unknown>): ServerMessage {
  const status = typeof obj.status === 'string' ? obj.status : 'error';
  if (status === 'unauthorized') {
    return { type: 'unauthorized' };
  }
  return { type: 'error', status };
}

/**
 * Parse one JSON text frame from the desktop worker.
 * Throws MessageValidationError on any contract violation.
 */
export function parseServerMessage(raw: string): ServerMessage {
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new MessageValidationError('empty message');
  }
  if (raw.length > MAX_MESSAGE_CHARS) {
    throw new MessageValidationError('message too large');
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new MessageValidationError('invalid json');
  }
  if (!isRecord(data)) {
    throw new MessageValidationError('message must be an object');
  }

  switch (data.type) {
    case 'paired':
      return {
        type: 'paired',
        pcId: requireNonEmptyString(data, 'pc_id'),
        name: requireNonEmptyString(data, 'name'),
        authToken: requireNonEmptyString(data, 'auth_token', 512),
        interactive: requireBool(data, 'interactive'),
      };
    case 'ready':
      return {
        type: 'ready',
        pcId: requireNonEmptyString(data, 'pc_id'),
        name: requireNonEmptyString(data, 'name'),
        pushTopic: parseTopic(data, 'push_topic'),
        ...parseSettings(data),
      };
    case 'waiting':
      return { type: 'waiting', interactive: requireBool(data, 'interactive') };
    case 'state':
      return { type: 'state', ...parseSettings(data) };
    case 'push':
      return { type: 'push', topic: parseTopic(data, 'topic') };
    case 'captcha':
      return parseCaptcha(data);
    case 'result':
      return parseResult(data);
    case 'error':
      return parseErrorMessage(data);
    case 'unauthorized':
      return { type: 'unauthorized' };
    default:
      throw new MessageValidationError(
        `unknown message type ${String(data.type)}`,
      );
  }
}
