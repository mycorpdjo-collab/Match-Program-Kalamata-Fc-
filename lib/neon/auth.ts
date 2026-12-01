import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const ADMIN_COOKIE = 'kfc_admin_session';

function getSecret(): string {
  return process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || process.env.DATABASE_URL || 'kalamata-local-dev-secret';
}

export function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() ?? '';
}

export function isPasswordRequired(): boolean {
  return Boolean(getAdminPassword()) || process.env.NODE_ENV === 'production';
}

export function createAdminToken(): string {
  const ts = Date.now().toString();
  const sig = crypto.createHmac('sha256', getSecret()).update(ts).digest('hex');
  return `${ts}.${sig}`;
}

export function verifyAdminToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [ts, sig] = parts;
  const ageMs = Date.now() - Number(ts);
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > 30 * 86400 * 1000) return false;
  const expected = crypto.createHmac('sha256', getSecret()).update(ts).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

export function isNeonAdminAuthenticated(): boolean {
  if (!isPasswordRequired()) return true;
  const cookieStore = cookies();
  const token = cookieStore.get(ADMIN_COOKIE)?.value;
  return verifyAdminToken(token);
}
