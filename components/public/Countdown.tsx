'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { durationText, isPlaceholder } from '@/lib/format';
import type { Issue } from '@/lib/types';

export function OpponentCrest({ issue, height }: { issue: Issue; height: string }) {
  if (issue.opponent_crest_url) {
    return <img src={issue.opponent_crest_url} alt={issue.opponent} style={{ height, width: 'auto' }} />;
  }
  return (
    <span
      role="img"
      aria-label={issue.opponent}
      style={{ height, aspectRatio: '0.9', background: '#dcdbdb', clipPath: 'polygon(50% 0, 100% 14%, 100% 58%, 50% 100%, 0 58%, 0 14%)' }}
      className="grid place-items-center px-3 text-center text-[11px] font-semibold leading-tight text-ink-80"
    >
      {issue.opponent}
    </span>
  );
}

export default function Countdown({ issue, onZero }: { issue: Issue; onZero(): void }) {
  const target = Date.parse(issue.publish_at);
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    let fired = false;
    const tick = () => {
      const ms = target - Date.now();
      setLeft(ms);
      if (ms <= 0 && !fired) { fired = true; onZero(); }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target, onZero]);

  const stadium = isPlaceholder(issue.stadium) ? '' : ` · ${issue.stadium}`;

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#f4f3f0_0%,#dfddd9_100%)] text-ink">
      <header className="flex items-center gap-5 pt-6 sm:gap-7 sm:pt-7">
        <div className="h-px flex-1 bg-black/20" />
        <img src="/brand/symbol-ink.png" alt="FC Kalamata" className="h-10 w-auto sm:h-12" />
        <div className="h-px flex-1 bg-black/20" />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-8 sm:gap-12 sm:px-[clamp(24px,6vw,112px)]">
        <div className="flex flex-col items-center justify-center gap-8 lg:flex-row lg:gap-[clamp(32px,6vw,88px)]">
          <div className="flex items-center gap-5 sm:gap-8">
            <img src="/brand/crest.png" alt="Καλαμάτα" className="w-auto drop-shadow-md" style={{ height: 'clamp(96px, 14vw, 210px)' }} />
            <div className="h-14 w-px bg-black/20 sm:h-24" />
            <OpponentCrest issue={issue} height="clamp(96px, 14vw, 210px)" />
          </div>
          <h1 className="m-0 text-center font-brand text-[clamp(44px,13vw,64px)] font-extrabold leading-[0.88] tracking-[-0.035em] text-ink sm:text-[clamp(68px,10vw,112px)] lg:text-left">
            MATCH<br />PROGRAMME
          </h1>
        </div>

        <div className="rounded-2xl border border-black/[0.08] bg-white/85 px-8 py-5 text-center shadow-[0_14px_40px_rgba(35,31,32,0.08)] backdrop-blur-xl">
          <span className="block text-[11px] font-bold uppercase tracking-widest text-gold-text">
            Διαθέσιμο σε
          </span>
          <p role="timer" aria-live="off" className="m-0 mt-1 font-brand text-[28px] font-extrabold tabular-nums tracking-tight text-ink sm:text-[38px]">
            {left === null ? '\u00a0' : durationText(left)}
          </p>
        </div>

        <div className="flex flex-col items-center gap-3 text-center">
          {issue.countdown_sponsor_url && <img src={issue.countdown_sponsor_url} alt="Χορηγός" className="h-10 w-auto" />}
          <p className="m-0 text-sm font-medium text-ink-60">{issue.matchday}η αγωνιστική · {issue.competition}{stadium}</p>
        </div>
      </main>

      <div className="flex justify-center px-4 pb-5 sm:justify-end sm:px-[clamp(24px,6vw,112px)]">
        <Link href="/archive" className="rounded-full border border-black/15 bg-white/75 px-4 py-2 text-xs font-semibold text-ink no-underline shadow-sm hover:bg-white transition">
          Προηγούμενα τεύχη
        </Link>
      </div>
      <div aria-hidden="true" className="stripes-band h-10 sm:h-14" />
      <div aria-hidden="true" className="h-[5px] bg-gold" />
    </div>
  );
}
