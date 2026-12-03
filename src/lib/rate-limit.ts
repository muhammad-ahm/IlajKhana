import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { secretKey } from "./crypto";
import { adminClient, hasSupabase } from "./supabase";

/** Keyed hash of client IP for rate limits and audit_log. Never stores raw IP addresses. */
export function hashIp(ip: string): string {
  return createHmac("sha256", secretKey("SESSION_SECRET")).update(`ip:${ip}`).digest("hex").slice(0, 32);
}

/** Reads client IP safely from proxy headers (Vercel / reverse proxy) when inside a request. */
export async function requestIpHash(): Promise<string> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
    const real = h.get("x-real-ip")?.trim();
    const raw = forwarded || real || "unknown";
    return hashIp(raw);
  } catch {
    return hashIp("local");
  }
}

export interface RateLimiter {
  consume(key: string, limit: number, windowSeconds: number): Promise<boolean>;
}

export function memoryRateLimiter(): RateLimiter {
  const buckets = new Map<string, { hits: number; resetAt: number }>();
  return {
    async consume(key, limit, windowSeconds) {
      const now = Date.now();
      const cur = buckets.get(key);
      if (!cur || cur.resetAt <= now) {
        buckets.set(key, { hits: 1, resetAt: now + windowSeconds * 1000 });
        return true;
      }
      cur.hits += 1;
      return cur.hits <= limit;
    },
  };
}

export function supabaseRateLimiter(): RateLimiter {
  const db = adminClient();
  return {
    async consume(key, limit, windowSeconds) {
      const { data, error } = await db.rpc("consume_rate_limit", {
        p_key: key,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      });
      if (error) return false;
      return Boolean(data);
    },
  };
}

const g = globalThis as unknown as { __ik_rl?: RateLimiter };
export function getRateLimiter(): RateLimiter {
  if (g.__ik_rl) return g.__ik_rl;
  if (hasSupabase()) return (g.__ik_rl = supabaseRateLimiter());
  if (process.env.NODE_ENV === "production") throw new Error("Supabase keys are required in production");
  return (g.__ik_rl = memoryRateLimiter());
}

export async function allowRequest(scope: string, identifier: string, limit: number, windowSeconds: number): Promise<boolean> {
  return getRateLimiter().consume(`${scope}:${identifier}`, limit, windowSeconds);
}
