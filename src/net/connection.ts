import {
  MessageValidationError,
  parseServerMessage,
} from '../protocol/messages';
import { ClientCommand, ServerMessage } from '../protocol/types';

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'handshake'
  | 'ready'
  | 'reconnecting'
  | 'offline'
  | 'unauthorized'
  | 'pairing_failed'
  | 'error';

export interface StatusDetail {
  attempt?: number;
  retryDelayMs?: number;
  message?: string;
}

export type AuthSpec =
  | {
      kind: 'pair';
      pcId: string;
      deviceId: string;
      deviceName: string;
      pairingToken: string;
    }
  | { kind: 'token'; pcId: string; deviceId: string; token: string };

export interface WebSocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onclose: ((event: { code?: number; reason?: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
}

export interface TimerApi {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

export interface ConnectionHandlers {
  onStatus(status: ConnectionStatus, detail?: StatusDetail): void;
  onMessage(message: ServerMessage): void;
  onProtocolError?(error: MessageValidationError): void;
}

export interface ConnectionOptions {
  url: string;
  auth: AuthSpec;
  handlers: ConnectionHandlers;
  createSocket?: (url: string) => WebSocketLike;
  timers?: TimerApi;
  /** Injectable jitter source in [0,1); defaults to Math.random. */
  random?: () => number;
}

export const RECONNECT_BASE_MS = 1000;
export const RECONNECT_MAX_MS = 15000;
/** Give up (go offline) after this many consecutive failed attempts. */
export const MAX_RECONNECT_ATTEMPTS = 30;

/** Bounded exponential backoff with jitter. */
export function reconnectDelayMs(
  attempt: number,
  random: () => number = Math.random,
): number {
  const capped = Math.min(
    RECONNECT_BASE_MS * 2 ** attempt,
    RECONNECT_MAX_MS,
  );
  return Math.round(capped + random() * RECONNECT_BASE_MS);
}

function defaultCreateSocket(url: string): WebSocketLike {
  return new WebSocket(url) as unknown as WebSocketLike;
}

const defaultTimers: TimerApi = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Maintains one WebSocket to a paired PC: handshake (pair or auth), then
 * forwards validated server messages. Reconnects with bounded exponential
 * backoff until stopped. Cleans up sockets and timers on stop().
 */
export class PcConnection {
  private readonly options: ConnectionOptions;
  private readonly timers: TimerApi;
  private readonly random: () => number;
  private socket: WebSocketLike | null = null;
  private reconnectTimer: unknown = null;
  private stopped = true;
  private attempt = 0;
  private status: ConnectionStatus = 'idle';

  constructor(options: ConnectionOptions) {
    this.options = options;
    this.timers = options.timers ?? defaultTimers;
    this.random = options.random ?? Math.random;
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  start(): void {
    if (!this.stopped && this.status !== 'offline') {
      return;
    }
    this.stopped = false;
    this.attempt = 0;
    this.connect();
  }

  /** Tear down socket and timers; no further callbacks or reconnects. */
  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer !== null) {
      this.timers.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.teardownSocket();
    this.setStatus('idle');
  }

  /** Returns false when not connected/ready, so callers can block UI. */
  sendCommand(command: ClientCommand): boolean {
    if (
      this.stopped ||
      this.status !== 'ready' ||
      !this.socket ||
      this.socket.readyState !== 1
    ) {
      return false;
    }
    this.socket.send(JSON.stringify(command));
    return true;
  }

  private setStatus(status: ConnectionStatus, detail?: StatusDetail): void {
    if (this.stopped && status !== 'idle') {
      return;
    }
    this.status = status;
    this.options.handlers.onStatus(status, detail);
  }

  private buildHandshake(): Record<string, unknown> {
    const auth = this.options.auth;
    if (auth.kind === 'pair') {
      return {
        type: 'pair',
        v: 1,
        pc_id: auth.pcId,
        device_id: auth.deviceId,
        device_name: auth.deviceName,
        pairing_token: auth.pairingToken,
      };
    }
    return {
      type: 'auth',
      v: 1,
      pc_id: auth.pcId,
      device_id: auth.deviceId,
      token: auth.token,
    };
  }

  private connect(): void {
    if (this.stopped) {
      return;
    }
    this.setStatus(this.attempt === 0 ? 'connecting' : 'reconnecting', {
      attempt: this.attempt,
    });

    const create = this.options.createSocket ?? defaultCreateSocket;
    let socket: WebSocketLike;
    try {
      socket = create(this.options.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;

    socket.onopen = () => {
      if (this.stopped || this.socket !== socket) {
        return;
      }
      this.setStatus('handshake');
      socket.send(JSON.stringify(this.buildHandshake()));
    };

    socket.onmessage = event => {
      if (this.stopped || this.socket !== socket) {
        return;
      }
      this.handleFrame(event.data);
    };

    socket.onerror = () => {
      // onclose follows and drives reconnect; nothing to do here.
    };

    socket.onclose = () => {
      if (this.stopped || this.socket !== socket) {
        return;
      }
      this.socket = null;
      this.scheduleReconnect();
    };
  }

  private handleFrame(data: unknown): void {
    if (typeof data !== 'string') {
      return;
    }
    let message: ServerMessage;
    try {
      message = parseServerMessage(data);
    } catch (error) {
      if (error instanceof MessageValidationError) {
        this.options.handlers.onProtocolError?.(error);
      }
      return;
    }

    const inHandshake = this.status !== 'ready';

    if (message.type === 'unauthorized') {
      // Pairing needs renewal; do not retry in a tight loop.
      this.stopped = true;
      if (this.reconnectTimer !== null) {
        this.timers.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.teardownSocket();
      this.status = 'unauthorized';
      this.options.handlers.onStatus('unauthorized');
      return;
    }

    if (message.type === 'error') {
      if (message.status === 'pairing_failed') {
        this.stopped = true;
        this.teardownSocket();
        this.status = 'pairing_failed';
        this.options.handlers.onStatus('pairing_failed');
        return;
      }
      if (inHandshake) {
        this.stopped = true;
        this.teardownSocket();
        this.status = 'error';
        this.options.handlers.onStatus('error', { message: message.status });
        return;
      }
      this.options.handlers.onMessage(message);
      return;
    }

    if (message.type === 'paired' || message.type === 'ready') {
      this.attempt = 0;
      this.setStatus('ready');
      this.options.handlers.onMessage(message);
      return;
    }

    if (inHandshake) {
      // Waiting/captcha before handshake completes is a contract violation.
      this.options.handlers.onProtocolError?.(
        new MessageValidationError('message before handshake completed'),
      );
      return;
    }

    this.options.handlers.onMessage(message);
  }

  private scheduleReconnect(): void {
    if (this.stopped) {
      return;
    }
    if (this.attempt >= MAX_RECONNECT_ATTEMPTS) {
      this.setStatus('offline');
      return;
    }
    const delayMs = reconnectDelayMs(this.attempt, this.random);
    this.setStatus('reconnecting', { attempt: this.attempt, retryDelayMs: delayMs });
    this.reconnectTimer = this.timers.setTimeout(() => {
      this.reconnectTimer = null;
      this.attempt += 1;
      this.connect();
    }, delayMs);
  }

  private teardownSocket(): void {
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      try {
        socket.close();
      } catch {
        // already closed
      }
    }
  }
}
