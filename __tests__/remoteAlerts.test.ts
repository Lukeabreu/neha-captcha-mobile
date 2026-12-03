import {
  ntfyServerHost,
  ntfySubscribeUrl,
} from '../src/notifications/remoteAlerts';

const TOPIC = 'neha-0123456789abcdef0123456789abcdef';

describe('ntfy links', () => {
  it('builds the subscribe link the ntfy app understands', () => {
    expect(ntfySubscribeUrl('https://ntfy.sh', TOPIC)).toBe(
      `ntfy://ntfy.sh/${TOPIC}`,
    );
  });

  it('marks a plain-http server, which the ntfy app would otherwise call over https', () => {
    expect(ntfySubscribeUrl('http://192.168.1.5:8080', TOPIC)).toBe(
      `ntfy://192.168.1.5:8080/${TOPIC}?secure=false`,
    );
  });

  it('names the server for the manual steps', () => {
    expect(ntfyServerHost('https://ntfy.example.org:8443')).toBe(
      'ntfy.example.org:8443',
    );
  });

  it.each(['ntfy.sh', 'file:///etc', 'https://ntfy.sh/path', 'https://a@b', ''])(
    'offers no link for %j',
    server => {
      expect(ntfySubscribeUrl(server, TOPIC)).toBeNull();
      expect(ntfyServerHost(server)).toBeNull();
    },
  );
});
