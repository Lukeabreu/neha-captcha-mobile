import {
  PairingQrPayload,
  QrValidationError,
} from './types';

const MAX_QR_CHARS = 4096;
const MAX_FIELD_CHARS = 256;

function isNonEmptyString(value: unknown, max = MAX_FIELD_CHARS): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= max
  );
}

function parseIpv4(host: string): number[] | null {
  const parts = host.split('.');
  if (parts.length !== 4) {
    return null;
  }
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const n = Number(part);
    if (n > 255 || (part.length > 1 && part.startsWith('0'))) {
      return null;
    }
    octets.push(n);
  }
  return octets;
}

/**
 * Local-testing host policy: loopback, RFC1918, link-local, localhost,
 * *.local (mDNS) and IPv6 loopback/ULA/link-local. Public hosts rejected.
 */
export function isAllowedLocalHost(hostname: string): boolean {
  let host = hostname.trim().toLowerCase();
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1);
  }
  if (host === 'localhost' || host === '::1') {
    return true;
  }
  if (host.endsWith('.local')) {
    return true;
  }
  if (host.startsWith('fe80:')) {
    return true;
  }
  if (/^f[cd][0-9a-f]{2}:/.test(host)) {
    return true;
  }
  const v4 = parseIpv4(host);
  if (!v4) {
    return false;
  }
  const [a, b] = v4;
  if (a === 127 || a === 10) {
    return true;
  }
  if (a === 192 && b === 168) {
    return true;
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return true;
  }
  if (a === 169 && b === 254) {
    return true;
  }
  return false;
}

interface ParsedWsUrl {
  scheme: string;
  hostname: string;
  port: number | null;
  path: string;
}

const WS_URL_RE =
  /^([A-Za-z][A-Za-z0-9+.-]*):\/\/(\[[0-9a-fA-F:.]+\]|[A-Za-z0-9._~-]+)(?::([0-9]{1,5}))?(\/[^?#\s]*)?([?#].*)?$/;

function parseWsUrl(raw: string): ParsedWsUrl | null {
  const match = WS_URL_RE.exec(raw);
  if (!match) {
    return null;
  }
  const [, scheme, hostname, portRaw, pathRaw] = match;
  let port: number | null = null;
  if (portRaw !== undefined) {
    port = Number(portRaw);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return null;
    }
  }
  return {
    scheme: scheme.toLowerCase(),
    hostname,
    port,
    path: pathRaw ?? '/',
  };
}

/**
 * Parse and strictly validate a pairing QR payload.
 * Throws QrValidationError with a machine-readable reason on failure.
 */
export function parsePairingQr(
  raw: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): PairingQrPayload {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_QR_CHARS) {
    throw new QrValidationError('invalid_shape', 'unexpected QR size');
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new QrValidationError('invalid_json');
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new QrValidationError('invalid_shape');
  }
  const obj = data as Record<string, unknown>;

  if (obj.kind !== 'neha-captcha-pair') {
    throw new QrValidationError('wrong_kind');
  }
  if (obj.v !== 1) {
    throw new QrValidationError('unsupported_version');
  }

  if (!isNonEmptyString(obj.url, 1024)) {
    throw new QrValidationError('missing_field', 'url');
  }
  const url = obj.url;
  const parsedUrl = parseWsUrl(url);
  if (!parsedUrl) {
    throw new QrValidationError('invalid_url');
  }
  if (parsedUrl.scheme !== 'ws') {
    throw new QrValidationError('insecure_scheme', parsedUrl.scheme);
  }
  if (parsedUrl.path !== '/mobile') {
    throw new QrValidationError('invalid_url', 'path must be /mobile');
  }
  if (!isAllowedLocalHost(parsedUrl.hostname)) {
    throw new QrValidationError('public_host', parsedUrl.hostname);
  }

  const pcId = obj.pc_id;
  const name = obj.name;
  const pairingToken = obj.pairing_token;
  if (!isNonEmptyString(pcId)) {
    throw new QrValidationError('missing_field', 'pc_id');
  }
  if (!isNonEmptyString(name)) {
    throw new QrValidationError('missing_field', 'name');
  }
  if (!isNonEmptyString(pairingToken)) {
    throw new QrValidationError('missing_field', 'pairing_token');
  }

  if (
    typeof obj.expires_at !== 'number' ||
    !Number.isFinite(obj.expires_at) ||
    obj.expires_at <= 0
  ) {
    throw new QrValidationError('missing_field', 'expires_at');
  }
  if (obj.expires_at <= nowSeconds) {
    throw new QrValidationError('expired');
  }

  return {
    v: 1,
    kind: 'neha-captcha-pair',
    url,
    pc_id: pcId,
    name,
    pairing_token: pairingToken,
    expires_at: obj.expires_at,
  };
}
