'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAdmin } from '@/components/admin/AdminShell';
import { Icon } from '@/components/ui/Icon';
import { fixtureTitle } from '@/lib/format';
import type { Issue } from '@/lib/types';

export default function AdminEmbedPage() {
  const { db } = useAdmin();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [selectedIssueId, setSelectedIssueId] = useState<string>('latest');
  const [height, setHeight] = useState<number>(650);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    (db.from('issues').select('*').order('number', { ascending: false }) as Promise<any>).then(
      ({ data }) => {
        if (data) setIssues(data as Issue[]);
      }
    );
  }, [db]);

  const selectedIssue = issues.find((i) => i.id === selectedIssueId);
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://programme.fckalamata.gr';

  const embedUrl =
    selectedIssueId === 'latest'
      ? `${baseUrl}/embed`
      : `${baseUrl}/embed?number=${selectedIssue?.number ?? 1}`;

  const iframeCode = `<iframe
  src="${embedUrl}"
  width="100%"
  height="${height}px"
  frameborder="0"
  allow="fullscreen"
  style="border: 0; border-radius: 16px; overflow: hidden; width: 100%; height: ${height}px; box-shadow: 0 12px 32px rgba(0,0,0,0.12);"
></iframe>`;

  const copyToClipboard = useCallback(() => {
    navigator.clipboard.writeText(iframeCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }, [iframeCode]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="border-b border-black/[0.08] pb-6">
        <span className="inline-block rounded-md bg-gold/15 px-2.5 py-0.5 text-[11px] font-bold text-gold-text uppercase tracking-wider">
          Match Center · Επίσημο Site
        </span>
        <h1 className="font-brand text-2xl sm:text-3xl font-extrabold tracking-tight text-ink mt-2">
          Ενσωμάτωση (Embed)
        </h1>
        <p className="mt-1 text-sm text-ink-60">
          Αντιγράψτε τον κώδικα και επικολλήστε τον σε οποιαδήποτε σελίδα ή άρθρο του site της Καλαμάτας.
        </p>
      </div>

      <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Controls & Snippet */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
            <h2 className="font-brand text-sm font-bold text-ink">
              1. Επιλογή Τεύχους
            </h2>

            <div className="space-y-2.5">
              <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${selectedIssueId === 'latest' ? 'border-ink bg-[#faf9f7]' : 'border-black/10 hover:bg-neutral-50'}`}>
                <input
                  type="radio"
                  name="issue_mode"
                  checked={selectedIssueId === 'latest'}
                  onChange={() => setSelectedIssueId('latest')}
                  className="h-4 w-4 accent-ink mt-0.5"
                />
                <div>
                  <span className="block font-bold text-xs text-ink">
                    Αυτόματα ο Τρέχων Αγώνας (Συνιστάται)
                  </span>
                  <span className="block text-[11px] text-ink-60 mt-0.5">
                    Προβάλλει πάντα το πιο πρόσφατο τεύχος χωρίς αλλαγή κώδικα.
                  </span>
                </div>
              </label>

              {issues.length > 0 && (
                <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${selectedIssueId !== 'latest' ? 'border-ink bg-[#faf9f7]' : 'border-black/10 hover:bg-neutral-50'}`}>
                  <input
                    type="radio"
                    name="issue_mode"
                    checked={selectedIssueId !== 'latest'}
                    onChange={() => setSelectedIssueId(issues[0]?.id || '')}
                    className="h-4 w-4 accent-ink mt-0.5"
                  />
                  <div className="flex-1 min-w-0">
                    <span className="block font-bold text-xs text-ink">
                      Συγκεκριμένο Τεύχος
                    </span>
                    {selectedIssueId !== 'latest' && (
                      <select
                        value={selectedIssueId}
                        onChange={(e) => setSelectedIssueId(e.target.value)}
                        className="mt-2 h-9 w-full rounded-lg border border-black/15 bg-white px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
                      >
                        {issues.map((i) => (
                          <option key={i.id} value={i.id}>
                            #{String(i.number).padStart(2, '0')} · {fixtureTitle(i)} ({i.matchday}η αγωνιστική)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </label>
              )}
            </div>

            <div className="pt-3 border-t border-black/[0.07] flex items-center justify-between">
              <span className="text-xs font-semibold text-ink/80">Ύψος πλαισίου</span>
              <div className="flex items-center gap-1">
                {[550, 650, 750].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHeight(h)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      height === h
                        ? 'bg-ink text-white'
                        : 'bg-[#f6f5f2] text-ink hover:bg-neutral-200'
                    }`}
                  >
                    {h}px
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-brand text-sm font-bold text-ink">
                2. Κώδικας HTML (iFrame)
              </h2>
              <button
                type="button"
                onClick={copyToClipboard}
                className="flex items-center gap-1.5 rounded-xl bg-ink px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-black active:scale-95 transition"
              >
                <Icon name={copied ? 'check' : 'copy'} size={13} />
                <span>{copied ? 'Αντιγράφηκε' : 'Αντιγραφή'}</span>
              </button>
            </div>

            <pre className="rounded-xl bg-[#161415] p-4 text-[11px] font-mono text-gold overflow-x-auto select-all leading-relaxed m-0">
              <code>{iframeCode}</code>
            </pre>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-ink-60">Άμεσο άνοιγμα προεπισκόπησης:</span>
              <a
                href={embedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:underline"
              >
                <span>Νέα καρτέλα</span>
                <Icon name="external" size={12} />
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-black/[0.06] bg-white/70 p-5 space-y-2 text-xs text-ink-80">
            <h3 className="font-bold text-ink text-xs uppercase tracking-wider">Οδηγίες</h3>
            <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed m-0">
              <li>Αντιγράψτε τον παραπάνω κώδικα πατώντας <b>Αντιγραφή</b>.</li>
              <li>Ανοίξτε το άρθρο του αγώνα ή το Match Center στο WordPress / CMS.</li>
              <li>Προσθέστε ένα block <b>Custom HTML</b> και επικολλήστε τον κώδικα.</li>
            </ol>
          </div>
        </div>

        {/* Right: Live Frame Preview */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-60">
              Ζωντανή προεπισκόπηση Embed
            </span>
            <span className="text-xs text-ink-60">Πλάτος 100% · Ύψος {height}px</span>
          </div>

          <div
            className="w-full rounded-2xl overflow-hidden shadow-xl border border-black/10 bg-stage"
            style={{ height: `${height}px` }}
          >
            <iframe
              src={embedUrl}
              title="Kalamata FC Match Programme Embed Preview"
              className="w-full h-full border-0"
              allow="fullscreen"
            />
          </div>
        </div>
      </div>
    </main>
  );
}
