import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { secretKey } from "./crypto";

/** Sensitive endpoints take at least `ms`, so response time reveals nothing. */
export async function withMinDelay<T>(ms: number, fn: () => Promise<T>): Promise<T> {
  const start = Date.now();
  try {
    return await fn();
  } finally {
    const wait = ms - (Date.now() - start);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const sign = (body: string) => createHmac("sha256", secretKey("SESSION_SECRET")).update(body).digest("base64url");

/** Short-lived proof that a phone passed OTP. Replace with a Supabase session in story S1-3. */
export function signToken(payload: { phone: string }, ttlSec: number): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readToken(token: string): { phone: string } | null {
  const [body, sig] = token.split(".");
  if (!body || !sig || !safeEqual(sig, sign(body))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof p.phone === "string" && p.exp > Date.now() / 1000 ? { phone: p.phone } : null;
  } catch {
    return null;
  }
}
