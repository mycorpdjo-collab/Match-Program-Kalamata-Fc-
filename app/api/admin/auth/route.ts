import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE,
  createAdminToken,
  getAdminPassword,
  isNeonAdminAuthenticated,
  isPasswordRequired,
} from '@/lib/neon/auth';
import { hasNeon } from '@/lib/neon/db';
import { HAS_SUPABASE } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  const mode = hasNeon() ? 'neon' : HAS_SUPABASE ? 'supabase' : 'demo';
  if (mode !== 'neon') {
    return NextResponse.json({
      mode,
      authenticated: mode === 'demo',
      passwordRequired: mode === 'supabase',
      email: 'admin@fckalamata.gr',
    });
  }
  return NextResponse.json({
    mode: 'neon',
    authenticated: isNeonAdminAuthenticated(),
    passwordRequired: isPasswordRequired(),
    email: 'admin@fckalamata.gr',
  });
}

export async function POST(req: Request) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  const expected = getAdminPassword();
  if (!expected && process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { error: 'Ορίστε το ADMIN_PASSWORD στις μεταβλητές περιβάλλοντος για σύνδεση.' },
      { status: 500 },
    );
  }
  const { password } = await req.json().catch(() => ({ password: '' }));
  if (expected && String(password ?? '') !== expected) {
    return NextResponse.json({ error: 'Λάθος κωδικός πρόσβασης.' }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, email: 'admin@fckalamata.gr' });
  res.cookies.set(ADMIN_COOKIE, createAdminToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 30,
    path: '/',
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE);
  return res;
}
