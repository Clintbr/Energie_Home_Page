import crypto from 'node:crypto';
import type { HandlerEvent } from '@netlify/functions';

export const SESSION_COOKIE_NAME = 'energie360_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 Stunden

export interface AdminSessionPayload {
  sub: number;
  email: string;
  exp: number;
}

function getSigningSecret(): string {
  const explicit = process.env.ADMIN_JWT_SECRET?.trim();
  if (explicit && explicit.length >= 16) return explicit;

  const fallbackSource = process.env.TURSO_AUTH_TOKEN || process.env.TURSO_DATABASE_URL || 'energie360-dev-fallback';
  return crypto.createHmac('sha256', 'energie360-session-key').update(fallbackSource).digest('hex');
}

export function validateStrongPassword(password: string): string | null {
  if (password.length < 12) {
    return 'Das Passwort muss mindestens 12 Zeichen lang sein.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Das Passwort muss mindestens einen Großbuchstaben enthalten.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Das Passwort muss mindestens einen Kleinbuchstaben enthalten.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Das Passwort muss mindestens eine Zahl enthalten.';
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Das Passwort muss mindestens ein Sonderzeichen enthalten.';
  }
  return null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function createSessionToken(adminId: number, email: string): string {
  const payload: AdminSessionPayload = {
    sub: adminId,
    email,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): AdminSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (!parsed.sub || !parsed.email || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;

  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function buildSessionCookie(token: string, event: HandlerEvent): string {
  const proto = event.headers['x-forwarded-proto'] || '';
  const isSecure = proto === 'https' || process.env.CONTEXT === 'production';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookie(event: HandlerEvent): string {
  const proto = event.headers['x-forwarded-proto'] || '';
  const isSecure = proto === 'https' || process.env.CONTEXT === 'production';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export function getAdminFromEvent(event: HandlerEvent): AdminSessionPayload | null {
  const cookies = parseCookies(event.headers.cookie || event.headers.Cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const payload = verifySessionToken(cookieToken);
    if (payload) return payload;
  }

  const authHeader = event.headers.authorization || event.headers.Authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    return verifySessionToken(bearer);
  }

  return null;
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateResetToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  return {
    rawToken,
    tokenHash: hashResetToken(rawToken),
  };
}
