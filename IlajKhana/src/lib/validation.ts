import { z } from "zod";

/** Accepts 03XX-XXXXXXX, +92 3XX XXXXXXX, 0092..., returns +923XXXXXXXXX or null. */
export function normalizePhone(input: string): string | null {
  let n = input.replace(/\D/g, "");
  if (n.startsWith("0092")) n = n.slice(4);
  else if (n.startsWith("92")) n = n.slice(2);
  else if (n.startsWith("0")) n = n.slice(1);
  return /^3\d{9}$/.test(n) ? `+92${n}` : null;
}

/** 13 digits, dashes and spaces removed. Rejects obvious fakes like 0000000000000. */
export function normalizeCnic(input: string): string | null {
  const d = input.replace(/[\s-]/g, "");
  if (!/^\d{13}$/.test(d) || /^(\d)\1{12}$/.test(d)) return null;
  return d;
}

export const phoneSchema = z.string().refine((v) => normalizePhone(v) !== null).transform((v) => normalizePhone(v)!);
export const cnicSchema = z.string().refine((v) => normalizeCnic(v) !== null).transform((v) => normalizeCnic(v)!);
export const otpSchema = z.string().trim().regex(/^\d{6}$/);
export const nameSchema = z.string().trim().min(2).max(80);
