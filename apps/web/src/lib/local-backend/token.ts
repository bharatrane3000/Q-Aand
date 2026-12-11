// Edge + Node compatible HS256 JWT helpers using Web Crypto API

export const SESSION_COOKIE_NAME = 'globalqa_session';

export interface SessionJwtPayload {
  sub: string;
  email: string;
  role: 'user' | 'moderator' | 'admin';
  exp: number;
  iat: number;
}

function getAuthSecret(): string {
  return (
    process.env.LOCAL_AUTH_SECRET ||
    process.env.CRON_SECRET ||
    'globalqa-local-pc-dev-fallback-secret-change-in-env'
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function importHmacKey(): Promise<CryptoKey> {
  const raw = new TextEncoder().encode(getAuthSecret());
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

export async function signSessionToken(
  payload: Omit<SessionJwtPayload, 'exp' | 'iat'>,
  ttlSeconds = 60 * 60 * 24 * 14
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: SessionJwtPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const headerB64 = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const bodyB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(fullPayload)));
  const signingInput = `${headerB64}.${bodyB64}`;
  const key = await importHmacKey();
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySessionToken(token?: string | null): Promise<SessionJwtPayload | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, sigB64] = parts;
  try {
    const key = await importHmacKey();
    const sigBytes = fromBase64Url(sigB64);
    const dataBytes = new TextEncoder().encode(`${headerB64}.${bodyB64}`);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer.slice(sigBytes.byteOffset, sigBytes.byteOffset + sigBytes.byteLength) as ArrayBuffer,
      dataBytes
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(bodyB64))) as SessionJwtPayload;
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
