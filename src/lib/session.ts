import "server-only";
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { secretKey } from "./crypto";
import { safeEqual } from "./security";

const NAME = "ik_session";
const TTL = 7 * 24 * 3600; // seconds
// "session:" prefix keeps this signature different from the short-lived signup token.
const sign = (body: string) => createHmac("sha256", secretKey("SESSION_SECRET")).update(`session:${body}`).digest("base64url");

/** Signed, HttpOnly cookie. No server-side revocation yet: logging out only clears the cookie. */
export async function startSession(userId: string) {
  const body = Buffer.from(JSON.stringify({ uid: userId, exp: Math.floor(Date.now() / 1000) + TTL })).toString("base64url");
  (await cookies()).set(NAME, `${body}.${sign(body)}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: TTL });
}

export async function currentUserId(): Promise<string | null> {
  const raw = (await cookies()).get(NAME)?.value;
  const [body, sig] = raw?.split(".") ?? [];
  if (!body || !sig || !safeEqual(sig, sign(body))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof p.uid === "string" && p.exp > Date.now() / 1000 ? p.uid : null;
  } catch {
    return null;
  }
}

export async function endSession() { (await cookies()).delete(NAME); }
