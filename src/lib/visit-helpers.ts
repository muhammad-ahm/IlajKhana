/** Pure client- and server-safe helpers for visit dates and active medicines. */

/** Current date in Pakistan Standard Time (UTC+5, no DST), deterministic across SSR and client. */
export function todayIso(): string {
  return new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function currentTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function medicineDays(label: string): number {
  const m = /(\d+)\s*(?:days?|دن)/i.exec(label);
  return m ? Number(m[1]) : 0;
}

export function medicineEndDate(visitDate: string, label: string): string | null {
  const days = medicineDays(label);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(visitDate);
  if (!days || !match) return null;
  const [, y, m, d] = match;
  const end = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d) + days));
  if (Number.isNaN(end.getTime())) return null;
  return end.toISOString().slice(0, 10);
}

export function medicineShortName(label: string): string {
  return label.split(/[\d,]/)[0].trim();
}
