import {
  MAX_IMAGE_BASE64_CHARS,
  MAX_MESSAGE_CHARS,
  MessageValidationError,
  parseServerMessage,
} from '../src/protocol/messages';

const IMAGE = 'aGVsbG8='; // "hello" base64

function captchaMsg(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    type: 'captcha',
    event: 'appeared',
    session_id: 4,
    frame_id: 31,
    width: 234,
    height: 186,
    profile: 'daeva',
    interactive: false,
    expires_at: 1_790_000_120_000,
    image: IMAGE,
    ...overrides,
  });
}

describe('parseServerMessage', () => {
  it('parses paired', () => {
    const msg = parseServerMessage(
      JSON.stringify({
        type: 'paired',
        v: 1,
        pc_id: 'stable-id',
        name: 'PC-NAME',
        auth_token: 'long-token',
        interactive: false,
      }),
    );
    expect(msg).toEqual({
      type: 'paired',
      pcId: 'stable-id',
      name: 'PC-NAME',
      authToken: 'long-token',
      interactive: false,
    });
  });

  it('parses ready', () => {
    const msg = parseServerMessage(
      JSON.stringify({
        type: 'ready',
        v: 1,
        pc_id: 'stable-id',
        name: 'PC-NAME',
        interactive: true,
      }),
    );
    expect(msg).toMatchObject({ type: 'ready', interactive: true });
  });

  it('parses waiting and state', () => {
    expect(
      parseServerMessage(JSON.stringify({ type: 'waiting', interactive: false })),
    ).toEqual({ type: 'waiting', interactive: false });
    expect(
      parseServerMessage(JSON.stringify({ type: 'state', interactive: true })),
    ).toEqual({ type: 'state', interactive: true });
  });

  it('parses captcha appeared with validated image data uri', () => {
    const msg = parseServerMessage(captchaMsg());
    expect(msg).toEqual({
      type: 'captcha',
      event: 'appeared',
      sessionId: 4,
      frameId: 31,
      width: 234,
      height: 186,
      profile: 'daeva',
      interactive: false,
      expiresAtMs: 1_790_000_120_000,
      imageDataUri: `data:image/jpeg;base64,${IMAGE}`,
    });
  });

  it('parses captcha updated and gone', () => {
    expect(parseServerMessage(captchaMsg({ event: 'updated' }))).toMatchObject({
      type: 'captcha',
      event: 'updated',
    });
    expect(
      parseServerMessage(
        JSON.stringify({
          type: 'captcha',
          event: 'gone',
          session_id: 4,
          interactive: false,
        }),
      ),
    ).toEqual({ type: 'captcha', event: 'gone', sessionId: 4, interactive: false });
  });

  it('parses all result statuses', () => {
    for (const status of [
      'sent',
      'stale',
      'stream_off',
      'focus_mode',
      'invalid',
      'error',
    ]) {
      expect(
        parseServerMessage(JSON.stringify({ type: 'result', status })),
      ).toEqual({ type: 'result', status });
    }
  });

  it('maps error unauthorized to the unauthorized message', () => {
    expect(
      parseServerMessage(
        JSON.stringify({ type: 'error', status: 'unauthorized' }),
      ),
    ).toEqual({ type: 'unauthorized' });
    expect(
      parseServerMessage(
        JSON.stringify({ type: 'error', status: 'pairing_failed' }),
      ),
    ).toEqual({ type: 'error', status: 'pairing_failed' });
  });

  it('rejects invalid images', () => {
    expect(() => parseServerMessage(captchaMsg({ image: '!!not-base64!!' }))).toThrow(
      MessageValidationError,
    );
    expect(() => parseServerMessage(captchaMsg({ image: '' }))).toThrow(
      MessageValidationError,
    );
    expect(() =>
      parseServerMessage(captchaMsg({ image: 'A'.repeat(7) })),
    ).toThrow(MessageValidationError);
    expect(() =>
      parseServerMessage(
        captchaMsg({ image: 'A'.repeat(MAX_IMAGE_BASE64_CHARS + 4) }),
      ),
    ).toThrow(MessageValidationError);
  });

  it('rejects oversized messages', () => {
    expect(() =>
      parseServerMessage(' '.repeat(MAX_MESSAGE_CHARS + 1)),
    ).toThrow(MessageValidationError);
  });

  it('rejects missing captcha fields', () => {
    expect(() => parseServerMessage(captchaMsg({ frame_id: 0 }))).toThrow(
      MessageValidationError,
    );
    expect(() =>
      parseServerMessage(captchaMsg({ expires_at: 'soon' })),
    ).toThrow(MessageValidationError);
    expect(() => parseServerMessage(captchaMsg({ width: -3 }))).toThrow(
      MessageValidationError,
    );
    const noImage = JSON.parse(captchaMsg());
    delete noImage.image;
    expect(() => parseServerMessage(JSON.stringify(noImage))).toThrow(
      MessageValidationError,
    );
  });

  it('rejects unknown types and non-objects', () => {
    expect(() => parseServerMessage(JSON.stringify({ type: 'nope' }))).toThrow(
      MessageValidationError,
    );
    expect(() => parseServerMessage('42')).toThrow(MessageValidationError);
    expect(() => parseServerMessage('{')).toThrow(MessageValidationError);
  });

  it('rejects bad result status', () => {
    expect(() =>
      parseServerMessage(JSON.stringify({ type: 'result', status: 'weird' })),
    ).toThrow(MessageValidationError);
  });

  it('accepts gone without image fields', () => {
    expect(() =>
      parseServerMessage(
        JSON.stringify({ type: 'captcha', event: 'gone', session_id: 4 }),
      ),
    ).not.toThrow();
  });
});
