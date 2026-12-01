'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAdmin } from '@/components/admin/AdminShell';
import { CoverFront } from '@/components/pages/Pages';
import { Icon } from '@/components/ui/Icon';
import { fromAthensInput, toAthensInput } from '@/lib/athens-time';
import { fixtureTitle, phaseOf, shortDate, shortDateTime } from '@/lib/format';
import { paginate } from '@/lib/paginator';
import { newIssue } from '@/lib/templates';
import type { Issue, PageManifest } from '@/lib/types';

const Reader = dynamic(() => import('@/components/reader/Reader'), { ssr: false });

export default function AdminDashboard() {
  const { db } = useAdmin();
  const router = useRouter();
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [previewIssue, setPreviewIssue] = useState<Issue | null>(null);
  const [embedModalIssue, setEmbedModalIssue] = useState<Issue | null>(null);
  const [copied, setCopied] = useState(false);

  // Creation form
  const [opponent, setOpponent] = useState('');
  const [kickoffAt, setKickoffAt] = useState(() => {
    const d = new Date(Date.now() + 3 * 86400000);
    d.setHours(17, 0, 0, 0);
    return d.toISOString();
  });
  const [matchday, setMatchday] = useState(6);

  // PDF Drop state
  const [pdfConverting, setPdfConverting] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<{ current: number; total: number; message: string } | null>(null);
  const [convertedManifest, setConvertedManifest] = useState<PageManifest | null>(null);
  const [pdfDrag, setPdfDrag] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchIssues = useCallback(async () => {
    const { data } = await db.from('issues').select('*').order('number', { ascending: false });
    if (data) setIssues(data as Issue[]);
  }, [db]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  const nextNumber = issues && issues.length > 0 ? Math.max(...issues.map((i) => i.number || 0)) + 1 : 1;

  const handlePdfDrop = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      alert('Παρακαλούμε επιλέξτε αρχείο PDF.');
      return;
    }
    setPdfConverting(true);
    setPdfProgress({ current: 0, total: 100, message: 'Ανάγνωση PDF...' });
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
      setConvertedManifest(manifest);
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Η μετατροπή του PDF απέτυχε.');
    } finally {
      setPdfConverting(false);
      setPdfProgress(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const base = newIssue();
      const opp = opponent.trim() || 'Αντίπαλος';
      const payload: Partial<Issue> = {
        ...base,
        number: nextNumber,
        opponent: opp,
        matchday,
        competition: 'Super League 2',
        publish_at: new Date().toISOString(),
        kickoff_at: kickoffAt,
        status: 'published',
        cover_lines: [
          { text: 'Καλαμάτα', gold: false },
          { text: opp, gold: false },
        ],
        page_manifest: convertedManifest,
      };

      const { data, error: err } = await db.from('issues').insert(payload).select('id').single();
      if (err) throw err;

      setModalOpen(false);
      setOpponent('');
      setConvertedManifest(null);
      fetchIssues();
      router.push(`/admin/issues/${data.id}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Σφάλμα δημιουργίας');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (issue: Issue) => {
    if (!confirm(`Σίγουρα θέλετε να διαγράψετε το τεύχος «${fixtureTitle(issue)}»;`)) return;
    await db.from('issues').delete().eq('id', issue.id);
    fetchIssues();
  };

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://programme.fckalamata.gr';

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-brand text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
            Τεύχη Match Programme
          </h1>
          <p className="mt-1 text-sm text-ink-60">
            Δημιουργήστε, επεξεργαστείτε και δημοσιεύστε τα ψηφιακά προγράμματα αγώνα.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setMatchday(nextNumber);
            setModalOpen(true);
          }}
          className="flex h-11 items-center justify-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-white shadow-sm hover:bg-black transition active:scale-[0.98]"
        >
          <Icon name="plus" size={16} />
          <span>Νέο Τεύχος</span>
        </button>
      </div>

      {/* Issues List */}
      <div className="mt-7 space-y-3">
        {!issues && (
          <div className="rounded-2xl border border-black/[0.06] bg-white p-12 text-center text-sm text-ink-60">
            Φόρτωση τευχών…
          </div>
        )}

        {issues && issues.length === 0 && (
          <div className="rounded-2xl border border-dashed border-black/15 bg-white p-12 text-center">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-black/[0.04] text-ink-60">
              <Icon name="book" size={22} />
            </div>
            <h2 className="font-brand text-lg font-bold text-ink">Δεν υπάρχει κανένα τεύχος</h2>
            <p className="mt-1 text-sm text-ink-60">Δημιουργήστε το πρώτο Match Programme ή ανεβάστε ένα PDF.</p>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-white hover:bg-black transition"
            >
              <Icon name="plus" size={16} />
              <span>Νέο Τεύχος</span>
            </button>
          </div>
        )}

        {issues &&
          issues.map((i) => {
            const ph = phaseOf(i);
            const hasPdf = Boolean(i.page_manifest?.pages?.length);
            const pageCount = hasPdf ? i.page_manifest!.pages.length : paginate(i).length;
            const isScheduled = ph === 'scheduled';
            const isLive = ph === 'live';

            return (
              <div
                key={i.id}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-black/[0.07] bg-white p-4 sm:p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-md hover:border-black/15 transition"
              >
                {/* Left: Mini Book Cover + Details */}
                <div className="flex items-center gap-4 min-w-0">
                  <Link
                    href={`/admin/issues/${i.id}`}
                    className="relative h-[88px] w-[62px] flex-none overflow-hidden rounded-lg border border-black/10 bg-ink shadow-sm"
                    title="Άνοιγμα επεξεργασίας"
                  >
                    {i.page_manifest?.cover ? (
                      <img src={i.page_manifest.cover} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="origin-top-left pointer-events-none" style={{ width: 495, height: 700, transform: 'scale(0.12525)' }}>
                        <CoverFront issue={i} />
                      </div>
                    )}
                  </Link>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/admin/issues/${i.id}`} className="font-brand font-extrabold text-base sm:text-lg text-ink hover:underline truncate no-underline">
                        {i.opponent ? fixtureTitle(i) : `Τεύχος #${i.number}`}
                      </Link>
                      <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] font-semibold text-ink-80">
                        #{String(i.number).padStart(2, '0')}
                      </span>
                    </div>

                    <p className="mt-0.5 text-xs text-ink-60 truncate">
                      {i.matchday}η αγωνιστική · {shortDate(i.kickoff_at)} · {pageCount} σελίδες{hasPdf ? ' (PDF)' : ''}
                    </p>

                    <div className="mt-2">
                      {isLive && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Ενεργό (Live)
                        </span>
                      )}
                      {isScheduled && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          <span>Προγραμματισμένο · {shortDateTime(i.publish_at)}</span>
                        </span>
                      )}
                      {!isLive && !isScheduled && (
                        <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-medium text-ink-60">
                          Πρόχειρο
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Clean Action Controls */}
                <div className="flex flex-wrap items-center gap-2 sm:flex-none">
                  <Link
                    href={`/admin/issues/${i.id}`}
                    className="flex h-9 items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:bg-black transition no-underline"
                  >
                    <Icon name="edit" size={14} />
                    <span>Επεξεργασία</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setPreviewIssue(i)}
                    className="flex h-9 items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3 text-xs font-medium text-ink hover:bg-neutral-50 transition"
                    title="Προβολή 3D Βιβλίου"
                  >
                    <Icon name="eye" size={15} />
                    <span>3D</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEmbedModalIssue(i)}
                    className="flex h-9 items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3 text-xs font-medium text-ink hover:bg-neutral-50 transition"
                    title="Κώδικας ενσωμάτωσης στο site"
                  >
                    <Icon name="code" size={14} />
                    <span>Embed</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(i)}
                    className="grid h-9 w-9 place-items-center rounded-xl text-ink-60 hover:bg-red-50 hover:text-red-600 transition"
                    title="Διαγραφή τεύχους"
                    aria-label="Διαγραφή"
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </div>
            );
          })}
      </div>

      {/* CREATION MODAL */}
      {modalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-4">
              <div>
                <h2 className="font-brand text-lg font-extrabold text-ink">Νέο Match Programme</h2>
                <p className="text-xs text-ink-60">Τεύχος #{String(nextNumber).padStart(2, '0')}</p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-ink-60 hover:bg-black/5 transition"
                aria-label="Κλείσιμο"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink/80 mb-1.5">Αντίπαλος</label>
                <input
                  type="text"
                  required
                  placeholder="π.χ. Πανιώνιος"
                  value={opponent}
                  onChange={(e) => setOpponent(e.target.value)}
                  className="h-10 w-full rounded-xl border border-black/15 px-3.5 text-sm text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">Ημερομηνία & Ώρα</label>
                  <input
                    type="datetime-local"
                    value={toAthensInput(kickoffAt)}
                    onChange={(e) => setKickoffAt(fromAthensInput(e.target.value))}
                    className="h-10 w-full rounded-xl border border-black/15 px-3 text-xs text-ink focus:border-ink focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink/80 mb-1.5">Αγωνιστική</label>
                  <input
                    type="number"
                    value={matchday}
                    onChange={(e) => setMatchday(Number(e.target.value) || 1)}
                    className="h-10 w-full rounded-xl border border-black/15 px-3 text-sm text-ink focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink/80 mb-1.5">
                  Αρχείο PDF <span className="font-normal text-ink-60">(προαιρετικό)</span>
                </label>
                <div
                  onDragOver={(e) => { e.preventDefault(); setPdfDrag(true); }}
                  onDragLeave={() => setPdfDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setPdfDrag(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) handlePdfDrop(f);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex flex-col items-center justify-center rounded-xl border border-dashed p-5 text-center cursor-pointer transition ${
                    pdfDrag
                      ? 'border-ink bg-neutral-100'
                      : convertedManifest
                      ? 'border-emerald-500 bg-emerald-50/50'
                      : 'border-black/20 hover:border-ink hover:bg-neutral-50'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePdfDrop(f);
                    }}
                  />

                  {pdfConverting ? (
                    <div className="w-full space-y-2">
                      <p className="text-xs font-semibold text-ink">{pdfProgress?.message || 'Επεξεργασία...'}</p>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                        <div
                          className="h-full bg-ink transition-all duration-300"
                          style={{ width: `${pdfProgress ? (pdfProgress.current / pdfProgress.total) * 100 : 40}%` }}
                        />
                      </div>
                    </div>
                  ) : convertedManifest ? (
                    <div className="flex flex-col items-center gap-1 text-emerald-800">
                      <Icon name="check" size={20} />
                      <p className="text-xs font-bold">Έτοιμο ({convertedManifest.pages.length} σελίδες)</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-ink-60">
                      <Icon name="download" size={20} />
                      <p className="text-xs font-semibold text-ink">Σύρετε PDF εδώ ή επιλέξτε αρχείο</p>
                      <p className="text-[11px]">Αλλιώς δημιουργείται το επεξεργάσιμο πρότυπο</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.08]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 rounded-xl px-4 text-xs font-semibold text-ink-60 hover:bg-black/5 transition"
                >
                  Ακύρωση
                </button>
                <button
                  type="submit"
                  disabled={busy || pdfConverting}
                  className="flex h-10 items-center justify-center rounded-xl bg-ink px-5 text-xs font-semibold text-white shadow-sm hover:bg-black transition disabled:opacity-50"
                >
                  {busy ? 'Δημιουργία…' : 'Δημιουργία'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EMBED MODAL */}
      {embedModalIssue && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-4">
              <div>
                <h2 className="font-brand text-lg font-extrabold text-ink">Κώδικας Ενσωμάτωσης</h2>
                <p className="text-xs text-ink-60">{fixtureTitle(embedModalIssue)} · Τεύχος #{embedModalIssue.number}</p>
              </div>
              <button
                type="button"
                onClick={() => { setEmbedModalIssue(null); setCopied(false); }}
                className="grid h-8 w-8 place-items-center rounded-full text-ink-60 hover:bg-black/5 transition"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink/80">Κώδικας iFrame για το Match Center</span>
                <button
                  type="button"
                  onClick={() => {
                    const snippet = `<iframe src="${baseUrl}/embed?number=${embedModalIssue.number}" width="100%" height="650px" frameborder="0" allow="fullscreen" style="border: 0; border-radius: 16px; overflow: hidden; width: 100%; height: 650px;"></iframe>`;
                    navigator.clipboard.writeText(snippet);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2500);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white hover:bg-black transition"
                >
                  <Icon name={copied ? 'check' : 'copy'} size={13} />
                  <span>{copied ? 'Αντιγράφηκε' : 'Αντιγραφή'}</span>
                </button>
              </div>

              <pre className="rounded-xl bg-[#161415] p-3.5 text-[11px] font-mono text-gold overflow-x-auto select-all leading-relaxed m-0">
{`<iframe
  src="${baseUrl}/embed?number=${embedModalIssue.number}"
  width="100%"
  height="650px"
  frameborder="0"
  allow="fullscreen"
  style="border: 0; border-radius: 16px; overflow: hidden;"
></iframe>`}
              </pre>

              <div className="flex justify-between items-center pt-2 border-t border-black/[0.08]">
                <Link href="/admin/embed" className="text-xs font-semibold text-ink hover:underline">
                  Περισσότερες επιλογές →
                </Link>
                <button
                  type="button"
                  onClick={() => { setEmbedModalIssue(null); setCopied(false); }}
                  className="h-9 rounded-xl border border-black/15 px-4 text-xs font-semibold text-ink hover:bg-neutral-50 transition"
                >
                  Κλείσιμο
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3D BOOK PREVIEW MODAL */}
      {previewIssue && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex flex-col bg-stage">
          <div className="flex items-center justify-between bg-[#161415] px-5 py-2.5 text-white">
            <span className="text-xs sm:text-sm font-semibold">
              Προεπισκόπηση 3D · {fixtureTitle(previewIssue)}
            </span>
            <button
              type="button"
              onClick={() => setPreviewIssue(null)}
              className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10 transition"
              aria-label="Κλείσιμο"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="relative flex-1">
            <Reader issue={previewIssue} pages={[]} toc={[]} preview embedded />
          </div>
        </div>
      )}
    </main>
  );
}
