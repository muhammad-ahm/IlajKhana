import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { secretKey } from "./crypto";
import { safeEqual } from "./security";
import { adminClient, hasSupabase } from "./supabase";

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

export interface OtpProvider {
  send(phone: string): Promise<{ ok: true } | { ok: false; error: "rate_limited" | "send_failed" }>;
  check(phone: string, code: string): Promise<boolean>;
}

type Challenge = { codeHmac: string; attempts: number; expiresAt: number; sentAt: number };

export interface ChallengeStore {
  get(phone: string): Promise<Challenge | null>;
  save(phone: string, challenge: Challenge): Promise<boolean>;
  incrementAttempts(phone: string, nextAttempts: number): Promise<void>;
  remove(phone: string): Promise<void>;
}

function hashOtp(phone: string, code: string): string {
  return createHmac("sha256", secretKey("SESSION_SECRET")).update(`otp:${phone}:${code}`).digest("hex");
}

export function memoryChallengeStore(): ChallengeStore {
  const rows = new Map<string, Challenge>();
  return {
    async get(phone) {
      return rows.get(phone) ?? null;
    },
    async save(phone, challenge) {
      rows.set(phone, challenge);
      return true;
    },
    async incrementAttempts(phone, nextAttempts) {
      const c = rows.get(phone);
      if (c) c.attempts = nextAttempts;
    },
    async remove(phone) {
      rows.delete(phone);
    },
  };
}

function supabaseChallengeStore(): ChallengeStore {
  const db = adminClient();
  return {
    async get(phone) {
      const { data } = await db
        .from("otp_challenges")
        .select("code_hmac, attempts, expires_at, sent_at")
        .eq("phone", phone)
        .maybeSingle();
      if (!data) return null;
      const r = data as { code_hmac: string; attempts: number; expires_at: string; sent_at: string };
      return {
        codeHmac: r.code_hmac,
        attempts: r.attempts,
        expiresAt: new Date(r.expires_at).getTime(),
        sentAt: new Date(r.sent_at).getTime(),
      };
    },
    async save(phone, c) {
      const { error } = await db.from("otp_challenges").upsert({
        phone,
        code_hmac: c.codeHmac,
        attempts: c.attempts,
        expires_at: new Date(c.expiresAt).toISOString(),
        sent_at: new Date(c.sentAt).toISOString(),
      });
      return !error;
    },
    async incrementAttempts(phone, nextAttempts) {
      await db.from("otp_challenges").update({ attempts: nextAttempts }).eq("phone", phone);
    },
    async remove(phone) {
      await db.from("otp_challenges").delete().eq("phone", phone);
    },
  };
}

const g = globalThis as unknown as { __ik_otp_store?: ChallengeStore };
function getChallengeStore(): ChallengeStore {
  if (g.__ik_otp_store) return g.__ik_otp_store;
  if (hasSupabase()) return (g.__ik_otp_store = supabaseChallengeStore());
  return (g.__ik_otp_store = memoryChallengeStore());
}

/** Builds an OTP provider backed by HMAC-hashed challenges, 60s resend cooldown, 5 min TTL, and 5-attempt lockout. */
export function createChallengeOtpProvider(
  deliver: (phone: string, code: string) => Promise<boolean>,
  store: ChallengeStore = getChallengeStore(),
): OtpProvider {
  return {
    async send(phone) {
      const existing = await store.get(phone);
      const now = Date.now();
      if (existing && existing.expiresAt > now && now - existing.sentAt < OTP_RESEND_COOLDOWN_MS) {
        return { ok: false, error: "rate_limited" };
      }
      const code = String(randomInt(100000, 1000000));
      const saved = await store.save(phone, {
        codeHmac: hashOtp(phone, code),
        attempts: 0,
        expiresAt: now + OTP_TTL_MS,
        sentAt: now,
      });
      if (!saved) return { ok: false, error: "send_failed" };
      const sent = await deliver(phone, code);
      if (!sent) {
        await store.remove(phone);
        return { ok: false, error: "send_failed" };
      }
      return { ok: true };
    },

    async check(phone, code) {
      const challenge = await store.get(phone);
      if (!challenge) return false;
      if (challenge.expiresAt <= Date.now() || challenge.attempts >= OTP_MAX_ATTEMPTS) {
        await store.remove(phone);
        return false;
      }
      const expected = hashOtp(phone, code);
      if (!safeEqual(expected, challenge.codeHmac)) {
        const next = challenge.attempts + 1;
        if (next >= OTP_MAX_ATTEMPTS) await store.remove(phone);
        else await store.incrementAttempts(phone, next);
        return false;
      }
      await store.remove(phone);
      return true;
    },
  };
}

async function sendViaWebhook(phone: string, code: string): Promise<boolean> {
  const url = process.env.SMS_WEBHOOK_URL;
  if (!url) throw new Error("SMS_WEBHOOK_URL is required when OTP_PROVIDER=webhook");
  const token = process.env.SMS_WEBHOOK_TOKEN;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      phone,
      code,
      message: `Your IlajKhana verification code is ${code}. It expires in 5 minutes.`,
    }),
  });
  return res.ok;
}

async function sendViaTwilio(phone: string, code: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const auth = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !auth || !from) {
    throw new Error("TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER are required when OTP_PROVIDER=twilio");
  }
  const body = new URLSearchParams({
    To: phone,
    From: from,
    Body: `Your IlajKhana verification code is ${code}. Valid for 5 minutes.`,
  });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${auth}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  return res.ok;
}

function supabaseAuthOtpProvider(): OtpProvider {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase URL and key are required when OTP_PROVIDER=supabase");
  const authClient = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    async send(phone) {
      const { error } = await authClient().auth.signInWithOtp({ phone });
      return error ? { ok: false, error: "send_failed" } : { ok: true };
    },
    async check(phone, code) {
      const { data, error } = await authClient().auth.verifyOtp({ phone, token: code, type: "sms" });
      return !error && Boolean(data.user);
    },
  };
}

const dev: OtpProvider = {
  async send(phone) {
    console.log(`[dev OTP] ${phone} -> 123456`);
    return { ok: true };
  },
  async check(_phone, code) {
    return code === "123456";
  },
};

export function getOtpProvider(): OtpProvider {
  const name = process.env.OTP_PROVIDER ?? "dev";
  if (name === "dev") {
    if (process.env.NODE_ENV === "production") throw new Error("OTP_PROVIDER=dev is not allowed in production");
    return dev;
  }
  if (name === "webhook") return createChallengeOtpProvider(sendViaWebhook);
  if (name === "twilio") return createChallengeOtpProvider(sendViaTwilio);
  if (name === "supabase") return supabaseAuthOtpProvider();
  throw new Error(`Unsupported OTP_PROVIDER: "${name}"`);
}
