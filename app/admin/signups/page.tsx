'use client';
import { useEffect, useMemo, useState } from 'react';
import { useAdmin } from '@/components/admin/AdminShell';
import { inputCls } from '@/components/admin/FieldEditor';
import { Icon } from '@/components/ui/Icon';
import { fixtureTitle, shortDateTime } from '@/lib/format';
import type { Issue } from '@/lib/types';

interface Sub {
  id: string;
  email: string;
  marketing_consent: boolean;
  unsubscribed_at: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  created_at: string;
}

function csv(rows: Sub[]) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['email', 'marketing_consent', 'unsubscribed_at', 'created_at', 'utm_source', 'utm_medium', 'utm_campaign'].join(',');
  return [head, ...rows.map((r) => [r.email, r.marketing_consent, r.unsubscribed_at, r.created_at, r.utm_source, r.utm_medium, r.utm_campaign].map(esc).join(','))].join('\n');
}

export default function Signups() {
  const { db } = useAdmin();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [issueId, setIssueId] = useState('');
  const [rows, setRows] = useState<Sub[] | null>(null);
  const [q, setQ] = useState('');
  const [onlyConsent, setOnlyConsent] = useState(false);

  useEffect(() => {
    (db.from('issues').select('id,number,opponent,is_home').order('number', { ascending: false }) as Promise<any>).then(({ data }) => {
      const list = (data ?? []) as Issue[];
      setIssues(list);
      if (list[0]) setIssueId(list[0].id);
    });
  }, [db]);

  useEffect(() => {
    if (!issueId) return;
    setRows(null);
    (db.from('subscribers').select('*').eq('issue_id', issueId).order('created_at', { ascending: false }).limit(10000) as Promise<any>).then(({ data }) => setRows((data ?? []) as Sub[]));
  }, [db, issueId]);

  const filtered = useMemo(() => (rows ?? []).filter((r) => (!onlyConsent || (r.marketing_consent && !r.unsubscribed_at)) && r.email.includes(q.trim().toLowerCase())), [rows, q, onlyConsent]);
  const issue = issues.find((i) => i.id === issueId);

  const download = () => {
    const blob = new Blob(['\ufeff' + csv(filtered)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `eggrafes-teuxos-${issue?.number ?? ''}${onlyConsent ? '-sygkatathesi' : ''}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const unsubscribe = async (r: Sub) => {
    if (!confirm(`Κατάργηση συγκατάθεσης για ${r.email};`)) return;
    await db.from('subscribers').update({ marketing_consent: false, unsubscribed_at: new Date().toISOString() }).eq('id', r.id);
    setRows((rs) => rs?.map((x) => (x.id === r.id ? { ...x, marketing_consent: false, unsubscribed_at: new Date().toISOString() } : x)) ?? null);
  };
  const remove = async (r: Sub) => {
    if (!confirm(`Οριστική διαγραφή του ${r.email} από το τεύχος;`)) return;
    await db.from('subscribers').delete().eq('id', r.id);
    setRows((rs) => rs?.filter((x) => x.id !== r.id) ?? null);
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-black/[0.08] pb-6">
        <div>
          <h1 className="font-brand text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Εγγραφές Αναγνωστών</h1>
          <p className="mt-1 text-sm text-ink-60">Διαχειριστείτε τα email και τις συγκαταθέσεις ενημερώσεων ανά τεύχος.</p>
        </div>
        <button type="button" onClick={download} disabled={!filtered.length} className="flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:bg-black disabled:opacity-40 transition">
          <Icon name="download" size={14} />
          <span>Εξαγωγή CSV ({filtered.length})</span>
        </button>
      </div>

      <div className="mt-6 rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink/80">Τεύχος
            <select value={issueId} onChange={(e) => setIssueId(e.target.value)} className={`${inputCls} min-w-[240px]`}>
              {issues.map((i) => <option key={i.id} value={i.id}>{String(i.number).padStart(2, '0')} · {i.opponent ? fixtureTitle(i) : 'χωρίς αντίπαλο'}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink/80">Αναζήτηση
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="email…" className={inputCls} />
          </label>
          <label className="flex h-10 items-center gap-2 text-xs font-medium text-ink cursor-pointer">
            <input type="checkbox" checked={onlyConsent} onChange={(e) => setOnlyConsent(e.target.checked)} className="h-4 w-4 rounded accent-ink" />
            Μόνο με συγκατάθεση για ενημερώσεις
          </label>
        </div>

        {!rows && <p className="py-8 text-center text-sm text-ink-60">Φόρτωση…</p>}
        {rows && !filtered.length && <p className="py-8 text-center text-sm text-ink-60">Δεν υπάρχουν εγγραφές για αυτά τα φίλτρα.</p>}
        {!!filtered.length && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/10 text-left text-[11px] font-bold uppercase tracking-wider text-ink-60">
                  <th className="py-2.5 pr-3">Email</th>
                  <th className="py-2.5 pr-3">Ενημερώσεις</th>
                  <th className="py-2.5 pr-3">Ημερομηνία</th>
                  <th className="py-2.5 pr-3">Πηγή</th>
                  <th className="py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06]">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#faf9f7] transition">
                    <td className="py-3 pr-3 font-medium text-ink">{r.email}</td>
                    <td className="py-3 pr-3">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        r.unsubscribed_at ? 'bg-red-50 text-red-700' : r.marketing_consent ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-ink-60'
                      }`}>
                        {r.unsubscribed_at ? 'Απεγγράφηκε' : r.marketing_consent ? 'Ναι' : 'Όχι'}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-xs text-ink-60">{shortDateTime(r.created_at)}</td>
                    <td className="py-3 pr-3 text-xs text-ink-60">{[r.utm_source, r.utm_medium, r.utm_campaign].filter(Boolean).join(' / ') || '—'}</td>
                    <td className="whitespace-nowrap py-3 text-right text-xs">
                      {r.marketing_consent && !r.unsubscribed_at && (
                        <button type="button" onClick={() => unsubscribe(r)} className="mr-3 font-medium text-ink-60 hover:text-ink hover:underline">
                          Κατάργηση συγκατάθεσης
                        </button>
                      )}
                      <button type="button" onClick={() => remove(r)} className="font-medium text-red-600 hover:underline">
                        Διαγραφή
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
