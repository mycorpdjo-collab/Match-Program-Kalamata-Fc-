'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { durationText, fixtureTitle, shortDateTime } from '@/lib/format';
import type { PageDef } from '@/lib/paginator';
import type { Issue, IssuePhase } from '@/lib/types';
import { OpponentCrest } from './Countdown';

const Reader = dynamic(() => import('@/components/reader/Reader'), { ssr: false });

interface Props {
  issue: Issue;
  pages: PageDef[];
  toc: { title: string; page: number }[];
  phase: IssuePhase;
}

export default function EmbedReader({ issue, pages, toc, phase }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isScheduled, setIsScheduled] = useState(phase === 'scheduled');
  const target = Date.parse(issue.publish_at);
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!isScheduled) return;
    let fired = false;
    const tick = () => {
      const ms = target - Date.now();
      setLeft(ms);
      if (ms <= 0 && !fired) {
        fired = true;
        setIsScheduled(false);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target, isScheduled]);

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      if (containerRef.current?.requestFullscreen) {
        containerRef.current.requestFullscreen().catch(() => {
          window.open(`/issue/${issue.number}`, '_blank');
        });
      } else {
        window.open(`/issue/${issue.number}`, '_blank');
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => undefined);
    }
  }, [issue.number]);

  return (
    <div
      ref={containerRef}
      className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-stage text-ink select-none"
    >
      {isScheduled ? (
        <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_45%,#f4f3f0_0%,#dfddd9_100%)] p-6 text-center">
          <div className="flex items-center justify-center gap-5 mb-5">
            <img src="/brand/crest.png" alt="Καλαμάτα" className="h-16 w-auto" />
            <span className="h-8 w-px bg-black/15" />
            <OpponentCrest issue={issue} height="64px" />
          </div>

          <h2 className="font-brand text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            {fixtureTitle(issue)}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-ink-60">
            {issue.matchday}η αγωνιστική · {issue.competition} · {shortDateTime(issue.kickoff_at)}
          </p>

          <div className="mt-6 rounded-2xl border border-black/10 bg-white px-7 py-4 shadow-md">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-gold-text">
              Διαθέσιμο σε
            </span>
            <span className="mt-1 block font-brand text-2xl font-extrabold tabular-nums text-ink sm:text-3xl">
              {left !== null && left > 0 ? durationText(left) : 'Άνοιγμα…'}
            </span>
          </div>
        </div>
      ) : (
        <Reader
          issue={issue}
          pages={pages}
          toc={toc}
          embedded
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          externalUrl={`/issue/${issue.number}`}
        />
      )}
    </div>
  );
}
