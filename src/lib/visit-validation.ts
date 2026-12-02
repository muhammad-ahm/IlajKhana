import { z } from "zod";

const isRealDate = (v: string) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const notFuture = (v: string) => v <= new Date(Date.now() + 864e5).toISOString().slice(0, 10); // +1 day so Pakistan time is never "future"

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDate).refine((v) => v >= "1990-01-01");
const optionalDateSchema = z.union([z.literal(""), dateSchema]).transform((v) => (v === "" ? null : v));

export const testInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(200),
  plannedDate: optionalDateSchema,
});

export const visitSchema = z.object({
  visitDate: dateSchema.refine(notFuture),
  visitTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]),
  clinic: z.string().trim().min(2).max(100),
  doctor: z.string().trim().min(2).max(100),
  symptoms: z.string().trim().max(2000),
  diagnosis: z.string().trim().max(200),
  notes: z.string().trim().max(2000),
  medicines: z.array(z.string().trim().min(1).max(200)).max(50),
  tests: z.array(testInputSchema).max(30),
  followUpDate: optionalDateSchema,
});
export const idSchema = z.string().uuid();

export function parseMedicinesText(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function parseTestsJson(raw: string): Array<{ id?: string; name: string; plannedDate: string }> | null {
  if (!raw.trim()) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return null;
    return data
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map((item) => ({
        ...(typeof item.id === "string" && item.id ? { id: item.id } : {}),
        name: typeof item.name === "string" ? item.name : "",
        plannedDate: typeof item.plannedDate === "string" ? item.plannedDate : "",
      }))
      .filter((item) => item.name.trim().length > 0);
  } catch {
    return null;
  }
}

export const FIELD_ERROR: Record<string, string> = {
  visitDate: "invalid_date",
  visitTime: "invalid_time",
  clinic: "invalid_clinic",
  doctor: "invalid_doctor",
  symptoms: "invalid_symptoms",
  diagnosis: "invalid_diagnosis",
  notes: "invalid_notes",
  medicines: "invalid_medicines",
  tests: "invalid_tests",
  followUpDate: "invalid_follow",
};
