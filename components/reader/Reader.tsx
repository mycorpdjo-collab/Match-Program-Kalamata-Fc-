'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackCover, CoverFront, PageView } from '@/components/pages/Pages';
import { Icon } from '@/components/ui/Icon';
import { ScaledPage } from '@/components/ui/ScaledPage';
import { durationText, fixtureTitle, shortDateTime } from '@/lib/format';
import type { PageDef } from '@/lib/paginator';
import { collectLinks, renderTextures, type LinkRegion, type TextureSet } from '@/lib/textures';
import type { Issue } from '@/lib/types';
import { TextureSheet } from './TextureSheet';

interface BookState {
  turned: number;
  closed: boolean;
  label: { text: string; aria: string };
  zoomed: boolean;
  sound: boolean;
  pages: number[];
  portrait: boolean;
}
interface BookApi {
  next(): void; prev(): void; goTo(p: number): void; open(): void; toStart(): void; zoomOut(): void;
  setSound(on: boolean): void; focus(): void; destroy(): void;
}

export interface ReaderProps {
  issue: Issue;
  pages: PageDef[];
  toc: { title: string; page: number }[];
  /** Play the cover-opening once (first unlock on this device). */
  intro?: boolean;
  /** Admin preview: no analytics, no hash updates. */
  preview?: boolean;
  /** Textures generated elsewhere (admin preview). */
  textures?: TextureSet | null;
  /** Render inside a box instead of the full window. */
  embedded?: boolean;
  /** Optional fullscreen handler when rendered inside /embed. */
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
  externalUrl?: string;
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function sessionId() {
  try {
    let id = sessionStorage.getItem('kfc_sid');
    if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('kfc_sid', id); }
    return id;
  } catch {
    return 'anon';
  }
}

function hashPage(): number | null {
  const m = typeof location !== 'undefined' ? location.hash.match(/^#page-(\d+)$/) : null;
  return m ? Number(m[1]) : null;
}

interface ScrollCategory {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
}

const SCROLL_CATEGORIES: ScrollCategory[] = [
  { id: 'cover', title: 'Εξώφυλλο', subtitle: 'Match Programme', badge: 'Cover' },
  { id: 'page-1', title: 'Εισαγωγή', subtitle: 'Χαιρετισμός & Περιεχόμενα', badge: '1–3' },
  { id: 'page-4', title: 'Η Αποστολή', subtitle: 'Ρόστερ ποδοσφαιριστών', badge: '4–5' },
  { id: 'page-6', title: 'Μεταγραφές & Επιτελείο', subtitle: 'Νέα αποκτήματα & Διοίκηση', badge: '6–7' },
  { id: 'page-8', title: 'Αγώνας & Στατιστικά', subtitle: 'Προηγ. ματς & Αριθμοί σεζόν', badge: '8–9' },
  { id: 'page-10', title: 'Πρόγραμμα & Βαθμολογία', subtitle: 'Αγωνιστική Super League', badge: '10–11' },
  { id: 'page-12', title: 'Οι Αναμετρήσεις', subtitle: 'Προϊστορία αναμετρήσεων', badge: '12–13' },
  { id: 'page-14', title: 'Χορηγοί & Ραντεβού', subtitle: 'Συνεργάτες & Εισιτήρια', badge: '14–16' },
];

export default function Reader({
  issue,
  pages,
  toc,
  intro = false,
  preview = false,
  textures: given = null,
  embedded = false,
  onToggleFullscreen,
  isFullscreen = false,
  externalUrl,
}: ReaderProps) {
  void intro;
  const m = issue.page_manifest;
  const total = m?.pages?.length || pages.length;
  const sheetRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<BookApi | null>(null);
  const [mode, setMode] = useState<'pending' | '3d' | '2d'>('pending');
  const [progress, setProgress] = useState(0);
  const [book, setBook] = useState<BookState | null>(null);
  const [reading, setReading] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | 'scroll'>('3d');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [thumbs, setThumbs] = useState(false);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState('');
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [tex, setTex] = useState<TextureSet | null>(given);
  const [canFullscreen, setCanFullscreen] = useState(false);

  const [turned2d, setTurned2d] = useState(0);

  useEffect(() => {
    setCanFullscreen(!!document.fullscreenEnabled);
    const t = setInterval(() => setNow(Date.now()), 30000);
    const on = () => setOffline(!navigator.onLine);
    on();
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => { clearInterval(t); window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);

  // ---------- choose renderer & build textures ----------
  useEffect(() => {
    let cancelled = false;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const reduce2d = conn?.saveData || !hasWebGL();
    const start = hashPage() ?? 0;

    if (reduce2d) {
      setMode('2d');
      setTurned2d(start <= 0 ? 0 : Math.floor(start / 2) + 1);
      return;
    }

    (async () => {
      const sheet = sheetRef.current;
      if (!sheet) return;
      await (document.fonts?.ready ?? Promise.resolve());
      const links: Record<number, LinkRegion[]> = collectLinks(sheet);
      let set = given;
      const manifest = issue.page_manifest;
      if (!set && manifest && manifest.pages?.length > 0) {
        const { getFontEmbedCSS, toJpeg, toPng } = await import('html-to-image');
        const coverEl = sheet.querySelector<HTMLElement>('[data-tex="cover"]');
        const coverMaskEl = sheet.querySelector<HTMLElement>('[data-tex="cover-mask"]');
        const backEl = sheet.querySelector<HTMLElement>('[data-tex="back"]');

        let cover = '';
        let coverMask = '';
        let back = manifest.back;

        if (coverEl) {
          const fontEmbedCSS = await getFontEmbedCSS(sheet).catch(() => '');
          const base = { pixelRatio: 1024 / 495, width: 495, height: 700, fontEmbedCSS, cacheBust: false, skipAutoScale: true, backgroundColor: '#231f20' };
          cover = await toJpeg(coverEl, { ...base, quality: 0.92 });
          if (coverMaskEl) coverMask = await toPng(coverMaskEl, base);
          if (backEl && (!back || !back.startsWith('http'))) back = await toJpeg(backEl, { ...base, quality: 0.92 });
        }

        set = {
          pages: manifest.pages,
          cover: cover || manifest.cover || manifest.pages[0],
          coverMask: coverMask || manifest.coverMask || '',
          back: back || manifest.back || manifest.pages[manifest.pages.length - 1],
        };
      }
      if (!set) {
        set = await renderTextures(sheet, { width: 1024, onProgress: (d, t) => !cancelled && setProgress(d / t) });
      }
      if (cancelled) return;
      setTex(set);
      const { mountBook } = await import('@/lib/book-engine');
      if (cancelled || !stageRef.current) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const api = mountBook(stageRef.current, {
        textures: set,
        stage: '#e9e8e8',
        reducedMotion: reduce,
        toolbarSpace: 0.07,
        initialPage: start > 0 ? start : 0,
        links,
        onLink: (g: LinkRegion) => {
          if (g.page) apiRef.current?.goTo(g.page);
          else if (g.href) window.open(g.href, '_blank', 'noopener');
        },
        onChange: (s: BookState) => setBook(s),
        onContextLost: () => { apiRef.current?.destroy(); apiRef.current = null; setMode('2d'); },
      }) as BookApi;
      apiRef.current = api;
      setMode('3d');
    })().catch((err) => {
      console.error(err);
      if (!cancelled) setMode('2d');
    });

    return () => {
      cancelled = true;
      apiRef.current?.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const portrait2d = typeof window !== 'undefined' && window.innerWidth < window.innerHeight * 0.78;
  const visible: number[] = useMemo(() => {
    if (mode === '3d') return book?.pages ?? [];
    if (turned2d === 0) return [];
    const l = 2 * (turned2d - 1), r = l + 1;
    return [l, r].filter((p) => p >= 1 && p <= total);
  }, [mode, book, turned2d, total]);

  const closed = mode === '3d' ? book?.closed ?? true : turned2d === 0;
  const label = mode === '3d'
    ? book?.label.text ?? 'Εξώφυλλο'
    : visible.length === 0 ? 'Εξώφυλλο' : `Σελ. ${visible.join('–')} / ${total}`;
  const aria = visible.length === 0 ? 'Εξώφυλλο' : visible.length === 1 ? `Σελίδα ${visible[0]} από ${total}` : `Σελίδες ${visible[0]} και ${visible[1]} από ${total}`;

  const next = useCallback(() => {
    if (mode === '3d') apiRef.current?.next();
    else setTurned2d((t) => Math.min(total / 2 + 1, t + 1));
  }, [mode, total]);
  const prev = useCallback(() => {
    if (mode === '3d') apiRef.current?.prev();
    else setTurned2d((t) => Math.max(0, t - 1));
  }, [mode]);
  const goTo = useCallback((p: number) => {
    setThumbs(false); setMenu(false);
    if (mode === '3d') apiRef.current?.goTo(p);
    else setTurned2d(p <= 0 ? 0 : Math.floor(p / 2) + 1);
  }, [mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setReading(false); setThumbs(false); setMenu(false); apiRef.current?.zoomOut(); }
      if (mode !== '2d' && !reading) return;
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, reading, next, prev]);

  useEffect(() => {
    if (preview) return;
    const first = visible[0];
    const url = first ? `#page-${first}` : location.pathname + location.search;
    history.replaceState(null, '', url);
    if (!visible.length) return;
    const t = setTimeout(() => {
      visible.forEach((p) => {
        fetch('/api/pageview', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ issueId: issue.id, page: p, sessionId: sessionId() }),
          keepalive: true,
        }).catch(() => undefined);
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [visible, preview, issue.id]);

  const [activeCategory, setActiveCategory] = useState<string>('cover');
  const [glassMenuOpen, setGlassMenuOpen] = useState(false);
  const scrollFeedRef = useRef<HTMLDivElement>(null);

  const handleScrollFeed = (e: React.UIEvent<HTMLDivElement>) => {
    const container = e.currentTarget;
    const top = container.scrollTop + 160;
    for (let i = SCROLL_CATEGORIES.length - 1; i >= 0; i--) {
      const cat = SCROLL_CATEGORIES[i];
      const el = document.getElementById(`section-${cat.id}`);
      if (el && el.offsetTop <= top) {
        setActiveCategory(cat.id);
        break;
      }
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(`section-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      setActiveCategory(id);
    }
    setGlassMenuOpen(false);
  };

  const onPageClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a[data-page]') as HTMLAnchorElement | null;
    if (a) {
      e.preventDefault();
      const p = Number(a.dataset.page);
      if (viewMode === 'scroll') {
        scrollToSection(`page-${p}`);
      } else {
        goTo(p);
        setReading(false);
      }
    }
  };

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2400); };

  const downloadPdf = async () => {
    setMenu(false);
    if (exportingPdf) return;
    setExportingPdf(true);
    showToast('Προετοιμασία PDF…');
    try {
      const { exportIssueToPdf } = await import('@/lib/pdf');
      const ok = await exportIssueToPdf(issue, tex, (msg) => showToast(msg));
      if (ok) showToast('Η λήψη του PDF ολοκληρώθηκε');
    } catch (err) {
      console.error('PDF generation error:', err);
      showToast('Άνοιγμα εκτύπωσης…');
      if (typeof window !== 'undefined') window.print();
    } finally {
      setExportingPdf(false);
    }
  };

  const share = async () => {
    setMenu(false);
    const url = `${location.origin}/issue/${issue.number}${visible[0] ? `#page-${visible[0]}` : ''}`;
    try { await navigator.clipboard.writeText(url); showToast('Ο σύνδεσμος αντιγράφηκε'); } catch { showToast(url); }
  };

  const fullscreen = () => {
    setMenu(false);
    if (onToggleFullscreen) return onToggleFullscreen();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => undefined);
  };

  const expires = Date.parse(issue.expires_at);
  const availability = expires - now < 86400000 && expires > now ? `Λήγει σε ${durationText(expires - now)}` : now > expires ? 'Αρχείο' : `Έως ${shortDateTime(issue.expires_at)}`;

  const pageByNumber = (n: number) => pages.find((p) => p.number === n);

  /* Unified minimal top header bar shared cleanly across 3D and embedded modes */
  const renderTopHeader = (isScrollMode: boolean) => (
    <header className="relative z-30 flex items-center justify-between gap-3 border-b border-black/[0.07] bg-white/80 px-3.5 py-2.5 backdrop-blur-xl sm:px-6">
      <div className="flex items-center gap-2.5 min-w-0">
        <img src="/brand/symbol-ink.png" alt="FC Kalamata" className="h-6 w-auto flex-none sm:h-7" />
        <div className="min-w-0 leading-tight">
          <span className="block font-brand text-xs font-extrabold tracking-tight text-ink truncate sm:text-sm">
            {fixtureTitle(issue)}
          </span>
          <span className="block text-[11px] text-ink-60 truncate">
            {issue.matchday}η αγωνιστική {!embedded && <span className="hidden md:inline">· {availability}</span>}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-none">
        {/* Sleek Segmented Control: 3D vs Reading Scroll */}
        <div role="group" aria-label="Τρόπος προβολής" className="inline-flex rounded-full bg-black/[0.06] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
              !isScrollMode ? 'bg-white text-ink shadow-sm' : 'text-ink-60 hover:text-ink'
            }`}
          >
            <Icon name="book" size={14} />
            <span className="hidden xs:inline">3D</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('scroll')}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
              isScrollMode ? 'bg-white text-ink shadow-sm' : 'text-ink-60 hover:text-ink'
            }`}
          >
            <Icon name="scroll" size={14} />
            <span className="hidden xs:inline">Κύλιση</span>
          </button>
        </div>

        <button
          type="button"
          onClick={downloadPdf}
          disabled={exportingPdf}
          className="flex h-8 items-center gap-1.5 rounded-full bg-ink px-3 text-xs font-semibold text-white shadow-sm hover:bg-black active:scale-95 transition disabled:opacity-50"
          title="Λήψη PDF"
        >
          <Icon name="download" size={14} />
          <span>PDF</span>
        </button>

        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="grid h-8 w-8 place-items-center rounded-full border border-black/15 bg-white text-ink hover:bg-neutral-50 transition"
            title={isFullscreen ? 'Έξοδος από πλήρη οθόνη' : 'Πλήρης οθόνη'}
            aria-label={isFullscreen ? 'Έξοδος από πλήρη οθόνη' : 'Πλήρης οθόνη'}
          >
            <Icon name={isFullscreen ? 'exitFullscreen' : 'fullscreen'} size={15} />
          </button>
        )}

        {externalUrl && (
          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="grid h-8 w-8 place-items-center rounded-full border border-black/15 bg-white text-ink hover:bg-neutral-50 transition"
            title="Άνοιγμα σε νέα καρτέλα"
            aria-label="Άνοιγμα σε νέα καρτέλα"
          >
            <Icon name="external" size={14} />
          </a>
        )}
      </div>
    </header>
  );

  return (
    <div className={`relative flex flex-col overflow-hidden bg-[radial-gradient(circle_at_50%_45%,#f4f3f0_0%,#dfddd9_100%)] text-ink ${embedded ? 'h-full min-h-[480px]' : 'h-[100dvh] min-h-[560px]'}`}>
      <TextureSheet ref={sheetRef} issue={issue} pages={pages} toc={toc} />

      {renderTopHeader(false)}

      {offline && (
        <p role="status" className="relative z-20 mx-auto mt-2 rounded-full bg-ink px-4 py-1.5 text-center text-xs font-medium text-white shadow">
          Χωρίς σύνδεση — οι φορτωμένες σελίδες παραμένουν διαθέσιμες
        </p>
      )}

      {/* 3D stage */}
      <div ref={stageRef} className={`absolute inset-0 z-10 ${mode === '3d' ? '' : 'pointer-events-none'}`} />

      {mode === 'pending' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-6 px-4">
          <div className="pointer-events-none w-[min(44vw,240px)] rounded-md shadow-2xl overflow-hidden opacity-95">
            <ScaledPage><CoverFront issue={issue} /></ScaledPage>
          </div>
          <div className="flex flex-col items-center gap-2">
            <div role="progressbar" aria-label="Φόρτωση σελίδων" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="h-[3px] w-[180px] overflow-hidden rounded-full bg-black/10">
              <div className="h-full rounded-full bg-ink transition-[width]" style={{ width: `${Math.max(8, progress * 100)}%` }} />
            </div>
            <span className="text-[11px] font-medium text-ink-60">Προετοιμασία 3D τεύχους…</span>
          </div>
        </div>
      )}

      {mode === '2d' && (
        <Flat2D issue={issue} pages={pages} toc={toc} turned={turned2d} total={total} onNext={next} onPrev={prev} onClick={onPageClick} portrait={portrait2d} />
      )}

      <div className="sr-only" aria-live="polite">
        <p>{aria}</p>
        {visible.map((n) => {
          const pg = pageByNumber(n);
          return pg ? <div key={n}><PageView issue={issue} page={pg} toc={toc} fluid /></div> : null;
        })}
      </div>

      {/* Bottom Controls */}
      <div className="pointer-events-none relative z-20 mt-auto flex flex-col items-center gap-2 px-4 pb-5">
        {closed && mode !== 'pending' && (
          <div className="pointer-events-auto flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => (mode === '3d' ? apiRef.current?.open() : setTurned2d(1))}
              className="flex h-11 items-center gap-2 rounded-full bg-ink px-7 text-sm font-semibold text-white shadow-[0_12px_30px_rgba(0,0,0,0.22)] hover:bg-black active:scale-95 transition"
            >
              <span>Άνοιγμα Προγράμματος</span>
              <Icon name="next" size={16} />
            </button>
            <p className="text-[11px] font-medium text-ink/60">
              ή σύρετε τη δεξιά άκρη του εξωφύλλου
            </p>
          </div>
        )}

        {!closed && (
          <nav
            aria-label="Πλοήγηση βιβλίου"
            className="pointer-events-auto relative flex items-center gap-1 rounded-full border border-white/80 bg-white/85 p-1.5 text-xs text-ink shadow-[0_12px_36px_rgba(0,0,0,0.14)] backdrop-blur-2xl"
          >
            <button
              type="button"
              onClick={prev}
              aria-label="Προηγούμενη σελίδα"
              title="Προηγούμενη"
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 active:scale-95 transition"
            >
              <Icon name="prev" size={16} />
            </button>
            <button
              type="button"
              onClick={() => { setThumbs(true); setMenu(false); }}
              aria-label={`${aria} · άνοιγμα μικρογραφιών`}
              title="Όλες οι σελίδες"
              className="h-9 min-w-[96px] whitespace-nowrap rounded-full px-3 text-xs font-semibold tabular-nums hover:bg-black/5 active:scale-95 transition"
            >
              {label}
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Επόμενη σελίδα"
              title="Επόμενη"
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 active:scale-95 transition"
            >
              <Icon name="next" size={16} />
            </button>

            <span aria-hidden="true" className="mx-1 h-4 w-px bg-black/15" />

            {book?.zoomed && (
              <button
                type="button"
                onClick={() => apiRef.current?.zoomOut()}
                title="Σμίκρυνση"
                aria-label="Σμίκρυνση"
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 active:scale-95 transition"
              >
                <Icon name="zoomOut" size={16} />
              </button>
            )}

            {canFullscreen && !embedded && (
              <button
                type="button"
                onClick={fullscreen}
                title="Πλήρης οθόνη"
                aria-label="Πλήρης οθόνη"
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 active:scale-95 transition"
              >
                <Icon name="fullscreen" size={15} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenu((v) => !v)}
              aria-label="Περισσότερα"
              aria-expanded={menu}
              title="Περισσότερα"
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 active:scale-95 transition"
            >
              <Icon name="more" size={16} />
            </button>

            {menu && (
              <div
                role="menu"
                className="absolute bottom-[calc(100%+10px)] right-0 flex min-w-[205px] flex-col rounded-2xl border border-white/80 bg-white/95 p-1.5 text-left text-xs text-ink shadow-[0_16px_45px_rgba(0,0,0,0.18)] backdrop-blur-2xl"
              >
                <button
                  role="menuitem"
                  type="button"
                  className="flex h-9 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-black/5 transition text-left"
                  onClick={() => goTo(pages.find((p) => p.kind === 'section' && p.section === 'contents' && p.part === 1)?.number ?? 1)}
                >
                  <Icon name="read" size={14} />
                  <span>Περιεχόμενα</span>
                </button>
                <button
                  role="menuitem"
                  type="button"
                  className="flex h-9 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-black/5 transition text-left"
                  onClick={share}
                >
                  <Icon name="share" size={14} />
                  <span>Κοινοποίηση σελίδας</span>
                </button>
                {mode === '3d' && (
                  <button
                    role="menuitemcheckbox"
                    aria-checked={!!book?.sound}
                    type="button"
                    className="flex h-9 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-black/5 transition text-left"
                    onClick={() => apiRef.current?.setSound(!book?.sound)}
                  >
                    <Icon name="volume" size={14} />
                    <span>Ήχος: {book?.sound ? 'Ενεργός' : 'Ανενεργός'}</span>
                  </button>
                )}
              </div>
            )}
          </nav>
        )}
      </div>

      {toast && (
        <p role="status" className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink/90 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
          {toast}
        </p>
      )}

      {/* THUMBNAIL GALLERY MODAL */}
      {thumbs && (
        <div role="dialog" aria-modal="true" aria-label="Σελίδες" className="fixed inset-0 z-50 flex flex-col bg-[#f6f5f2]/95 backdrop-blur-2xl">
          <div className="flex items-center justify-between border-b border-black/10 bg-white/70 px-4 py-3 sm:px-8">
            <span className="font-brand text-sm font-bold text-ink">Όλες οι σελίδες</span>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => goTo(1)} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold hover:bg-black/5 transition"><Icon name="first" size={14} />Αρχή</button>
              <button type="button" onClick={() => goTo(total)} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold hover:bg-black/5 transition">Τέλος<Icon name="last" size={14} /></button>
              <button type="button" onClick={() => setThumbs(false)} aria-label="Κλείσιμο" className="grid h-8 w-8 place-items-center rounded-full hover:bg-black/5 transition"><Icon name="close" size={16} /></button>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-2 content-start gap-4 overflow-y-auto p-4 sm:grid-cols-4 md:grid-cols-6 sm:p-8">
            {(m?.pages?.length ? m.pages.map((u, idx) => ({ number: idx + 1, label: `Σελίδα ${idx + 1}`, url: u, def: null })) : pages.map((p) => ({ number: p.number, label: p.label, url: tex?.pages[p.number - 1], def: p }))).map((item) => (
              <button
                type="button"
                key={item.number}
                onClick={() => goTo(item.number)}
                className={`group flex flex-col gap-1.5 text-left text-xs transition ${visible.includes(item.number) ? 'scale-[1.02]' : 'hover:-translate-y-0.5'}`}
              >
                <span className={`block w-full overflow-hidden rounded-lg bg-white shadow-sm ${visible.includes(item.number) ? 'ring-2 ring-ink ring-offset-2' : 'ring-1 ring-black/10 group-hover:shadow-md'}`} style={{ aspectRatio: '495/700' }}>
                  {item.url ? (
                    <img src={item.url} alt="" className="h-full w-full object-cover" />
                  ) : item.def ? (
                    <ScaledPage><PageView issue={issue} page={item.def} toc={toc} /></ScaledPage>
                  ) : null}
                </span>
                <span className="text-ink-60 truncate"><b className="text-ink">{item.number}</b> {item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* CONTINUOUS READING SCROLL MODE */}
      {viewMode === 'scroll' && (
        <div role="region" aria-label="Προβολή συνεχούς κύλισης" className="fixed inset-0 z-40 flex flex-col bg-[#f0efec] text-ink">
          {renderTopHeader(true)}

          <aside
            aria-label="Ενότητες τεύχους"
            className="fixed left-5 top-20 bottom-6 z-30 hidden lg:flex flex-col w-[236px] rounded-2xl border border-white/80 bg-white/80 p-3 shadow-[0_12px_36px_rgba(35,31,32,0.08)] backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between px-2 pb-2 mb-2 border-b border-black/[0.07]">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-gold" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-60">Περιεχόμενα</span>
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-1 overflow-y-auto pr-1 no-scrollbar">
              {SCROLL_CATEGORIES.map((cat) => {
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => scrollToSection(cat.id)}
                    className={`flex items-center justify-between text-left px-3 py-2 rounded-xl transition ${
                      isActive ? 'bg-ink text-white shadow-sm font-semibold' : 'text-ink-80 hover:bg-white'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <span className="block text-xs truncate">{cat.title}</span>
                      <span className={`block text-[10px] truncate ${isActive ? 'text-white/70' : 'text-ink-60'}`}>{cat.subtitle}</span>
                    </div>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded flex-none ${isActive ? 'bg-gold text-ink font-bold' : 'bg-black/[0.05] text-ink-60'}`}>
                      {cat.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Mobile TOC Button & Popover */}
          <div className="fixed bottom-5 left-4 z-40 lg:hidden flex flex-col items-start gap-2">
            {glassMenuOpen && (
              <div className="w-[260px] max-h-[65vh] flex flex-col rounded-2xl border border-white/80 bg-white/95 p-3 shadow-2xl backdrop-blur-2xl overflow-hidden">
                <div className="flex items-center justify-between px-2 pb-2 mb-1.5 border-b border-black/[0.07]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-60">Περιεχόμενα</span>
                  <button type="button" onClick={() => setGlassMenuOpen(false)} className="p-1 text-ink-60 hover:text-ink" aria-label="Κλείσιμο">
                    <Icon name="close" size={14} />
                  </button>
                </div>
                <div className="flex-1 flex flex-col gap-1 overflow-y-auto no-scrollbar">
                  {SCROLL_CATEGORIES.map((cat) => {
                    const isActive = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => scrollToSection(cat.id)}
                        className={`flex items-center justify-between text-left px-3 py-2 rounded-xl transition ${
                          isActive ? 'bg-ink text-white font-semibold' : 'text-ink-80 hover:bg-black/5'
                        }`}
                      >
                        <span className="text-xs truncate pr-2">{cat.title}</span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${isActive ? 'bg-gold text-ink font-bold' : 'bg-black/5 text-ink-60'}`}>{cat.badge}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setGlassMenuOpen(!glassMenuOpen)}
              className="flex items-center gap-2 rounded-full border border-white/80 bg-white/90 px-4 py-2.5 text-xs font-semibold text-ink shadow-lg backdrop-blur-xl active:scale-95 transition"
            >
              <Icon name="layers" size={15} />
              <span>Περιεχόμενα</span>
            </button>
          </div>

          <div
            ref={scrollFeedRef}
            onScroll={handleScrollFeed}
            className="flex-1 overflow-y-auto px-3 py-5 sm:px-6 sm:py-8 lg:pl-[260px] overscroll-contain"
            onClick={onPageClick}
          >
            <div className="mx-auto max-w-[580px] flex flex-col gap-5">
              {/* Front Cover scaled cleanly */}
              <div id="section-cover" className="overflow-hidden rounded-xl bg-ink shadow-lg">
                <ScaledPage><CoverFront issue={issue} /></ScaledPage>
              </div>

              {/* Inside Pages */}
              {m?.pages?.length ? (
                m.pages.map((pageUrl, idx) => (
                  <div key={idx} id={`section-page-${idx + 1}`} className="overflow-hidden rounded-xl bg-white shadow-md">
                    <img src={pageUrl} alt={`Σελίδα ${idx + 1}`} className="w-full h-auto block" />
                  </div>
                ))
              ) : (
                pages.map((p) => (
                  <div key={p.number} id={`section-page-${p.number}`} className="overflow-hidden rounded-xl bg-white shadow-md">
                    <PageView issue={issue} page={p} toc={toc} fluid />
                  </div>
                ))
              )}

              {/* Back Cover scaled cleanly */}
              <div id="section-back-cover" className="overflow-hidden rounded-xl bg-ink shadow-lg">
                {m?.back ? (
                  <img src={m.back} alt="Οπισθόφυλλο" className="w-full h-auto block" />
                ) : (
                  <ScaledPage><BackCover /></ScaledPage>
                )}
              </div>

              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <button
                  type="button"
                  onClick={downloadPdf}
                  disabled={exportingPdf}
                  className="flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white shadow-md hover:bg-black transition"
                >
                  <Icon name="download" size={16} />
                  <span>Λήψη PDF</span>
                </button>
                <div className="flex gap-4 text-xs font-medium text-ink-60">
                  <button type="button" onClick={() => scrollToSection('cover')} className="hover:text-ink hover:underline">Επιστροφή στην αρχή</button>
                  <span>·</span>
                  <button type="button" onClick={() => setViewMode('3d')} className="hover:text-ink hover:underline">Προβολή 3D Βιβλίου</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- 2D fallback */

function Flat2D({ issue, pages, toc, turned, total, onNext, onPrev, onClick, portrait }: {
  issue: Issue; pages: PageDef[]; toc: { title: string; page: number }[]; turned: number; total: number;
  onNext(): void; onPrev(): void; onClick(e: React.MouseEvent): void; portrait: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.8);
  const single = portrait || turned === 0 || turned > total / 2;
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth - 24, h = el.clientHeight - 24;
      setScale(portrait && !(turned === 0 || turned > total / 2) ? w / 495 : Math.min(w / (single ? 495 : 990), h / 700));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [single, portrait, turned, total]);

  const l = 2 * (turned - 1), r = l + 1;
  const get = (n: number) => pages.find((p) => p.number === n);
  let content: React.ReactNode;
  if (turned === 0) content = <CoverFront issue={issue} />;
  else if (turned > total / 2) content = <BackCover />;
  else if (portrait) {
    return (
      <div ref={boxRef} className="absolute inset-x-0 bottom-24 top-16 z-10 overflow-y-auto px-3" onClick={onClick}>
        {[l, r].filter((n) => get(n)).map((n) => (
          <div key={n} className="mx-auto mb-3 overflow-hidden rounded-md bg-white shadow" style={{ width: 495 * scale, height: 700 * scale }}>
            <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}><PageView issue={issue} page={get(n)!} toc={toc} /></div>
          </div>
        ))}
      </div>
    );
  }
  else {
    const pl = get(l);
    const pr = get(r);
    content = (
      <div className="flex">
        {pl ? <PageView issue={issue} page={pl} toc={toc} /> : <div className="kp-page kp-stripes" />}
        {pr && <PageView issue={issue} page={pr} toc={toc} />}
      </div>
    );
  }
  return (
    <div ref={boxRef} className="absolute inset-x-0 bottom-24 top-16 z-10 flex items-center justify-center" onClick={onClick}>
      <div style={{ width: (single ? 495 : 990) * scale, height: 700 * scale }} className="relative rounded-sm shadow-[0_18px_36px_-18px_rgba(35,31,32,0.45)]">
        <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}>{content}</div>
        {turned > 0 && <button type="button" onClick={onPrev} aria-label="Προηγούμενη" className="absolute inset-y-0 left-0 w-1/4" />}
        {turned <= total / 2 && <button type="button" onClick={onNext} aria-label="Επόμενη" className="absolute inset-y-0 right-0 w-1/4" />}
      </div>
    </div>
  );
}
