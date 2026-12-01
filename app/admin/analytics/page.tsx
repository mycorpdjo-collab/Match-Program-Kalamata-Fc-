'use client';
import { useEffect, useMemo, useState } from 'react';
import { useAdmin } from '@/components/admin/AdminShell';
import { inputCls } from '@/components/admin/FieldEditor';
import { fixtureTitle } from '@/lib/format';
import type { Issue } from '@/lib/types';

interface View { page_index: number; session_id: string }

export default function Analytics() {
  const { db } = useAdmin();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [issueId, setIssueId] = useState('');
  const [views, setViews] = useState<View[] | null>(null);
  const [signups, setSignups] = useState(0);

  useEffect(() => {
    (db.from('issues').select('id,number,opponent,is_home').order('number', { ascending: false }) as Promise<any>).then(({ data }) => {
      const list = (data ?? []) as Issue[];
      setIssues(list);
      if (list[0]) setIssueId(list[0].id);
    });
  }, [db]);

  useEffect(() => {
    if (!issueId) return;
    setViews(null);
    (async () => {
      const all: View[] = [];
      for (let from = 0; ; from += 1000) {
        const { data } = (await db.from('page_views').select('page_index,session_id').eq('issue_id', issueId).range(from, from + 999)) as any;
        all.push(...((data ?? []) as View[]));
        if (!data || data.length < 1000 || all.length > 200000) break;
      }
      const { count } = (await db.from('subscribers').select('id', { count: 'exact', head: true }).eq('issue_id', issueId)) as any;
      setSignups(count ?? 0);
      setViews(all);
    })();
  }, [db, issueId]);

  const stats = useMemo(() => {
    if (!views) return null;
    const sessions = new Map<string, Set<number>>();
    const perPage = new Map<number, number>();
    const visitors = new Set<string>();
    for (const v of views) {
      visitors.add(v.session_id);
      if (v.page_index === 0) continue;
      if (!sessions.has(v.session_id)) sessions.set(v.session_id, new Set());
      sessions.get(v.session_id)!.add(v.page_index);
      perPage.set(v.page_index, (perPage.get(v.page_index) ?? 0) + 1);
    }
    const readers = sessions.size;
    const avg = readers ? [...sessions.values()].reduce((a, s) => a + s.size, 0) / readers : 0;
    const visits = visitors.size;
    const top = [...perPage.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    return { visits, readers, avg, top, max: top[0]?.[1] ?? 1 };
  }, [views]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-black/[0.08] pb-6">
        <div>
          <h1 className="font-brand text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Στατιστικά Επισκέψεων</h1>
          <p className="mt-1 text-sm text-ink-60">Ανάλυση επισκεψιμότητας, εγγραφών και δημοφιλών σελίδων.</p>
        </div>

        <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink/80 min-w-[240px]">Τεύχος
          <select value={issueId} onChange={(e) => setIssueId(e.target.value)} className={inputCls}>
            {issues.map((i) => <option key={i.id} value={i.id}>{String(i.number).padStart(2, '0')} · {i.opponent ? fixtureTitle(i) : 'χωρίς αντίπαλο'}</option>)}
          </select>
        </label>
      </div>

      {!stats && <p className="py-12 text-center text-sm text-ink-60">Φόρτωση…</p>}
      {stats && (
        <div className="mt-7 space-y-6">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ['Επισκέψεις', stats.visits.toLocaleString('el-GR')],
              ['Εγγραφές', signups.toLocaleString('el-GR')],
              ['Μετατροπή', stats.visits ? `${Math.min(100, Math.round((signups / stats.visits) * 100))}%` : '—'],
              ['Μέσος όρος σελίδων', stats.avg.toLocaleString('el-GR', { maximumFractionDigits: 1 })],
            ].map(([l, v]) => (
              <div key={l} className="rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <dt className="text-xs font-medium text-ink-60">{l}</dt>
                <dd className="m-0 mt-1.5 font-brand text-3xl font-extrabold tracking-tight text-ink">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="rounded-2xl border border-black/[0.07] bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
            <h2 className="mb-4 font-brand text-base font-extrabold text-ink">Σελίδες με τις περισσότερες προβολές</h2>
            {!stats.top.length && <p className="text-sm text-ink-60">Δεν υπάρχουν ακόμη προβολές για αυτό το τεύχος.</p>}
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {stats.top.map(([page, n]) => (
                <li key={page} className="grid grid-cols-[72px_1fr_56px] items-center gap-3 text-xs font-medium">
                  <span className="font-semibold text-ink">Σελ. {page}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-[#f0eeeb]">
                    <span className="block h-full rounded-full bg-ink transition-all" style={{ width: `${(n / stats.max) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums text-ink-80">{n.toLocaleString('el-GR')}</span>
                </li>
              ))}
            </ol>
            <p className="mt-5 pt-4 border-t border-black/[0.06] text-[11px] text-ink-60 leading-relaxed">
              Οι επισκέψεις μετρούν μοναδικές συνεδρίες. Οι προβολές σελίδων καταγράφονται όταν μια σελίδα παραμένει ανοιχτή για πάνω από 1 δευτερόλεπτο.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
