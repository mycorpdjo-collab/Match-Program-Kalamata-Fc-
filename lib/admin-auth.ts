import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { isNeonAdminAuthenticated } from './neon/auth';
import { hasNeon } from './neon/db';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase/env';

/** Verifies the request belongs to a staff session (Neon cookie or Supabase bearer token). */
export async function requireAdmin(req: Request): Promise<string | null> {
  if (hasNeon()) {
    return isNeonAdminAuthenticated() ? 'neon-admin' : null;
  }
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || !SUPABASE_URL) return null;
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: user } = await db.auth.getUser(token);
  if (!user.user) return null;
  const { data } = await db.rpc('is_admin');
  return data === true ? user.user.id : null;
}
