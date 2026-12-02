import { z } from "zod";

const isRealDate = (v: string) => { const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; };
const notFuture = (v: string) => v <= new Date(Date.now() + 864e5).toISOString().slice(0, 10); // +1 day so Pakistan time is never "future"

export const visitSchema = z.object({
  visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDate).refine(notFuture).refine((v) => v >= "1990-01-01"),
  clinic: z.string().trim().min(2).max(100),
  doctor: z.string().trim().min(2).max(100),
  notes: z.string().trim().max(2000),
});
export const idSchema = z.string().uuid();

export const FIELD_ERROR: Record<string, string> = { visitDate: "invalid_date", clinic: "invalid_clinic", doctor: "invalid_doctor", notes: "invalid_notes" };
