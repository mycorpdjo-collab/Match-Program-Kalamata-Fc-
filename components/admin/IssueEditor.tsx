'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMemo, useRef, useState, useEffect } from 'react';
import { BackCover, CoverFront, PageView } from '@/components/pages/Pages';
import { TextureSheet } from '@/components/reader/TextureSheet';
import { Icon } from '@/components/ui/Icon';
import { ScaledPage } from '@/components/ui/ScaledPage';
import { fromAthensInput, toAthensInput } from '@/lib/athens-time';
import { fixtureTitle, issueLabel, phaseOf, PLACEHOLDER } from '@/lib/format';
import { paginate, tableOfContents } from '@/lib/paginator';
import { SECTION_SCHEMA } from '@/lib/schema';
import type { Issue, PageManifest, Section, SectionType } from '@/lib/types';
import { cropToRatio, rid, uploadBlob } from '@/lib/upload';
import { useAdmin } from './AdminShell';
import { FieldEditor, ImageField, inputCls } from './FieldEditor';

const Reader = dynamic(() => import('@/components/reader/Reader'), { ssr: false });

export const PHASE_LABEL = {
  draft: 'Πρόχειρο',
  scheduled: 'Προγραμματισμένο',
  live: 'Ενεργό (Live)',
  archived: 'Αρχείο',
} as const;

export default function IssueEditor({ initial }: { initial: Issue }) {
  const { db } = useAdmin();
  const [issue, setIssue] = useState<Issue>(initial);
  const [saved, setSaved] = useState<string>(JSON.stringify(initial));

  // Page selection: 0 is Hard Cover, 1..N are inside pages, N+1 is Back Cover
  const [activePageNum, setActivePageNum] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [preview3d, setPreview3d] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bgBusy, setBgBusy] = useState(false);

  // PDF import state
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<{ current: number; total: number; message: string } | null>(null);
  const [pdfError, setPdfError] = useState('');

  // File input refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addPageInputRef = useRef<HTMLInputElement>(null);
  const replacePageInputRef = useRef<HTMLInputElement>(null);
  const [replacingIdx, setReplacingIdx] = useState<number | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const dirty = JSON.stringify(issue) !== saved;
  const pages = useMemo(() => paginate(issue), [issue]);
  const toc = useMemo(() => tableOfContents(issue, pages), [issue, pages]);
  const phase = phaseOf(issue);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = <K extends keyof Issue>(k: K, v: Issue[K]) => setIssue((i) => ({ ...i, [k]: v }));

  const setSection = (type: SectionType, patch: Partial<Section>) =>
    setIssue((i) => ({
      ...i,
      sections: i.sections.map((s) => (s.type === type ? ({ ...s, ...patch } as Section) : s)),
    }));

  const save = async (extra: Partial<Issue> = {}) => {
    setSaving(true);
    setMsg('');
    const next = { ...issue, ...extra };
    const { id, created_at: _c, ...rest } = next;
    void _c;
    const { error } = await db.from('issues').update(rest).eq('id', id);
    setSaving(false);
    if (error) {
      setMsg(`Η αποθήκευση απέτυχε: ${error.message}`);
      return false;
    }
    setIssue(next);
    setSaved(JSON.stringify(next));
    setMsg('Αποθηκεύτηκε');
    setTimeout(() => setMsg(''), 2500);
    return true;
  };

  const manifestPages = useMemo(() => issue.page_manifest?.pages || [], [issue.page_manifest?.pages]);
  const isManifestMode = manifestPages.length > 0;
  const insidePageCount = isManifestMode ? manifestPages.length : pages.length;

  const handleAddPageImage = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Παρακαλούμε επιλέξτε αρχείο εικόνας (PNG, JPG, WebP).');
      return;
    }
    setSaving(true);
    setMsg('Προσθήκη σελίδας…');
    try {
      const blob = await cropToRatio(file, 495 / 700);
      const url = await uploadBlob(db, `issues/${issue.id}/pages/${rid()}.jpg`, blob);

      const currentPages = isManifestMode ? [...manifestPages] : pages.map(() => '');
      const updated = [...currentPages, url];
      if (updated.length % 2 === 1) updated.push(url);

      const manifest: PageManifest = {
        version: Date.now().toString(36),
        cover: '',
        coverMask: '',
        pages: updated,
        back: '',
      };
      set('page_manifest', manifest);
      setActivePageNum(updated.length);
      setMsg('Η νέα σελίδα προστέθηκε');
    } catch (err) {
      console.error(err);
      alert('Η προσθήκη της σελίδας απέτυχε.');
    } finally {
      setSaving(false);
      setTimeout(() => setMsg(''), 2500);
    }
  };

  const handleReplacePageImage = async (index: number, file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Παρακαλούμε επιλέξτε αρχείο εικόνας (PNG, JPG, WebP).');
      return;
    }
    setSaving(true);
    setMsg(`Ενημέρωση σελίδας ${index + 1}…`);
    try {
      const blob = await cropToRatio(file, 495 / 700);
      const url = await uploadBlob(db, `issues/${issue.id}/pages/${rid()}.jpg`, blob);

      const currentPages = isManifestMode ? [...manifestPages] : pages.map(() => '');
      currentPages[index] = url;

      const manifest: PageManifest = {
        version: Date.now().toString(36),
        cover: '',
        coverMask: '',
        pages: currentPages,
        back: '',
      };
      set('page_manifest', manifest);
      setMsg(`Η σελίδα ${index + 1} ενημερώθηκε`);
    } catch (err) {
      console.error(err);
      alert('Η ενημέρωση της σελίδας απέτυχε.');
    } finally {
      setSaving(false);
      setReplacingIdx(null);
      setTimeout(() => setMsg(''), 2500);
    }
  };

  const handleDeletePage = (index: number) => {
    if (!confirm(`Σίγουρα θέλετε να διαγράψετε τη σελίδα ${index + 1};`)) return;
    const currentPages = [...manifestPages];
    currentPages.splice(index, 1);
    const manifest: PageManifest = {
      version: Date.now().toString(36),
      cover: '',
      coverMask: '',
      pages: currentPages,
      back: '',
    };
    set('page_manifest', manifest);
    if (activePageNum > currentPages.length) setActivePageNum(currentPages.length);
    setMsg(`Η σελίδα ${index + 1} διαγράφηκε`);
    setTimeout(() => setMsg(''), 2500);
  };

  const handleMovePage = (index: number, direction: 'prev' | 'next') => {
    const currentPages = [...manifestPages];
    const target = direction === 'prev' ? index - 1 : index + 1;
    if (target < 0 || target >= currentPages.length) return;
    const temp = currentPages[index];
    currentPages[index] = currentPages[target];
    currentPages[target] = temp;
    const manifest: PageManifest = {
      version: Date.now().toString(36),
      cover: '',
      coverMask: '',
      pages: currentPages,
      back: '',
    };
    set('page_manifest', manifest);
    setActivePageNum(target + 1);
  };

  const handlePdfFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('Παρακαλούμε επιλέξτε ένα έγκυρο αρχείο PDF.');
      return;
    }
    setPdfBusy(true);
    setPdfError('');
    setPdfProgress({ current: 0, total: 100, message: 'Φόρτωση PDF…' });
    try {
      const { convertPdfToBook } = await import('@/lib/pdf-to-book');
      const book = await convertPdfToBook(file, (current, total, message) => {
        setPdfProgress({ current, total, message });
      });

      const manifest: PageManifest = {
        version: Date.now().toString(36),
        cover: '',
        coverMask: '',
        pages: book.pages,
        back: '',
      };

      set('page_manifest', manifest);
      setActivePageNum(1);
      setSettingsOpen(false);
      setMsg(`Μετατράπηκαν ${book.totalPdfPages} σελίδες PDF`);
    } catch (err) {
      console.error('PDF conversion failed', err);
      setPdfError(err instanceof Error ? err.message : 'Σφάλμα μετατροπής PDF');
    } finally {
      setPdfBusy(false);
      setPdfProgress(null);
    }
  };

  const removeBg = async () => {
    if (!issue.cover_photo_url) return;
    setBgBusy(true);
    setMsg('');
    try {
      const { data } = await db.auth.getSession();
      const res = await fetch('/api/admin/remove-bg', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token}` },
        body: JSON.stringify({ imageUrl: issue.cover_photo_url, issueId: issue.id }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      set('cover_cutout_url', out.url);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Η αφαίρεση φόντου απέτυχε.');
    } finally {
      setBgBusy(false);
    }
  };

  const currentInsideIndex = activePageNum - 1;
  const currentTemplatePage = !isManifestMode && currentInsideIndex >= 0 && currentInsideIndex < pages.length ? pages[currentInsideIndex] : null;
  const currentSection = currentTemplatePage && currentTemplatePage.kind === 'section' ? issue.sections.find((s) => s.type === currentTemplatePage.section) : null;

  const pageList = useMemo(() => {
    const list: { num: number; label: string; sub?: string }[] = [];
    list.push({ num: 0, label: 'Εξώφυλλο', sub: 'Hard Cover' });
    if (isManifestMode) {
      manifestPages.forEach((_, idx) => {
        list.push({ num: idx + 1, label: `Σελίδα ${idx + 1}`, sub: (idx + 1) % 2 === 1 ? 'Δεξιά' : 'Αριστερά' });
      });
    } else {
      pages.forEach((p) => {
        list.push({ num: p.number, label: `Σελίδα ${p.number}`, sub: p.label });
      });
    }
    list.push({ num: insidePageCount + 1, label: 'Οπισθόφυλλο', sub: 'Back Cover' });
    return list;
  }, [isManifestMode, manifestPages, pages, insidePageCount]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <TextureSheet ref={sheetRef} issue={issue} pages={pages} toc={toc} />

      {/* TOP BAR */}
      <div className="flex flex-col gap-4 border-b border-black/[0.08] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-ink-60 mb-1">
            <Link href="/admin" className="hover:text-ink font-semibold flex items-center gap-1 no-underline">
              <Icon name="prev" size={14} />
              <span>Τεύχη</span>
            </Link>
            <span>/</span>
            <span>{issueLabel(issue)} · {issue.matchday}η αγωνιστική</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-brand text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              {issue.opponent ? fixtureTitle(issue) : 'Νέο Match Programme'}
            </h1>
            <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-semibold text-ink-80">
              {PHASE_LABEL[phase]}
            </span>
            {dirty && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                Μη αποθηκευμένες αλλαγές
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {msg && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
              <Icon name="check" size={14} />
              {msg}
            </span>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 text-xs font-semibold text-ink hover:bg-neutral-50 transition"
          >
            <Icon name="settings" size={15} />
            <span>Ρυθμίσεις</span>
          </button>

          <Link
            href="/admin/embed"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 text-xs font-semibold text-ink hover:bg-neutral-50 transition no-underline"
          >
            <Icon name="code" size={15} />
            <span>Embed</span>
          </Link>

          <button
            type="button"
            onClick={() => setPreview3d(true)}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 text-xs font-semibold text-ink hover:bg-neutral-50 transition"
          >
            <Icon name="eye" size={15} />
            <span>Προβολή 3D</span>
          </button>

          <button
            type="button"
            onClick={() => save()}
            disabled={saving}
            className="flex h-10 items-center gap-2 rounded-xl bg-ink px-5 text-xs font-semibold text-white shadow-sm hover:bg-black transition active:scale-[0.98] disabled:opacity-50"
          >
            <Icon name="check" size={15} />
            <span>{saving ? 'Αποθήκευση…' : 'Αποθήκευση'}</span>
          </button>
        </div>
      </div>

      {/* PAGE-BY-PAGE NAVIGATOR */}
      <div className="mt-5 rounded-2xl border border-black/[0.07] bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
        <div className="flex items-center justify-between gap-3 mb-2.5 px-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-ink-60 text-[11px]">
              Σελίδες τεύχους
            </span>
            <span className="font-semibold text-ink">
              · {activePageNum === 0 ? 'Εξώφυλλο' : activePageNum === insidePageCount + 1 ? 'Οπισθόφυλλο' : `Σελίδα ${activePageNum} από ${insidePageCount}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={activePageNum === 0}
              onClick={() => setActivePageNum((n) => Math.max(0, n - 1))}
              className="flex h-8 items-center gap-1 rounded-lg border border-black/15 px-2.5 text-xs font-semibold text-ink hover:bg-neutral-50 disabled:opacity-30 transition"
            >
              <Icon name="prev" size={13} />
              <span className="hidden sm:inline">Προηγούμενη</span>
            </button>
            <button
              type="button"
              disabled={activePageNum >= insidePageCount + 1}
              onClick={() => setActivePageNum((n) => Math.min(insidePageCount + 1, n + 1))}
              className="flex h-8 items-center gap-1 rounded-lg border border-black/15 px-2.5 text-xs font-semibold text-ink hover:bg-neutral-50 disabled:opacity-30 transition"
            >
              <span className="hidden sm:inline">Επόμενη</span>
              <Icon name="next" size={13} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto py-1 no-scrollbar">
          {pageList.map((p) => {
            const isActive = activePageNum === p.num;
            return (
              <button
                key={p.num}
                type="button"
                onClick={() => setActivePageNum(p.num)}
                className={`flex flex-col items-start flex-none rounded-xl px-3.5 py-2 text-left transition min-w-[104px] ${
                  isActive
                    ? 'bg-ink text-white shadow-sm'
                    : 'bg-[#f6f5f2] border border-black/[0.06] text-ink hover:bg-neutral-200/70'
                }`}
              >
                <span className="font-bold text-xs truncate w-full">{p.label}</span>
                <span className={`text-[10px] truncate w-full ${isActive ? 'text-gold' : 'text-ink-60'}`}>
                  {p.sub}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => addPageInputRef.current?.click()}
            className="flex flex-col items-center justify-center flex-none rounded-xl border border-dashed border-black/25 px-3.5 py-2 text-center hover:border-ink hover:bg-neutral-50 transition min-w-[96px]"
            title="Προσθήκη νέας σελίδας"
          >
            <Icon name="plus" size={15} />
            <span className="text-[10px] font-semibold text-ink-60 mt-0.5">Νέα σελίδα</span>
          </button>
        </div>
      </div>

      {/* STUDIO WORKSPACE: EDITOR LEFT + LIVE PREVIEW RIGHT */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: EDITING CONTROLS */}
        <div className="lg:col-span-7 rounded-2xl border border-black/[0.07] bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
          {/* 1. HARD COVER */}
          {activePageNum === 0 && (
            <div className="space-y-6">
              <div className="border-b border-black/[0.07] pb-4">
                <span className="inline-block rounded-md bg-gold/15 px-2.5 py-0.5 text-[11px] font-bold text-gold-text uppercase tracking-wider">
                  Εξώφυλλο · Hard Cover
                </span>
                <h2 className="font-brand text-xl font-extrabold text-ink mt-2">
                  Επεξεργασία Εξωφύλλου
                </h2>
                <p className="text-xs text-ink-60 mt-0.5">
                  Αλλάξτε το σήμα του αντιπάλου, την ημερομηνία, το στυλ και την κεντρική φωτογραφία.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">Αντίπαλος</label>
                  <input
                    type="text"
                    required
                    value={issue.opponent}
                    onChange={(e) => {
                      const val = e.target.value;
                      set('opponent', val);
                      const lines = [...issue.cover_lines];
                      if (lines[1]) lines[1].text = val.toUpperCase();
                      set('cover_lines', lines);
                    }}
                    placeholder="π.χ. ΑΕΚ, ΠΑΝΙΩΝΙΟΣ"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">Ημερομηνία & Ώρα Σέντρας</label>
                  <input
                    type="datetime-local"
                    value={toAthensInput(issue.kickoff_at)}
                    onChange={(e) => set('kickoff_at', fromAthensInput(e.target.value))}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">Διοργάνωση</label>
                  <input
                    type="text"
                    value={issue.competition}
                    onChange={(e) => set('competition', e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">Αγωνιστική</label>
                  <input
                    type="number"
                    value={issue.matchday}
                    onChange={(e) => set('matchday', Number(e.target.value) || 1)}
                    className={inputCls}
                  />
                </div>
              </div>

              {/* Matchup Logos */}
              <div className="rounded-xl border border-black/[0.08] bg-[#faf9f7] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">
                    Λογότυπα Ομάδων (Hard Cover)
                  </span>
                  <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={issue.is_home !== false}
                      onChange={(e) => set('is_home', e.target.checked)}
                      className="h-4 w-4 rounded accent-ink"
                    />
                    <span>Εντός έδρας (Καλαμάτα αριστερά)</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-5">
                  <div className="flex items-center gap-3 rounded-xl border border-black/10 bg-white px-4 py-2.5">
                    <img src="/brand/crest.png" alt="Καλαμάτα" className="h-12 w-12 object-contain" />
                    <div>
                      <span className="block text-xs font-bold text-ink">Π.Α.Ε. Καλαμάτα</span>
                      <span className="block text-[11px] text-ink-60">Επίσημο σήμα</span>
                    </div>
                  </div>

                  <span className="font-brand text-xs font-extrabold tracking-widest text-gold-text">VS</span>

                  <div className="flex-1 min-w-[220px]">
                    <span className="block text-xs font-semibold text-ink/80 mb-1.5">
                      Σήμα Αντιπάλου (PNG με διάφανο φόντο)
                    </span>
                    <ImageField
                      label="Σήμα αντιπάλου"
                      optional
                      value={issue.opponent_crest_url}
                      issueId={issue.id}
                      keepAlpha
                      onChange={(url) => set('opponent_crest_url', url)}
                    />
                  </div>
                </div>
              </div>

              {/* Cover Background Style & Photo */}
              <div className="space-y-4 pt-1">
                <div>
                  <span className="block text-xs font-semibold text-ink/80 mb-2">
                    Στυλ Εξωφύλλου
                  </span>
                  <div className="inline-flex rounded-xl bg-[#f0eeeb] p-1">
                    {([
                      ['ink', 'Μαύρο (Κλασικό)'],
                      ['white', 'Λευκό'],
                      ['photo', 'Με Φωτογραφία'],
                    ] as const).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => set('cover_tone', val)}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                          issue.cover_tone === val ? 'bg-white text-ink shadow-sm' : 'text-ink-60 hover:text-ink'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {issue.cover_tone === 'photo' && (
                  <div>
                    <span className="block text-xs font-semibold text-ink/80 mb-2">
                      Φωτογραφία Εξωφύλλου
                    </span>
                    <div className="flex flex-col gap-2.5">
                      <ImageField
                        label="Φωτογραφία εξωφύλλου"
                        optional
                        value={issue.cover_photo_url}
                        issueId={issue.id}
                        ratio={495 / 700}
                        onChange={(url) => set('cover_photo_url', url)}
                      />
                      {issue.cover_photo_url && (
                        <button
                          type="button"
                          onClick={removeBg}
                          disabled={bgBusy}
                          className="inline-flex h-9 self-start items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3 text-xs font-semibold text-ink hover:bg-neutral-50 disabled:opacity-50 transition"
                        >
                          <Icon name="sparkles" size={14} />
                          <span>{bgBusy ? 'Αφαίρεση φόντου…' : 'Αφαίρεση φόντου (AI)'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. INSIDE PAGE: PDF / IMAGE MANIFEST MODE */}
          {activePageNum > 0 && activePageNum <= insidePageCount && isManifestMode && (
            <div className="space-y-6">
              <div className="border-b border-black/[0.07] pb-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-bold text-ink">
                    Σελίδα {activePageNum} · {activePageNum % 2 === 1 ? 'Δεξιά' : 'Αριστερά'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentInsideIndex === 0}
                      onClick={() => handleMovePage(currentInsideIndex, 'prev')}
                      className="flex h-8 items-center gap-1 rounded-lg border border-black/15 px-2.5 text-xs font-medium hover:bg-neutral-50 disabled:opacity-30"
                    >
                      <Icon name="prev" size={13} />
                      <span>Πριν</span>
                    </button>
                    <button
                      type="button"
                      disabled={currentInsideIndex === manifestPages.length - 1}
                      onClick={() => handleMovePage(currentInsideIndex, 'next')}
                      className="flex h-8 items-center gap-1 rounded-lg border border-black/15 px-2.5 text-xs font-medium hover:bg-neutral-50 disabled:opacity-30"
                    >
                      <span>Μετά</span>
                      <Icon name="next" size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePage(currentInsideIndex)}
                      className="flex h-8 items-center gap-1 rounded-lg bg-red-50 text-red-600 px-2.5 text-xs font-semibold hover:bg-red-100 transition"
                    >
                      <Icon name="trash" size={13} />
                      <span>Διαγραφή</span>
                    </button>
                  </div>
                </div>
                <h2 className="font-brand text-xl font-extrabold text-ink mt-2">
                  Επεξεργασία Σελίδας {activePageNum}
                </h2>
                <p className="text-xs text-ink-60 mt-0.5">
                  Αντικαταστήστε την εικόνα αυτής της σελίδας ή προσθέστε νέα σελίδα δίπλα.
                </p>
              </div>

              <div className="rounded-xl border border-black/[0.08] bg-[#faf9f7] p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setReplacingIdx(currentInsideIndex);
                      replacePageInputRef.current?.click();
                    }}
                    className="flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-xs font-semibold text-white shadow-sm hover:bg-black transition"
                  >
                    <Icon name="image" size={15} />
                    <span>Αλλαγή εικόνας σελίδας</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => addPageInputRef.current?.click()}
                    className="flex h-10 items-center gap-1.5 rounded-xl border border-black/15 bg-white px-4 text-xs font-semibold text-ink hover:bg-neutral-50 transition"
                  >
                    <Icon name="plus" size={15} />
                    <span>Προσθήκη νέας σελίδας</span>
                  </button>
                </div>

                <p className="text-xs text-ink-60">
                  Υποστηρίζονται JPG, PNG και WebP σε αναλογία 495 × 700 px.
                </p>
              </div>
            </div>
          )}

          {/* 3. INSIDE PAGE: TEMPLATE MODE */}
          {activePageNum > 0 && activePageNum <= insidePageCount && !isManifestMode && (
            <div className="space-y-6">
              <div className="border-b border-black/[0.07] pb-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-bold text-ink">
                    Σελίδα {activePageNum} · {currentTemplatePage?.label}
                  </span>
                  <span className="text-xs text-ink-60">
                    {activePageNum % 2 === 1 ? 'Δεξιά σελίδα' : 'Αριστερή σελίδα'}
                  </span>
                </div>
                <h2 className="font-brand text-xl font-extrabold text-ink mt-2">
                  {currentTemplatePage?.label}
                </h2>
                <p className="text-xs text-ink-60 mt-0.5">
                  Αλλάξτε τα κείμενα και τις φωτογραφίες της σελίδας. Οι αλλαγές φαίνονται ζωντανά δεξιά.
                </p>
              </div>

              {currentSection ? (
                <FieldEditor
                  fields={SECTION_SCHEMA[currentSection.type]}
                  value={(currentSection.data as unknown) as Record<string, unknown>}
                  onChange={(patch) => setSection(currentSection.type, { data: patch } as any)}
                  issueId={issue.id}
                />
              ) : (
                <div className="rounded-xl border border-dashed border-black/15 p-8 text-center bg-[#faf9f7]">
                  <p className="text-sm font-semibold text-ink">
                    {currentTemplatePage?.kind === 'endpaper' ? 'Διακοσμητικό εσωτερικό φύλλο' : 'Σελίδα πλήρωσης'}
                  </p>
                  <p className="text-xs text-ink-60 mt-1">
                    Διατηρεί ζυγό αριθμό φύλλων για το φυσικό ξεφύλλισμα του 3D βιβλίου.
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-black/[0.07] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-ink-60">
                  Αντικατάσταση σελίδας με έτοιμη εικόνα / διαφήμιση:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReplacingIdx(currentInsideIndex);
                    replacePageInputRef.current?.click();
                  }}
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 text-xs font-semibold text-ink hover:bg-neutral-50 transition"
                >
                  <Icon name="image" size={14} />
                  <span>Ανέβασμα εικόνας</span>
                </button>
              </div>
            </div>
          )}

          {/* 4. BACK COVER */}
          {activePageNum === insidePageCount + 1 && (
            <div className="space-y-6">
              <div className="border-b border-black/[0.07] pb-4">
                <span className="rounded-md bg-ink text-white px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                  Οπισθόφυλλο · Back Cover
                </span>
                <h2 className="font-brand text-xl font-extrabold text-ink mt-2">
                  Επεξεργασία Οπισθοφύλλου
                </h2>
                <p className="text-xs text-ink-60 mt-0.5">
                  Επίσημο οπισθόφυλλο της Π.Α.Ε. Καλαμάτα με το σήμα και τις χαρακτηριστικές ρίγες.
                </p>
              </div>

              <div className="rounded-xl border border-black/[0.08] bg-[#faf9f7] p-5 space-y-3">
                <p className="text-xs text-ink-80 leading-relaxed">
                  Αν θέλετε ολοσέλιδη διαφήμιση χορηγού στο οπισθόφυλλο, μπορείτε να ανεβάσετε εικόνα 495 × 700 px.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setReplacingIdx(insidePageCount);
                    replacePageInputRef.current?.click();
                  }}
                  className="flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:bg-black transition"
                >
                  <Icon name="image" size={15} />
                  <span>Προσαρμοσμένη εικόνα οπισθοφύλλου</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: STICKY LIVE PAGE PREVIEW */}
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="rounded-2xl bg-[#181617] p-5 shadow-lg text-white border border-black/10">
            <div className="flex items-center justify-between mb-3.5 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">
                Ζωντανή προεπισκόπηση
              </span>
              <span className="text-xs font-medium text-gold">
                {activePageNum === 0
                  ? 'Εξώφυλλο'
                  : activePageNum === insidePageCount + 1
                  ? 'Οπισθόφυλλο'
                  : `Σελίδα ${activePageNum}`}
              </span>
            </div>

            <div className="mx-auto w-full max-w-[360px] rounded-lg overflow-hidden shadow-2xl ring-1 ring-white/10 bg-white">
              {activePageNum === 0 && (
                <ScaledPage><CoverFront issue={issue} /></ScaledPage>
              )}

              {activePageNum > 0 && activePageNum <= insidePageCount && isManifestMode && (
                <div className="relative aspect-[495/700] bg-white">
                  {manifestPages[currentInsideIndex] ? (
                    <img
                      src={manifestPages[currentInsideIndex]}
                      alt={`Σελίδα ${activePageNum}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-ink-60 text-xs font-medium">
                      Κενή σελίδα
                    </div>
                  )}
                </div>
              )}

              {activePageNum > 0 && activePageNum <= insidePageCount && !isManifestMode && (
                currentTemplatePage ? (
                  <ScaledPage><PageView issue={issue} page={currentTemplatePage} toc={toc} /></ScaledPage>
                ) : (
                  <div className="grid aspect-[495/700] place-items-center text-ink-60 text-xs">
                    Κενή σελίδα
                  </div>
                )
              )}

              {activePageNum === insidePageCount + 1 && (
                <ScaledPage><BackCover /></ScaledPage>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPreview3d(true)}
              className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/20 transition"
            >
              <Icon name="eye" size={15} />
              <span>Άνοιγμα 3D Βιβλίου</span>
            </button>
          </div>
        </div>
      </div>

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-4">
              <div>
                <h2 className="font-brand text-lg font-extrabold text-ink">Ρυθμίσεις & Δημοσίευση</h2>
                <p className="text-xs text-ink-60">Προγραμματισμός και γενικά στοιχεία τεύχους</p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-ink-60 hover:bg-black/5 transition"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">Κατάσταση</label>
                  <select
                    value={issue.status}
                    onChange={(e) => set('status', e.target.value as Issue['status'])}
                    className={inputCls}
                  >
                    <option value="published">Δημοσιευμένο</option>
                    <option value="draft">Πρόχειρο</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">
                    Ώρα εμφάνισης στο κοινό
                  </label>
                  <input
                    type="datetime-local"
                    value={toAthensInput(issue.publish_at)}
                    onChange={(e) => set('publish_at', fromAthensInput(e.target.value))}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">Γήπεδο</label>
                  <input
                    type="text"
                    value={issue.stadium.includes(PLACEHOLDER) ? '' : issue.stadium}
                    placeholder="Δημοτικό Στάδιο Καλαμάτας"
                    onChange={(e) => set('stadium', e.target.value || PLACEHOLDER)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">Αριθμός τεύχους</label>
                  <input
                    type="number"
                    value={issue.number}
                    onChange={(e) => set('number', Number(e.target.value) || 1)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-black/[0.08] bg-[#faf9f7] p-4">
                <span className="block text-xs font-bold text-ink mb-1">
                  Εισαγωγή από PDF
                </span>
                <p className="text-xs text-ink-60 mb-3">
                  Αντικαθιστά τις εσωτερικές σελίδες με το PDF διατηρώντας το σκληρό εξώφυλλο.
                </p>
                {pdfBusy && pdfProgress ? (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-ink">{pdfProgress.message}</div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                      <div className="h-full bg-ink transition-all" style={{ width: `${(pdfProgress.current / (pdfProgress.total || 1)) * 100}%` }} />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-9 items-center gap-2 rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:bg-black transition"
                  >
                    <Icon name="download" size={14} />
                    <span>Επιλογή αρχείου PDF</span>
                  </button>
                )}
                {pdfError && <p className="mt-2 text-xs text-red-600">{pdfError}</p>}
              </div>

              <div className="pt-2 flex justify-end border-t border-black/[0.08]">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="h-10 rounded-xl bg-ink px-5 text-xs font-semibold text-white hover:bg-black transition"
                >
                  Εντάξει
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3D READER MODAL */}
      {preview3d && (
        <div role="dialog" aria-modal="true" aria-label="Προεπισκόπηση 3D" className="fixed inset-0 z-50 flex flex-col bg-stage">
          <div className="flex items-center justify-between bg-[#161415] px-4 py-2.5 text-white">
            <span className="text-xs sm:text-sm font-semibold">
              Προεπισκόπηση 3D · {fixtureTitle(issue)}
            </span>
            <button
              type="button"
              onClick={() => setPreview3d(false)}
              aria-label="Κλείσιμο"
              className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10 transition"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="relative flex-1">
            <Reader issue={issue} pages={pages} toc={toc} preview embedded />
          </div>
        </div>
      )}

      {/* HIDDEN INPUTS */}
      <input
        ref={addPageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleAddPageImage(e.target.files?.[0])}
      />
      <input
        ref={replacePageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (replacingIdx !== null) handleReplacePageImage(replacingIdx, e.target.files?.[0]);
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handlePdfFile(f);
        }}
      />
    </main>
  );
}
