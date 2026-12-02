import {
  MAX_RECONNECT_ATTEMPTS,
  PcConnection,
  RECONNECT_MAX_MS,
  reconnectDelayMs,
  WebSocketLike,
} from '../src/net/connection';
import { ServerMessage } from '../src/protocol/types';

class FakeWebSocket implements WebSocketLike {
  static instances: FakeWebSocket[] = [];

  readyState = 0;
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onclose: ((event: { code?: number; reason?: string }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
  }

  // Test helpers
  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }

  message(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  rawMessage(data: string): void {
    this.onmessage?.({ data });
  }

  closeFromServer(): void {
    this.readyState = 3;
    this.onclose?.({});
  }
}

interface Harness {
  connection: PcConnection;
  statuses: string[];
  messages: ServerMessage[];
  protocolErrors: Error[];
  socket: () => FakeWebSocket;
}

function makeHarness(authKind: 'pair' | 'token' = 'token'): Harness {
  FakeWebSocket.instances = [];
  const statuses: string[] = [];
  const messages: ServerMessage[] = [];
  const protocolErrors: Error[] = [];
  const connection = new PcConnection({
    url: 'ws://192.168.1.20:8765/mobile',
    auth:
      authKind === 'pair'
        ? {
            kind: 'pair',
            pcId: 'stable-id',
            deviceId: 'dev-1',
            deviceName: 'iPhone',
            pairingToken: 'secret-pairing-token',
          }
        : {
            kind: 'token',
            pcId: 'stable-id',
            deviceId: 'dev-1',
            token: 'auth-token-123',
          },
    handlers: {
      onStatus: status => statuses.push(status),
      onMessage: message => messages.push(message),
      onProtocolError: error => protocolErrors.push(error),
    },
    createSocket: url => new FakeWebSocket(url),
    random: () => 0,
  });
  return {
    connection,
    statuses,
    messages,
    protocolErrors,
    socket: () => FakeWebSocket.instances[FakeWebSocket.instances.length - 1],
  };
}

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('PcConnection handshake', () => {
  it('sends the pair message first when pairing', () => {
    const h = makeHarness('pair');
    h.connection.start();
    h.socket().open();
    expect(JSON.parse(h.socket().sent[0])).toEqual({
      type: 'pair',
      v: 1,
      pc_id: 'stable-id',
      device_id: 'dev-1',
      device_name: 'iPhone',
      pairing_token: 'secret-pairing-token',
    });
    h.socket().message({
      type: 'paired',
      v: 1,
      pc_id: 'stable-id',
      name: 'PC-NAME',
      auth_token: 'new-token',
      interactive: false,
    });
    expect(h.messages[0]).toMatchObject({ type: 'paired' });
    expect(h.statuses).toContain('ready');
    h.connection.stop();
  });

  it('sends the auth message first when reconnecting as a paired device', () => {
    const h = makeHarness('token');
    h.connection.start();
    h.socket().open();
    expect(JSON.parse(h.socket().sent[0])).toEqual({
      type: 'auth',
      v: 1,
      pc_id: 'stable-id',
      device_id: 'dev-1',
      token: 'auth-token-123',
    });
    h.socket().message({
      type: 'ready',
      v: 1,
      pc_id: 'stable-id',
      name: 'PC-NAME',
      interactive: false,
    });
    expect(h.statuses[h.statuses.length - 1]).toBe('ready');
    h.connection.stop();
  });

  it('does not forward messages before the handshake completes', () => {
    const h = makeHarness();
    h.connection.start();
    h.socket().open();
    h.socket().message({ type: 'waiting', interactive: false });
    expect(h.messages).toHaveLength(0);
    expect(h.protocolErrors.length).toBeGreaterThan(0);
    h.connection.stop();
  });

  it('stops without reconnect loops on unauthorized', () => {
    const h = makeHarness();
    h.connection.start();
    h.socket().open();
    h.socket().message({ type: 'error', status: 'unauthorized' });
    expect(h.statuses[h.statuses.length - 1]).toBe('unauthorized');
    const socketsBefore = FakeWebSocket.instances.length;
    jest.advanceTimersByTime(120_000);
    expect(FakeWebSocket.instances.length).toBe(socketsBefore);
  });

  it('stops on pairing_failed so the user can rescan', () => {
    const h = makeHarness('pair');
    h.connection.start();
    h.socket().open();
    h.socket().message({ type: 'error', status: 'pairing_failed' });
    expect(h.statuses[h.statuses.length - 1]).toBe('pairing_failed');
    const socketsBefore = FakeWebSocket.instances.length;
    jest.advanceTimersByTime(120_000);
    expect(FakeWebSocket.instances.length).toBe(socketsBefore);
  });
});

describe('PcConnection reconnect behavior', () => {
  it('reconnects with bounded exponential backoff after a drop', () => {
    const h = makeHarness();
    h.connection.start();
    h.socket().open();
    h.socket().message({
      type: 'ready',
      v: 1,
      pc_id: 'stable-id',
      name: 'PC',
      interactive: false,
    });

    h.socket().closeFromServer();
    expect(h.statuses[h.statuses.length - 1]).toBe('reconnecting');

    const socketsBefore = FakeWebSocket.instances.length;
    jest.advanceTimersByTime(1000); // attempt 0 -> 1s
    expect(FakeWebSocket.instances.length).toBe(socketsBefore + 1);

    h.socket().closeFromServer();
    jest.advanceTimersByTime(1999);
    expect(FakeWebSocket.instances.length).toBe(socketsBefore + 1);
    jest.advanceTimersByTime(1); // attempt 1 -> 2s
    expect(FakeWebSocket.instances.length).toBe(socketsBefore + 2);
    h.connection.stop();
  });

  it('keeps backoff under the maximum delay', () => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      expect(reconnectDelayMs(attempt, () => 0.999)).toBeLessThanOrEqual(
        RECONNECT_MAX_MS + 1000,
      );
    }
    expect(reconnectDelayMs(0, () => 0)).toBe(1000);
    expect(reconnectDelayMs(1, () => 0)).toBe(2000);
  });

  it('goes offline after exhausting reconnect attempts', () => {
    const h = makeHarness();
    h.connection.start();
    for (let i = 0; i <= MAX_RECONNECT_ATTEMPTS; i += 1) {
      h.socket().closeFromServer();
      jest.advanceTimersByTime(120_000);
    }
    expect(h.statuses[h.statuses.length - 1]).toBe('offline');
    const socketsBefore = FakeWebSocket.instances.length;
    jest.advanceTimersByTime(600_000);
    expect(FakeWebSocket.instances.length).toBe(socketsBefore);
    h.connection.stop();
  });

  it('retries immediately when the user restarts an offline connection', () => {
    const h = makeHarness();
    h.connection.start();
    for (let i = 0; i <= MAX_RECONNECT_ATTEMPTS; i += 1) {
      h.socket().closeFromServer();
      jest.advanceTimersByTime(120_000);
    }
    expect(h.connection.getStatus()).toBe('offline');
    const socketsBefore = FakeWebSocket.instances.length;

    h.connection.start();
    expect(FakeWebSocket.instances.length).toBe(socketsBefore + 1);
    expect(h.connection.getStatus()).toBe('connecting');
    h.socket().open();
    h.socket().message({
      type: 'ready',
      pc_id: 'stable-id',
      name: 'PC',
      interactive: false,
    });
    expect(h.connection.getStatus()).toBe('ready');
    h.connection.stop();
  });

  it('stop() tears down socket and timers with no further activity', () => {
    const h = makeHarness();
    h.connection.start();
    const firstSocket = h.socket();
    h.connection.stop();
    expect(firstSocket.closed).toBe(true);
    expect(firstSocket.onclose).toBeNull();
    const socketsBefore = FakeWebSocket.instances.length;
    jest.advanceTimersByTime(600_000);
    expect(FakeWebSocket.instances.length).toBe(socketsBefore);
    expect(h.statuses[h.statuses.length - 1]).toBe('idle');
  });

  it('stop() while a reconnect is pending cancels the retry', () => {
    const h = makeHarness();
    h.connection.start();
    h.socket().closeFromServer();
    expect(h.statuses[h.statuses.length - 1]).toBe('reconnecting');
    h.connection.stop();
    const socketsBefore = FakeWebSocket.instances.length;
    jest.advanceTimersByTime(600_000);
    expect(FakeWebSocket.instances.length).toBe(socketsBefore);
    expect(h.statuses[h.statuses.length - 1]).toBe('idle');
  });
});

describe('PcConnection command gating', () => {
  it('only sends commands while connected and ready', () => {
    const h = makeHarness();
    const command = { type: 'answer' as const, frame_id: 1, answer: 'abc' };

    expect(h.connection.sendCommand(command)).toBe(false);

    h.connection.start();
    expect(h.connection.sendCommand(command)).toBe(false);

    h.socket().open();
    expect(h.connection.sendCommand(command)).toBe(false);

    h.socket().message({
      type: 'ready',
      v: 1,
      pc_id: 'stable-id',
      name: 'PC',
      interactive: true,
    });
    expect(h.connection.sendCommand(command)).toBe(true);
    expect(JSON.parse(h.socket().sent[h.socket().sent.length - 1])).toEqual(
      command,
    );

    h.socket().closeFromServer();
    expect(h.connection.sendCommand(command)).toBe(false);
    h.connection.stop();
  });
});

describe('PcConnection protocol robustness', () => {
  it('drops oversized frames without crashing the connection', () => {
    const h = makeHarness();
    h.connection.start();
    h.socket().open();
    h.socket().message({
      type: 'ready',
      v: 1,
      pc_id: 'stable-id',
      name: 'PC',
      interactive: false,
    });
    h.socket().rawMessage('x'.repeat(5_000_000));
    expect(h.protocolErrors.length).toBeGreaterThan(0);
    expect(h.connection.getStatus()).toBe('ready');
    h.connection.stop();
  });

  it('ignores non-string frames', () => {
    const h = makeHarness();
    h.connection.start();
    h.socket().open();
    h.socket().message({
      type: 'ready',
      v: 1,
      pc_id: 'stable-id',
      name: 'PC',
      interactive: false,
    });
    h.socket().onmessage?.({ data: new ArrayBuffer(8) });
    expect(h.messages.filter(m => m.type === 'captcha')).toHaveLength(0);
    h.connection.stop();
  });
});
