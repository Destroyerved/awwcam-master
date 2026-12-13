import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { env } from '../config/env.js';
import type { JwtClaims } from '../types/auth.js';

const SCRYPT_KEYLEN = 64;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

export function hashPasswordScrypt(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  }).toString('hex');
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];

  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p) || !salt || !expectedHex) {
    return false;
  }

  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derivedBuf = scryptSync(password, salt, expectedBuf.length, { N, r, p });
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function sha256Hex(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function signJwtHs256(
  params: { userId: string; deviceId: string; ttlSeconds?: number; jti?: string },
  secret = env.JWT_SECRET
): { token: string; claims: JwtClaims } {
  const iat = Math.floor(Date.now() / 1000);
  const ttl = params.ttlSeconds ?? env.JWT_ACCESS_TTL_SECONDS;
  const claims: JwtClaims = {
    sub: params.userId,
    did: params.deviceId,
    iat,
    exp: iat + ttl,
    jti: params.jti ?? randomUUID(),
  };

  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signingInput = `${headerB64}.${payloadB64}`;
  const signatureB64 = createHmac('sha256', secret).update(signingInput).digest('base64url');

  return {
    token: `${signingInput}.${signatureB64}`,
    claims,
  };
}

export function verifyJwtHs256(token: string, secret = env.JWT_SECRET): JwtClaims | null {
  if (!token || typeof token !== 'string') {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return null;
  }

  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const headerRaw = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      typ?: string;
    };
    if (headerRaw.alg !== 'HS256' || headerRaw.typ !== 'JWT') {
      return null;
    }

    const expectedSigB64 = createHmac('sha256', secret)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');

    const providedBuf = Buffer.from(sigB64, 'utf8');
    const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
    if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Partial<JwtClaims>;
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.did !== 'string' ||
      typeof payload.iat !== 'number' ||
      typeof payload.exp !== 'number' ||
      typeof payload.jti !== 'string'
    ) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSec) {
      return null;
    }

    return payload as JwtClaims;
  } catch {
    return null;
  }
}
