'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { CoverFront } from '@/components/pages/Pages';
import { Icon } from '@/components/ui/Icon';
import { ScaledPage } from '@/components/ui/ScaledPage';
import { fixtureTitle, issueLabel, shortDateTime } from '@/lib/format';
import type { Issue } from '@/lib/types';

function utm() {
  if (typeof location === 'undefined') return {};
  const q = new URLSearchParams(location.search);
  return { source: q.get('utm_source') ?? undefined, medium: q.get('utm_medium') ?? undefined, campaign: q.get('utm_campaign') ?? undefined };
}

export default function Gate({ issue, onUnlocked }: { issue: Issue; onUnlocked(): void }) {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading'>('idle');
  const [error, setError] = useState('');
  const warmed = useRef(false);

  const warm = () => {
    if (warmed.current) return;
    warmed.current = true;
    import('@/lib/book-engine').catch(() => undefined);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!v) return setError('Γράψτε το email σας για να συνεχίσετε.');
    if (!v.includes('@')) return setError('Ελέγξτε το email — λείπει το @.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return setError('Ελέγξτε το email — λείπει η κατάληξη, π.χ. .gr');
    setError('');
    setStatus('loading');
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ issueId: issue.id, email: v, consent, utm: utm() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Δεν ήταν δυνατή η αποθήκευση. Δοκιμάστε ξανά.');
      onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Δεν ήταν δυνατή η αποθήκευση. Δοκιμάστε ξανά.');
      setStatus('idle');
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[radial-gradient(circle_at_50%_40%,#f4f3f0_0%,#dfddd9_100%)] text-ink fade-in">
      <header className="flex items-center justify-between px-4 py-3.5 text-xs sm:px-8 sm:py-4 sm:text-sm">
        <div className="flex items-center gap-2.5">
          <img src="/brand/symbol-ink.png" alt="FC Kalamata" className="h-6 w-auto" />
          <span className="font-brand font-bold text-ink">{fixtureTitle(issue)}</span>
        </div>
        <span className="text-ink-60">{issue.matchday}η αγωνιστική · <span className="hidden sm:inline">Διαθέσιμο έως {shortDateTime(issue.expires_at)}</span></span>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6">
        <div className="relative flex w-full max-w-[940px] flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white shadow-[0_24px_60px_rgba(35,31,32,0.12)] sm:flex-row">
          {/* Left: Physical Book Cover */}
          <section aria-label="Εξώφυλλο" className="relative flex items-center justify-center bg-[#181617] p-6 sm:w-[46%] sm:p-10">
            <div className="relative w-[min(62vw,220px)] overflow-hidden rounded-md shadow-[0_20px_50px_rgba(0,0,0,0.6)] ring-1 ring-white/10 sm:w-full">
              <ScaledPage><CoverFront issue={issue} /></ScaledPage>
              <span className="absolute bottom-3 left-3 z-10 grid h-8 w-8 place-items-center rounded-full border border-gold/60 bg-ink/90 text-gold shadow" title="Κλειδωμένο" aria-label="Κλειδωμένο">
                <Icon name="lock" size={14} />
              </span>
            </div>
          </section>

          {/* Right: Clean Unlock Form */}
          <section aria-labelledby="gate-h" className="flex flex-1 flex-col justify-center px-6 py-8 sm:px-12 sm:py-12">
            <span className="mb-2.5 inline-block self-start rounded-full bg-gold/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gold-text">
              Δωρεάν πρόσβαση
            </span>
            <h1 id="gate-h" className="m-0 mb-3 font-brand text-[26px] font-extrabold leading-[1.1] tracking-tight text-ink sm:text-[34px]">
              Ξεκλειδώστε το Match Programme
            </h1>
            <p className="mb-7 max-w-[36ch] text-sm leading-relaxed text-ink-60 sm:text-[15px]">
              Η αποστολή, τα στατιστικά, η βαθμολογία και η ιστορία της αναμέτρησης.
            </p>

            <form onSubmit={submit} noValidate className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="gate-email" className="text-xs font-bold text-ink/80">Email</label>
                <input
                  id="gate-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="onoma@email.gr"
                  value={email}
                  onFocus={warm}
                  onChange={(e) => { setEmail(e.target.value); if (error) setError(''); }}
                  aria-invalid={!!error}
                  aria-describedby={error ? 'gate-err' : undefined}
                  className={`h-12 rounded-xl border bg-white px-4 text-[15px] text-ink outline-none transition focus:ring-2 focus:ring-ink/10 ${error ? 'border-[#d6332a] focus:border-[#d6332a]' : 'border-black/15 focus:border-ink'}`}
                />
                {error && (
                  <p id="gate-err" role="alert" className="m-0 flex items-center gap-1.5 text-xs font-medium text-[#d6332a]">
                    <Icon name="alert" size={14} />
                    <span>{error}</span>
                  </p>
                )}
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 py-0.5 text-xs leading-snug text-ink-80">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 flex-none rounded accent-ink" />
                <span>Θέλω να λαμβάνω νέα και προσφορές της Καλαμάτας Π.Α.Ε.</span>
              </label>

              <button type="submit" disabled={status === 'loading'} aria-busy={status === 'loading'} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-white shadow-md hover:bg-black active:scale-[0.99] transition disabled:opacity-80">
                <span>{status === 'loading' ? 'Άνοιγμα…' : 'Άνοιγμα προγράμματος'}</span>
                {status !== 'loading' && <Icon name="next" size={16} />}
              </button>
            </form>

            <p className="mt-7 text-xs text-ink-60">
              Με τη συνέχεια αποδέχεστε την <Link href="/privacy" className="text-ink-80 underline underline-offset-2">Πολιτική Απορρήτου</Link>.
            </p>
            <p className="sr-only">{issueLabel(issue)}</p>
          </section>
        </div>
      </main>
    </div>
  );
}
