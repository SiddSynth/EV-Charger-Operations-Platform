import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

export interface AuthTokenPayload {
  sub: number;
  email: string;
  name: string;
  role: string;
  iat: number;
  exp: number;
}

const DEFAULT_TTL_SECONDS = 60 * 60 * 12; // 12 hours
let ephemeralSecret: string | null = null;

function getSigningSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }

  // Fallback keeps existing deployments functional if AUTH_SECRET isn't configured yet,
  // while deriving deterministically from environment or an ephemeral per-process secret.
  if (!ephemeralSecret) {
    const dbUrl = process.env.DATABASE_URL?.trim();
    if (dbUrl) {
      ephemeralSecret = createHash('sha256')
        .update(`gridwatch-auth:${dbUrl}`)
        .digest('hex');
      console.warn(
        '[Auth] AUTH_SECRET is not configured; using derived fallback secret. Set AUTH_SECRET in production.',
      );
    } else {
      ephemeralSecret = randomBytes(32).toString('hex');
      console.warn(
        '[Auth] AUTH_SECRET is not configured; using ephemeral development secret.',
      );
    }
  }
  return ephemeralSecret;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padLength = (4 - (input.length % 4)) % 4;
  const padded =
    input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLength);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signAuthToken(
  user: { id: number; email: string; name: string; role: string },
  ttlSeconds = DEFAULT_TTL_SECONDS,
): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: AuthTokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    iat: now,
    exp: now + ttlSeconds,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = createHmac('sha256', getSigningSecret())
    .update(`${header}.${body}`)
    .digest();
  return `${header}.${body}.${base64UrlEncode(signature)}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  if (!token || typeof token !== 'string') {
    return null;
  }

  const segments = token.split('.');
  if (segments.length !== 3) {
    return null;
  }

  const [header, body, sig] = segments;
  if (!header || !body || !sig) {
    return null;
  }

  const expectedSig = base64UrlEncode(
    createHmac('sha256', getSigningSecret())
      .update(`${header}.${body}`)
      .digest(),
  );

  const actualBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    actualBuf.length !== expectedBuf.length ||
    !timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as AuthTokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof parsed.sub !== 'number' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.role !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= now
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
