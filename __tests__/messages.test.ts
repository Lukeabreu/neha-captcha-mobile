import {
  MAX_IMAGE_BASE64_CHARS,
  MAX_MESSAGE_CHARS,
  MessageValidationError,
  parseServerMessage,
} from '../src/protocol/messages';

const IMAGE = 'aGVsbG8='; // "hello" base64
const TOPIC = 'neha-0123456789abcdef0123456789abcdef';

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

  it('parses ready from a desktop older than the macro and alert fields', () => {
    const msg = parseServerMessage(
      JSON.stringify({
        type: 'ready',
        v: 1,
        pc_id: 'stable-id',
        name: 'PC-NAME',
        interactive: true,
      }),
    );
    expect(msg).toEqual({
      type: 'ready',
      pcId: 'stable-id',
      name: 'PC-NAME',
      interactive: true,
      macro: 'none',
      pushServer: null,
      pushTopic: null,
    });
  });

  it('parses the macro key, alert server and this phone topic from ready', () => {
    const msg = parseServerMessage(
      JSON.stringify({
        type: 'ready',
        v: 1,
        pc_id: 'stable-id',
        name: 'PC-NAME',
        interactive: false,
        macro: 'paused',
        push_server: 'https://ntfy.sh',
        push_topic: TOPIC,
      }),
    );
    expect(msg).toMatchObject({
      macro: 'paused',
      pushServer: 'https://ntfy.sh',
      pushTopic: TOPIC,
    });
  });

  it('parses waiting and state', () => {
    expect(
      parseServerMessage(JSON.stringify({ type: 'waiting', interactive: false })),
    ).toEqual({ type: 'waiting', interactive: false });
    expect(
      parseServerMessage(
        JSON.stringify({
          type: 'state',
          interactive: true,
          macro: 'running',
          push_server: 'http://192.168.1.5:8080',
        }),
      ),
    ).toEqual({
      type: 'state',
      interactive: true,
      macro: 'running',
      pushServer: 'http://192.168.1.5:8080',
    });
  });

  it('parses the topic the PC hands out and its withdrawal', () => {
    expect(
      parseServerMessage(JSON.stringify({ type: 'push', topic: TOPIC })),
    ).toEqual({ type: 'push', topic: TOPIC });
    expect(
      parseServerMessage(JSON.stringify({ type: 'push', topic: null })),
    ).toEqual({ type: 'push', topic: null });
  });

  it.each([
    { type: 'state', interactive: true, macro: 'sleeping' },
    { type: 'state', interactive: true, push_server: 'file:///etc/passwd' },
    { type: 'state', interactive: true, push_server: 'https://ntfy.sh/x?y=1' },
    { type: 'state', interactive: true, push_server: 'https://user@ntfy.sh' },
    { type: 'push', topic: 'has/slash' },
    { type: 'push', topic: 'has space' },
    { type: 'push', topic: 5 },
    { type: 'push', topic: 'x'.repeat(65) },
  ])('rejects a malformed setting or topic: %j', message => {
    expect(() => parseServerMessage(JSON.stringify(message))).toThrow(
      MessageValidationError,
    );
  });

  it('accepts the result of a macro press and of a test alert', () => {
    for (const status of ['macro_off', 'push_off', 'push_failed']) {
      expect(
        parseServerMessage(JSON.stringify({ type: 'result', status })),
      ).toEqual({ type: 'result', status });
    }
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
      pointer: null,
    });
  });

  it('reads where the PC pointer is over the captcha', () => {
    expect(
      parseServerMessage(captchaMsg({ pointer: { x: 0.25, y: 1 } })),
    ).toMatchObject({ pointer: { x: 0.25, y: 1 } });
  });

  it('shows no pointer rather than dropping a picture with a bad one', () => {
    for (const pointer of [
      { x: 1.2, y: 0.5 },
      { x: '0.5', y: 0.5 },
      { x: 0.5 },
      [0.5, 0.5],
      'here',
      null,
    ]) {
      expect(parseServerMessage(captchaMsg({ pointer }))).toMatchObject({
        frameId: 31,
        pointer: null,
      });
    }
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
      'needs_admin',
      'no_window',
      'not_focused',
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
