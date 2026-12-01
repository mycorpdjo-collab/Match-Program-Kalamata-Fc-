import { TZ } from './format';

function offsetMinutes(utcMs: number): number {
  if (!Number.isFinite(utcMs)) return 120;
  try {
    const d = new Date(utcMs);
    if (Number.isNaN(d.getTime())) return 120;
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(d)
      .reduce<Record<string, string>>((a, p) => ((a[p.type] = p.value), a), {});
    const asUtc = new Date(0);
    asUtc.setUTCFullYear(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
    asUtc.setUTCHours(Number(parts.hour), Number(parts.minute), Number(parts.second), 0);
    const diff = (asUtc.getTime() - utcMs) / 60000;
    return Number.isFinite(diff) && Math.abs(diff) <= 180 ? diff : 120;
  } catch {
    return 120;
  }
}

/** ISO (UTC) → "YYYY-MM-DDTHH:mm" in Athens time, for <input type="datetime-local">. */
export function toAthensInput(iso: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  try {
    const local = new Date(ms + offsetMinutes(ms) * 60000);
    if (Number.isNaN(local.getTime())) return '';
    const s = local.toISOString();
    // Only return valid standard YYYY-MM-DDTHH:mm (ignore negative/6-digit years)
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) ? s.slice(0, 16) : '';
  } catch {
    return '';
  }
}

/** "YYYY-MM-DDTHH:mm" (or with seconds) entered as Athens time → ISO (UTC). */
export function fromAthensInput(v: string): string {
  if (!v) return '';
  const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return '';
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6] || '0');
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  try {
    const dt = new Date(0);
    dt.setUTCFullYear(year, month - 1, day);
    dt.setUTCHours(hour, minute, second, 0);
    const guess = dt.getTime();
    if (!Number.isFinite(guess)) return '';
    const off = offsetMinutes(guess - offsetMinutes(guess) * 60000);
    return new Date(guess - off * 60000).toISOString();
  } catch {
    return '';
  }
}
