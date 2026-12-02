import { parsePairingQr, isAllowedLocalHost } from '../src/protocol/qr';
import { QrValidationError } from '../src/protocol/types';

const NOW = 1_790_000_000;

function validQr(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    v: 1,
    kind: 'neha-captcha-pair',
    url: 'ws://192.168.1.20:8765/mobile',
    pc_id: 'stable-id',
    name: 'PC-NAME',
    pairing_token: 'random-token',
    expires_at: NOW + 600,
    ...overrides,
  });
}

function expectReason(raw: string, reason: string, now: number = NOW) {
  try {
    parsePairingQr(raw, now);
    throw new Error(`expected QrValidationError ${reason}`);
  } catch (error) {
    expect(error).toBeInstanceOf(QrValidationError);
    expect((error as QrValidationError).reason).toBe(reason);
  }
}

describe('parsePairingQr', () => {
  it('accepts a valid QR payload', () => {
    const qr = parsePairingQr(validQr(), NOW);
    expect(qr.pc_id).toBe('stable-id');
    expect(qr.name).toBe('PC-NAME');
    expect(qr.url).toBe('ws://192.168.1.20:8765/mobile');
    expect(qr.pairing_token).toBe('random-token');
    expect(qr.expires_at).toBe(NOW + 600);
  });

  it('accepts localhost, .local and RFC1918 hosts', () => {
    for (const host of [
      'localhost',
      'my-pc.local',
      '127.0.0.1',
      '10.0.0.5',
      '172.16.3.4',
      '172.31.255.255',
      '192.168.0.1',
      '169.254.1.1',
      '[::1]',
    ]) {
      const qr = parsePairingQr(
        validQr({ url: `ws://${host}:8765/mobile` }),
        NOW,
      );
      expect(qr.url).toContain(host.replace('[', '').replace(']', ''));
    }
  });

  it('rejects invalid JSON', () => {
    expectReason('{not json', 'invalid_json');
  });

  it('rejects non-object payloads', () => {
    expectReason('"hello"', 'invalid_shape');
    expectReason('[1,2]', 'invalid_shape');
  });

  it('rejects wrong kind', () => {
    expectReason(validQr({ kind: 'other' }), 'wrong_kind');
  });

  it('rejects unsupported version', () => {
    expectReason(validQr({ v: 2 }), 'unsupported_version');
    expectReason(validQr({ v: '1' }), 'unsupported_version');
  });

  it('rejects non-ws schemes', () => {
    expectReason(
      validQr({ url: 'http://192.168.1.20:8765/mobile' }),
      'insecure_scheme',
    );
    expectReason(
      validQr({ url: 'wss://192.168.1.20:8765/mobile' }),
      'insecure_scheme',
    );
  });

  it('rejects URLs without /mobile path', () => {
    expectReason(validQr({ url: 'ws://192.168.1.20:8765/' }), 'invalid_url');
    expectReason(
      validQr({ url: 'ws://192.168.1.20:8765/other' }),
      'invalid_url',
    );
  });

  it('rejects malformed URLs and ports', () => {
    expectReason(validQr({ url: 'not a url' }), 'invalid_url');
    expectReason(validQr({ url: 'ws://192.168.1.20:0/mobile' }), 'invalid_url');
    expectReason(
      validQr({ url: 'ws://192.168.1.20:99999/mobile' }),
      'invalid_url',
    );
    expectReason(
      validQr({ url: 'ws://192.168.1.20:abc/mobile' }),
      'invalid_url',
    );
  });

  it('rejects public hosts', () => {
    expectReason(
      validQr({ url: 'ws://8.8.8.8:8765/mobile' }),
      'public_host',
    );
    expectReason(
      validQr({ url: 'ws://example.com:8765/mobile' }),
      'public_host',
    );
    expectReason(
      validQr({ url: 'ws://11.0.0.1:8765/mobile' }),
      'public_host',
    );
    expectReason(
      validQr({ url: 'ws://172.32.0.1:8765/mobile' }),
      'public_host',
    );
  });

  it('rejects missing or empty required fields', () => {
    expectReason(validQr({ pc_id: '' }), 'missing_field');
    expectReason(validQr({ name: '' }), 'missing_field');
    expectReason(validQr({ pairing_token: '' }), 'missing_field');
    expectReason(validQr({ url: '' }), 'missing_field');
    const withoutPcId = JSON.parse(validQr());
    delete withoutPcId.pc_id;
    expectReason(JSON.stringify(withoutPcId), 'missing_field');
  });

  it('rejects expired QR codes', () => {
    expectReason(validQr({ expires_at: NOW - 1 }), 'expired');
    expectReason(validQr({ expires_at: NOW }), 'expired');
  });

  it('rejects huge QR payloads', () => {
    expectReason('x'.repeat(5000), 'invalid_shape');
  });
});

describe('isAllowedLocalHost', () => {
  it('accepts loopback and private ranges', () => {
    for (const host of [
      'localhost',
      '127.0.0.1',
      '127.5.5.5',
      '10.1.2.3',
      '192.168.1.1',
      '172.16.0.1',
      '172.31.0.1',
      '169.254.0.1',
      'printer.local',
      '::1',
    ]) {
      expect(isAllowedLocalHost(host)).toBe(true);
    }
  });

  it('rejects public addresses and names', () => {
    for (const host of [
      '8.8.8.8',
      '1.1.1.1',
      '172.15.0.1',
      '172.32.0.1',
      '192.167.0.1',
      'example.com',
      'local',
      'evil.localhost.evil.com',
      '010.0.0.1',
    ]) {
      expect(isAllowedLocalHost(host)).toBe(false);
    }
  });
});
