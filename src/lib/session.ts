import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { secretKey } from "./crypto";
import { safeEqual } from "./security";
import { adminClient, hasSupabase } from "./supabase";

const NAME = "ik_session";
const TTL = 7 * 24 * 3600; // seconds

// "session:" prefix keeps this signature different from the short-lived signup token.
const sign = (body: string) => createHmac("sha256", secretKey("SESSION_SECRET")).update(`session:${body}`).digest("base64url");

export interface SessionStore {
  create(sessionId: string, userId: string, expiresAtIso: string): Promise<boolean>;
  isActive(sessionId: string, userId: string): Promise<boolean>;
  revoke(sessionId: string): Promise<void>;
  revokeAllForUser(userId: string): Promise<void>;
}

export function memorySessionStore(): SessionStore {
  const rows = new Map<string, { userId: string; expiresAt: number; revokedAt: number | null }>();
  return {
    async create(sessionId, userId, expiresAtIso) {
      rows.set(sessionId, { userId, expiresAt: new Date(expiresAtIso).getTime(), revokedAt: null });
      return true;
    },
    async isActive(sessionId, userId) {
      const s = rows.get(sessionId);
      return Boolean(s && s.userId === userId && !s.revokedAt && s.expiresAt > Date.now());
    },
    async revoke(sessionId) {
      const s = rows.get(sessionId);
      if (s) s.revokedAt = Date.now();
    },
    async revokeAllForUser(userId) {
      const now = Date.now();
      for (const s of rows.values()) if (s.userId === userId && !s.revokedAt) s.revokedAt = now;
    },
  };
}

function supabaseSessionStore(): SessionStore {
  const db = adminClient();
  return {
    async create(sessionId, userId, expiresAtIso) {
      const { error } = await db.from("user_sessions").insert({ id: sessionId, user_id: userId, expires_at: expiresAtIso });
      return !error;
    },
    async isActive(sessionId, userId) {
      const { data } = await db
        .from("user_sessions")
        .select("id, expires_at, revoked_at")
        .eq("id", sessionId)
        .eq("user_id", userId)
        .maybeSingle();
      if (!data) return false;
      const r = data as { expires_at: string; revoked_at: string | null };
      return !r.revoked_at && new Date(r.expires_at).getTime() > Date.now();
    },
    async revoke(sessionId) {
      await db.from("user_sessions").update({ revoked_at: new Date().toISOString() }).eq("id", sessionId);
    },
    async revokeAllForUser(userId) {
      await db.from("user_sessions").update({ revoked_at: new Date().toISOString() }).eq("user_id", userId).is("revoked_at", null);
    },
  };
}

const g = globalThis as unknown as { __ik_sessions?: SessionStore };
export function getSessionStore(): SessionStore {
  if (g.__ik_sessions) return g.__ik_sessions;
  if (hasSupabase()) return (g.__ik_sessions = supabaseSessionStore());
  if (process.env.NODE_ENV === "production") throw new Error("Supabase keys are required in production");
  return (g.__ik_sessions = memorySessionStore());
}

function parseCookie(raw: string | undefined): { uid: string; sid: string; exp: number } | null {
  const [body, sig] = raw?.split(".") ?? [];
  if (!body || !sig || !safeEqual(sig, sign(body))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString());
    if (typeof p.uid === "string" && typeof p.sid === "string" && typeof p.exp === "number" && p.exp > Date.now() / 1000) {
      return { uid: p.uid, sid: p.sid, exp: p.exp };
    }
    return null;
  } catch {
    return null;
  }
}

/** Signed, HttpOnly cookie backed by a server-side revocable session record. */
export async function startSession(userId: string) {
  const sid = randomUUID();
  const exp = Math.floor(Date.now() / 1000) + TTL;
  const ok = await getSessionStore().create(sid, userId, new Date(exp * 1000).toISOString());
  if (!ok) throw new Error("Failed to persist session");
  const body = Buffer.from(JSON.stringify({ uid: userId, sid, exp })).toString("base64url");
  (await cookies()).set(NAME, `${body}.${sign(body)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TTL,
  });
}

export async function currentUserId(): Promise<string | null> {
  const parsed = parseCookie((await cookies()).get(NAME)?.value);
  if (!parsed) return null;
  const active = await getSessionStore().isActive(parsed.sid, parsed.uid);
  return active ? parsed.uid : null;
}

export async function endSession() {
  const store = await cookies();
  const parsed = parseCookie(store.get(NAME)?.value);
  if (parsed) await getSessionStore().revoke(parsed.sid);
  store.delete(NAME);
}

export async function revokeAllUserSessions(userId: string) {
  await getSessionStore().revokeAllForUser(userId);
}
