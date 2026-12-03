"use server";
import { cnicHmac, encryptCnic, maskCnic } from "@/lib/crypto";
import { getStore } from "@/lib/identity-store";
import { getOtpProvider } from "@/lib/otp";
import { allowRequest, requestIpHash } from "@/lib/rate-limit";
import { readToken, signToken, withMinDelay } from "@/lib/security";
import { currentUserId, endSession, revokeAllUserSessions, startSession } from "@/lib/session";
import { cnicSchema, nameSchema, otpSchema, phoneSchema } from "@/lib/validation";

type Fail = { ok: false; error: string };

export async function requestOtp(rawPhone: string): Promise<{ ok: true } | Fail> {
  return withMinDelay(400, async () => {
    const ipHash = await requestIpHash();
    const store = getStore();
    if (!(await allowRequest("otp_ip", ipHash, 12, 600))) {
      await store.audit(null, "rate_limited", ipHash);
      return { ok: false, error: "rate_limited" };
    }
    const p = phoneSchema.safeParse(rawPhone);
    if (!p.success) return { ok: false, error: "invalid_phone" };
    if (!(await allowRequest("otp_phone", p.data, 5, 600))) {
      await store.audit(null, "rate_limited", ipHash);
      return { ok: false, error: "rate_limited" };
    }
    const res = await getOtpProvider().send(p.data); // same answer whether or not the number exists
    if (!res.ok) return { ok: false, error: res.error === "rate_limited" ? "rate_limited" : "server" };
    return { ok: true };
  });
}

export async function verifyOtp(rawPhone: string, rawCode: string): Promise<{ ok: true; token: string } | Fail> {
  return withMinDelay(400, async () => {
    const ipHash = await requestIpHash();
    const store = getStore();
    if (!(await allowRequest("verify_ip", ipHash, 20, 600))) {
      await store.audit(null, "rate_limited", ipHash);
      return { ok: false, error: "rate_limited" };
    }
    const p = phoneSchema.safeParse(rawPhone);
    const c = otpSchema.safeParse(rawCode);
    if (!p.success || !c.success) {
      await store.audit(null, "otp_failed", ipHash);
      return { ok: false, error: "invalid_otp" };
    }
    if (!(await allowRequest("verify_phone", p.data, 8, 600))) {
      await store.audit(null, "rate_limited", ipHash);
      return { ok: false, error: "rate_limited" };
    }
    if (!(await getOtpProvider().check(p.data, c.data))) {
      await store.audit(null, "otp_failed", ipHash);
      return { ok: false, error: "invalid_otp" };
    }
    return { ok: true, token: signToken({ phone: p.data }, 15 * 60) };
  });
}

export async function createIdentity(input: { token: string; cnic: string; fullName: string }):
  Promise<{ ok: true; ilajkhanaId: string; cnicMask: string } | Fail> {
  // 1.2 s floor: covers the database round trips, so a refused signup and a successful one take about the same time.
  return withMinDelay(1200, async () => {
    const ipHash = await requestIpHash();
    const store = getStore();
    if (!(await allowRequest("signup_ip", ipHash, 8, 900))) {
      await store.audit(null, "rate_limited", ipHash);
      return { ok: false, error: "rate_limited" };
    }
    const t = readToken(input.token);
    if (!t) return { ok: false, error: "invalid_otp" };
    const c = cnicSchema.safeParse(input.cnic);
    if (!c.success) return { ok: false, error: "invalid_cnic" };
    const n = nameSchema.safeParse(input.fullName);
    if (!n.success) return { ok: false, error: "invalid_name" };

    const r = await store.create(
      { phone: t.phone, cnicHmac: cnicHmac(c.data), cnicEncrypted: encryptCnic(c.data), cnicMask: maskCnic(c.data), fullName: n.data },
      ipHash,
    );
    if (!r.ok) {
      await store.audit(null, "signup_failed", ipHash);
      return { ok: false, error: "signup_failed" }; // generic on purpose
    }
    await store.audit(r.profile.id, "signup", ipHash);
    await startSession(r.profile.id);
    return { ok: true, ilajkhanaId: r.profile.ilajkhanaId, cnicMask: r.profile.cnicMask };
  });
}

export async function loginWithCode(rawPhone: string, rawCode: string): Promise<{ ok: true } | Fail> {
  return withMinDelay(600, async () => {
    const ipHash = await requestIpHash();
    const store = getStore();
    if (!(await allowRequest("login_ip", ipHash, 15, 600))) {
      await store.audit(null, "rate_limited", ipHash);
      return { ok: false, error: "rate_limited" };
    }
    const p = phoneSchema.safeParse(rawPhone);
    const c = otpSchema.safeParse(rawCode);
    if (!p.success || !c.success) {
      await store.audit(null, "otp_failed", ipHash);
      return { ok: false, error: "invalid_otp" };
    }
    if (!(await allowRequest("login_phone", p.data, 8, 600))) {
      await store.audit(null, "rate_limited", ipHash);
      return { ok: false, error: "rate_limited" };
    }
    if (!(await getOtpProvider().check(p.data, c.data))) {
      await store.audit(null, "otp_failed", ipHash);
      return { ok: false, error: "invalid_otp" };
    }
    const profile = await store.findByPhone(p.data);
    if (!profile) {
      await store.audit(null, "login_failed", ipHash);
      return { ok: false, error: "login_failed" };
    }
    await store.audit(profile.id, "login", ipHash);
    await startSession(profile.id);
    return { ok: true };
  });
}

export async function logout(): Promise<{ ok: true }> {
  await endSession();
  return { ok: true };
}

export async function deleteAccount(): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  const ipHash = await requestIpHash();
  const store = getStore();
  await store.audit(uid, "account_deleted", ipHash);
  await revokeAllUserSessions(uid);
  await endSession();
  await store.remove(uid);
  return { ok: true };
}
