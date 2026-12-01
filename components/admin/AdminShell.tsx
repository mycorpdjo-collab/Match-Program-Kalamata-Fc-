'use client';
import type { Session } from '@supabase/supabase-js';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { browserClient } from '@/lib/supabase/browser';
import { createMockAdminClient } from '@/lib/supabase/mock-client';

interface Ctx { db: any; session: Session }
const AdminCtx = createContext<Ctx | null>(null);
export const AdminProvider = AdminCtx.Provider;
export function useAdmin() {
  const c = useContext(AdminCtx);
  if (!c) throw new Error('useAdmin outside AdminShell');
  return c;
}

const NAV = [
  { href: '/admin', label: 'Τεύχη', icon: 'book' },
  { href: '/admin/embed', label: 'Ενσωμάτωση', icon: 'code' },
  { href: '/admin/signups', label: 'Εγγραφές', icon: 'users' },
  { href: '/admin/analytics', label: 'Στατιστικά', icon: 'chart' },
] as const;

export default function AdminShell({ children }: { children: ReactNode }) {
  const liveDb = browserClient();
  const mockDb = useMemo(() => (!liveDb ? createMockAdminClient() : null), [liveDb]);
  const db = liveDb || mockDb;
  const isMock = !liveDb;

  const path = usePathname();
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<'loading' | 'out' | 'denied' | 'ok'>('loading');

  useEffect(() => {
    if (!db) return;
    if (isMock) {
      setSession({ user: { email: 'admin@fckalamata.gr' } } as any);
      setState('ok');
      return;
    }
    const check = async (s: Session | null) => {
      setSession(s);
      if (!s) return setState('out');
      const { data } = await (db.from('admins').select('user_id').eq('user_id', s.user.id) as any).maybeSingle();
      setState(data ? 'ok' : 'denied');
    };
    db.auth.getSession().then(({ data }: any) => check(data?.session ?? null));
    const { data: sub } = db.auth.onAuthStateChange((_e: any, s: any) => check(s));
    return () => sub.subscription.unsubscribe();
  }, [db, isMock]);

  if (state === 'loading' || !db) return <Centered title="Φόρτωση…" />;
  if (state === 'out') return <Login db={db} />;
  if (state === 'denied') {
    return (
      <Centered title="Ο λογαριασμός δεν έχει πρόσβαση">
        <p className="text-ink-80">Συνδεθήκατε ως <b>{session?.user.email}</b>. Ζητήστε από τον διαχειριστή να εκτελέσει <code>node scripts/make-admin.mjs {session?.user.email}</code>.</p>
        <button type="button" className="mt-5 h-10 rounded-xl border border-black/15 px-4 text-sm font-semibold hover:bg-neutral-50 transition" onClick={() => db.auth.signOut()}>Αποσύνδεση</button>
      </Centered>
    );
  }
  return (
    <AdminCtx.Provider value={{ db, session: session! }}>
      <div className="min-h-[100dvh] bg-[#f6f5f2] text-ink">
        <header className="sticky top-0 z-30 border-b border-gold/25 bg-[#161415]/95 text-white backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-3">
              <Link href="/admin" className="flex items-center gap-2.5 no-underline">
                <img src="/brand/symbol-white.png" alt="FC Kalamata" className="h-7 w-auto" />
                <div className="leading-tight">
                  <span className="block font-brand text-sm font-extrabold tracking-tight text-white">Match Programme</span>
                  <span className="block text-[10px] font-semibold uppercase tracking-widest text-gold">Studio</span>
                </div>
              </Link>
              {isMock && (
                <span className="hidden sm:inline-flex items-center rounded-full border border-gold/30 bg-gold/15 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-gold">
                  Demo
                </span>
              )}
            </div>

            <nav aria-label="Διαχείριση" className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {NAV.map((n) => {
                const on = n.href === '/admin' ? path === '/admin' || path.startsWith('/admin/issues') : path.startsWith(n.href);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={on ? 'page' : undefined}
                    className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold no-underline transition ${
                      on
                        ? 'bg-white/15 text-white shadow-sm'
                        : 'text-white/65 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon name={n.icon} size={15} />
                    <span>{n.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="hidden md:flex items-center gap-3">
              <Link
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-white/80 hover:bg-white/10 hover:text-white transition"
              >
                <span>Προβολή Site</span>
                <Icon name="external" size={12} />
              </Link>
              {!isMock && (
                <button type="button" onClick={() => db.auth.signOut()} className="text-xs text-white/70 hover:text-white transition">Αποσύνδεση</button>
              )}
            </div>
          </div>
        </header>
        {children}
      </div>
    </AdminCtx.Provider>
  );
}

function Centered({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid min-h-[100dvh] place-items-center bg-[#f6f5f2] px-4">
      <div className="w-full max-w-md rounded-2xl border border-black/[0.07] bg-white p-8 text-[15px] leading-relaxed text-ink shadow-sm">
        <img src="/brand/symbol-ink.png" alt="FC Kalamata" className="mb-6 h-11 w-auto" />
        <h1 className="mb-3 font-brand text-2xl font-extrabold tracking-tight">{title}</h1>
        {children}
      </div>
    </div>
  );
}

function Login({ db }: { db: any }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await db.auth.signInWithPassword({ email: email.trim(), password });
    if (err) setError('Λάθος email ή κωδικός. Ελέγξτε τα στοιχεία και δοκιμάστε ξανά.');
    setBusy(false);
  };
  return (
    <Centered title="Σύνδεση προσωπικού">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">Email
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 rounded-xl border border-black/15 px-3.5 text-sm font-normal focus:border-ink focus:outline-none" />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">Κωδικός
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 rounded-xl border border-black/15 px-3.5 text-sm font-normal focus:border-ink focus:outline-none" />
        </label>
        {error && <p role="alert" className="m-0 text-xs font-semibold text-red-600">{error}</p>}
        <button type="submit" disabled={busy} className="h-11 rounded-xl bg-ink text-sm font-semibold text-white hover:bg-black transition">{busy ? 'Σύνδεση…' : 'Σύνδεση'}</button>
      </form>
    </Centered>
  );
}
