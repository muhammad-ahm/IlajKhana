/** Pure client- and server-safe helpers for visit dates and active medicines. */

export function todayIso(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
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
  if (!days || !/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) return null;
  const end = new Date(`${visitDate}T00:00:00`);
  if (Number.isNaN(end.getTime())) return null;
  end.setDate(end.getDate() + days);
  return new Date(end.getTime() - end.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function medicineShortName(label: string): string {
  return label.split(/[\d,]/)[0].trim();
}
