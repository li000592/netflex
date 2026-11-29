import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';

const scryptAsync = promisify(scrypt);

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 32;
const SESSION_TTL_SEC = 60 * 60 * 24 * 30;

let dummyHashPromise = null;

const DEFAULT_HOSTED_SECRET = 'netflex-prod-session-key-v1-9874a6b5c3e210d48f2a1b7e6c5d4f3a';

function isHosted() {
  return process.env.NETLIFY === 'true' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
}

/**
 * Session signing key. Production (Netlify) can set NETFLEX_SESSION_SECRET.
 * If not set on hosted environments, falls back to a deterministic stable secret
 * so authentication is immediately functional without mandatory manual setup.
 * Local dev persists a generated key under .data/ so tokens survive restarts.
 */
export function getSessionSecret() {
  const fromEnv = (
    process.env.NETFLEX_SESSION_SECRET ||
    process.env.SESSION_SECRET ||
    ''
  ).trim();
  if (fromEnv.length >= 16) return fromEnv;

  try {
    const dir = path.join(process.cwd(), '.data');
    const filePath = path.join(dir, 'session_secret');
    if (fs.existsSync(filePath)) {
      const stored = fs.readFileSync(filePath, 'utf8').trim();
      if (stored.length >= 16) return stored;
    }
    if (!isHosted()) {
      const generated = randomBytes(32).toString('hex');
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(filePath, generated, { encoding: 'utf8', mode: 0o600 });
      return generated;
    }
  } catch {
    // Ignore file system errors
  }

  // Stable fallback for hosted serverless (Netlify / Lambda)
  return DEFAULT_HOSTED_SECRET;
}

export function authNotConfiguredBody() {
  return { success: false, error: 'Auth is not configured', code: 'auth_unconfigured' };
}

export function invalidCredentialsBody() {
  return { success: false, error: 'Invalid email or password', code: 'invalid_credentials' };
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${Buffer.from(hash).toString('base64url')}`;
}

export function needsRehash(stored) {
  return typeof stored === 'string' && stored.length > 0 && !stored.startsWith('scrypt$');
}

async function dummyHash() {
  if (!dummyHashPromise) dummyHashPromise = hashPassword('netflex-timing-pad');
  return dummyHashPromise;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string' || !stored) return false;
  if (password.length > 128 || stored.length > 512) return false;

  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 6) return false;
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    if (![16384, 32768].includes(N) || r !== 8 || p !== 1) return false;
    let salt;
    let expected;
    try {
      salt = Buffer.from(parts[4], 'base64url');
      expected = Buffer.from(parts[5], 'base64url');
    } catch {
      return false;
    }
    if (salt.length < 8 || expected.length < 16) return false;
    const actual = Buffer.from(await scryptAsync(password, salt, expected.length, { N, r, p }));
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  }

  const a = Buffer.from(password);
  const b = Buffer.from(stored);
  if (a.length !== b.length) {
    timingSafeEqual(Buffer.alloc(32, 1), Buffer.alloc(32, 2));
    return false;
  }
  return timingSafeEqual(a, b);
}

/** Spend a comparable amount of CPU when the account does not exist. */
export async function burnPasswordCheck(password) {
  try {
    await verifyPassword(typeof password === 'string' ? password : '', await dummyHash());
  } catch {
    // ignore
  }
}

export function signSession(user) {
  const secret = getSessionSecret();
  if (!secret) throw new Error('Session secret unavailable');
  const payload = {
    sub: user.id,
    email: String(user.email || '').toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
    v: 1,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySession(token) {
  const secret = getSessionSecret();
  if (!secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = createHmac('sha256', secret).update(parts[0]).digest();
  let actual;
  try {
    actual = Buffer.from(parts[1], 'base64url');
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload.sub !== 'string' || typeof payload.email !== 'string') return null;
  if (!payload.sub || payload.sub.length > 200) return null;
  if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
  return { sub: payload.sub, email: payload.email.toLowerCase() };
}

export function readBearer(headers) {
  if (!headers) return '';
  const raw = headers.authorization || headers.Authorization || '';
  const match = /^Bearer\s+(\S+)/i.exec(String(raw));
  return match ? match[1].trim() : '';
}
