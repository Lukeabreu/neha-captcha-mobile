export const NTFY_APP_STORE_URL = 'https://apps.apple.com/app/ntfy/id1625396347';
export const NTFY_PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=io.heckel.ntfy';

const SERVER_RE = /^(https?):\/\/([^\s/?#@]+)$/;

/** `ntfy.sh` for `https://ntfy.sh`; null when the address is not a plain server. */
export function ntfyServerHost(server: string): string | null {
  const match = SERVER_RE.exec(server);
  return match ? match[2] : null;
}

/** The link the ntfy app opens to subscribe to a topic; null for a bad server. */
export function ntfySubscribeUrl(server: string, topic: string): string | null {
  const match = SERVER_RE.exec(server);
  if (!match) {
    return null;
  }
  const insecure = match[1] === 'http' ? '?secure=false' : '';
  return `ntfy://${match[2]}/${encodeURIComponent(topic)}${insecure}`;
}
