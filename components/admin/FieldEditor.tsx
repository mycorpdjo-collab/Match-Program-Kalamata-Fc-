'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { fromAthensInput, toAthensInput } from '@/lib/athens-time';
import { PLACEHOLDER } from '@/lib/format';
import type { AnyField, Field, ListField } from '@/lib/schema';
import { cropToRatio, rid, uploadBlob } from '@/lib/upload';
import { useAdmin } from './AdminShell';

type Obj = Record<string, unknown>;

const widthClass: Record<NonNullable<Field['width']>, string> = {
  full: 'sm:col-span-6',
  half: 'sm:col-span-3',
  third: 'sm:col-span-2',
  small: 'sm:col-span-1',
};

export const inputCls = 'h-10 w-full min-w-0 rounded-xl border border-black/15 bg-white px-3.5 text-sm text-ink placeholder:text-ink/40 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10 transition';

export function DateTimeInput({
  value,
  onChange,
  className = inputCls,
}: {
  value: string;
  onChange(iso: string): void;
  className?: string;
}) {
  const [draft, setDraft] = useState(() => toAthensInput(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(toAthensInput(value));
    }
  }, [value]);

  return (
    <input
      type="datetime-local"
      value={draft}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        setDraft(toAthensInput(value));
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const iso = fromAthensInput(raw);
        if (iso) onChange(iso);
      }}
      className={className}
    />
  );
}

export function ImageField({ value, onChange, ratio, label, issueId, keepAlpha, compact, optional }: { value: string; onChange(v: string): void; ratio?: number; label: string; issueId: string; keepAlpha?: boolean; compact?: boolean; optional?: boolean }) {
  const { db } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const handle = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setErr('Επιλέξτε αρχείο εικόνας (JPG, PNG, WebP).');
    setBusy(true);
    setErr('');
    try {
      const blob = await cropToRatio(file, ratio, keepAlpha);
      const url = await uploadBlob(db, `issues/${issueId}/img/${rid()}.${keepAlpha ? 'png' : 'jpg'}`, blob);
      onChange(url);
    } catch (e) {
      setErr(e instanceof Error ? `Η μεταφόρτωση απέτυχε: ${e.message}` : 'Η μεταφόρτωση απέτυχε.');
    } finally {
      setBusy(false);
    }
  };

  const size = compact ? 'h-10 w-10 rounded-lg' : 'h-28 w-40 rounded-xl';
  return (
    <div className="flex items-center gap-3.5">
      <button
        type="button"
        aria-label={`${label}: ${value ? 'αλλαγή εικόνας' : 'μεταφόρτωση εικόνας'}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); handle(e.dataTransfer.files[0]); }}
        className={`${size} group relative flex flex-none flex-col items-center justify-center gap-1.5 overflow-hidden border border-dashed text-center text-[11px] leading-tight text-ink-60 transition ${
          over
            ? 'border-ink bg-neutral-100'
            : value
            ? 'border-black/15 bg-neutral-50'
            : 'border-gold-text/50 bg-amber-50/30 hover:border-ink hover:bg-neutral-50'
        }`}
      >
        {value ? (
          <>
            <img src={value} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute inset-0 grid place-items-center bg-black/50 text-[11px] font-semibold text-white opacity-0 group-hover:opacity-100 transition">
              {compact ? <Icon name="edit" size={14} /> : 'Αλλαγή'}
            </span>
          </>
        ) : (
          !compact && (
            <>
              <Icon name="image" size={18} />
              <span className="px-2">Σύρετε ή επιλέξτε<br />{ratio ? 'αυτόματη κοπή' : 'PNG'}</span>
            </>
          )
        )}
        {busy && <span className="absolute inset-0 grid place-items-center bg-white/90 text-[11px] font-semibold text-ink">Ανέβασμα…</span>}
      </button>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => handle(e.target.files?.[0])} />
      {!compact && (
        <div className="flex flex-col gap-1.5 text-xs">
          <button type="button" className="h-8 self-start rounded-lg border border-black/15 bg-white px-3 font-semibold text-ink hover:bg-neutral-50 transition" onClick={() => input.current?.click()}>
            {value ? 'Αντικατάσταση' : 'Επιλογή αρχείου'}
          </button>
          {value && (
            <button type="button" className="self-start text-[11px] font-medium text-red-600 hover:underline" onClick={() => onChange('')}>
              Αφαίρεση εικόνας
            </button>
          )}
          {!value && !optional && <span className="text-[11px] text-gold-text">Προτείνεται για δημοσίευση</span>}
          {err && <span role="alert" className="text-[11px] text-red-600">{err}</span>}
        </div>
      )}
    </div>
  );
}

function Scalar({ f, value, onChange, issueId, compact }: { f: Field; value: unknown; onChange(v: unknown): void; issueId: string; compact?: boolean }) {
  const id = useRef(`f-${rid()}`).current;
  const str = typeof value === 'string' ? value : '';
  const setText = (v: string) => onChange(v.trim() === '' && !f.optional ? PLACEHOLDER : v);
  const missing = typeof value === 'string' && value.includes(PLACEHOLDER);
  const borderErr = missing ? 'border-amber-400 focus:border-amber-500' : '';
  const count = f.max ? (
    <span className={`font-normal text-[11px] ${str.length > f.max ? 'font-semibold text-red-600' : 'text-ink-60'}`}>
      {str.length}/{f.max}
    </span>
  ) : null;

  const labelEl = (
    <label htmlFor={id} className={`flex justify-between gap-2 text-xs font-semibold text-ink/80 ${compact ? 'sr-only' : ''}`}>
      <span>{f.label}</span>{count}
    </label>
  );

  if (f.kind === 'image') {
    return (
      <div className="flex flex-col gap-1.5">
        {!compact && <span className="text-xs font-semibold text-ink/80">{f.label}</span>}
        <ImageField value={str} onChange={onChange} ratio={f.ratio} label={f.label} issueId={issueId} compact={compact} />
      </div>
    );
  }
  if (f.kind === 'boolean') {
    return (
      <label className="flex h-10 items-center gap-2 text-xs font-medium text-ink cursor-pointer">
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded accent-ink" />
        {f.label}
      </label>
    );
  }
  if (f.kind === 'select') {
    return (
      <div className="flex flex-col gap-1.5">
        {labelEl}
        <select id={id} value={str} onChange={(e) => onChange(e.target.value)} className={`${inputCls} ${borderErr}`}>
          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    );
  }
  if (f.kind === 'textarea') {
    return (
      <div className="flex flex-col gap-1.5">
        {labelEl}
        <textarea
          id={id}
          rows={4}
          value={missing ? '' : str}
          placeholder={missing ? 'Πληκτρολογήστε κείμενο…' : undefined}
          onChange={(e) => setText(e.target.value)}
          className={`w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink/40 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10 transition ${borderErr}`}
        />
        {f.hint && <span className="text-[11px] text-ink-60">{f.hint}</span>}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      {labelEl}
      <input
        id={id}
        inputMode={f.kind === 'number' ? 'numeric' : undefined}
        value={missing ? '' : str}
        placeholder={missing ? 'Συμπληρώστε…' : f.hint}
        aria-label={compact ? f.label : undefined}
        onChange={(e) => (f.kind === 'number' ? onChange(e.target.value.replace(/[^\d-]/g, '')) : setText(e.target.value))}
        className={`${inputCls} ${missing || (f.kind === 'number' && str === '') ? 'border-amber-400' : ''}`}
      />
      {f.hint && !compact && <span className="text-[11px] text-ink-60">{f.hint}</span>}
    </div>
  );
}

function List({ f, value, onChange, issueId }: { f: ListField; value: Obj[]; onChange(v: Obj[]): void; issueId: string }) {
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= value.length || from === to) return;
    const next = value.slice();
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    onChange(next);
  };
  const cols = f.item.map((i) => (i.width === 'small' ? '68px' : i.kind === 'boolean' ? '110px' : i.kind === 'image' ? '44px' : 'minmax(0,1fr)')).join(' ');
  return (
    <fieldset className="m-0 rounded-xl border border-black/[0.08] bg-[#faf9f7] p-4 sm:col-span-6">
      <legend className="px-1 flex w-full items-center justify-between font-brand text-sm font-bold text-ink">
        <span>{f.label}</span>
        {f.max && <span className="font-sans text-[11px] font-medium text-ink-60">{value.length} / {f.max}</span>}
      </legend>
      <div className="hidden gap-2 pb-1.5 pl-14 pr-10 text-[11px] font-semibold text-ink-60 sm:grid" style={{ gridTemplateColumns: cols }} aria-hidden="true">
        {f.item.map((i) => <span key={i.key}>{i.label}</span>)}
      </div>
      <ol className="m-0 list-none divide-y divide-black/[0.06] p-0">
        {value.map((row, idx) => (
          <li
            key={idx}
            draggable
            onDragStart={() => setDrag(idx)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => { if (drag !== null) move(drag, idx); setDrag(null); }}
            className={`flex items-center gap-2 py-2 ${drag === idx ? 'opacity-40' : ''}`}
          >
            <span className="flex flex-none flex-col">
              <button type="button" aria-label={`Μετακίνηση πάνω, γραμμή ${idx + 1}`} onClick={() => move(idx, idx - 1)} className="h-4 w-6 text-[10px] text-ink-60 hover:text-ink">▲</button>
              <button type="button" aria-label={`Μετακίνηση κάτω, γραμμή ${idx + 1}`} onClick={() => move(idx, idx + 1)} className="h-4 w-6 text-[10px] text-ink-60 hover:text-ink">▼</button>
            </span>
            <span className="w-5 flex-none cursor-grab text-center text-[11px] font-semibold text-ink-60" title="Σύρετε για αλλαγή σειράς">{idx + 1}</span>
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:[grid-template-columns:var(--cols)]" style={{ ['--cols' as string]: cols }}>
              {f.item.map((it) => (
                <Scalar key={it.key} f={it} compact issueId={issueId} value={row[it.key]} onChange={(v) => { const next = value.slice(); next[idx] = { ...row, [it.key]: v }; onChange(next); }} />
              ))}
            </div>
            <button type="button" aria-label={`Διαγραφή γραμμής ${idx + 1}`} onClick={() => onChange(value.filter((_, i) => i !== idx))} className="grid h-8 w-8 flex-none place-items-center rounded-lg text-ink-60 hover:bg-red-50 hover:text-red-600 transition">
              <Icon name="trash" size={14} />
            </button>
          </li>
        ))}
      </ol>
      {(!f.max || value.length < f.max) && (
        <button type="button" onClick={() => onChange([...value, { ...f.blank }])} className="mt-3 flex h-9 items-center gap-1.5 rounded-lg border border-black/15 bg-white px-3.5 text-xs font-semibold text-ink hover:bg-neutral-50 transition">
          <Icon name="plus" size={14} />
          <span>{f.addLabel}</span>
        </button>
      )}
    </fieldset>
  );
}

export function FieldEditor({ fields, value, onChange, issueId }: { fields: AnyField[]; value: Obj; onChange(v: Obj): void; issueId: string }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-6">
      {fields.map((f) =>
        f.kind === 'list' ? (
          <List key={f.key} f={f} issueId={issueId} value={(value[f.key] as Obj[]) ?? []} onChange={(v) => onChange({ ...value, [f.key]: v })} />
        ) : (
          <div key={f.key} className={widthClass[f.width ?? 'full']}>
            <Scalar f={f} issueId={issueId} value={value[f.key]} onChange={(v) => onChange({ ...value, [f.key]: v })} />
          </div>
        ),
      )}
    </div>
  );
}
