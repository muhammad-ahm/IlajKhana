"use server";
import { cnicHmac, encryptCnic, maskCnic, newIlajkhanaId } from "@/lib/crypto";
import { getOtpProvider } from "@/lib/otp";
import { readToken, signToken, withMinDelay } from "@/lib/security";
import { cnicSchema, nameSchema, otpSchema, phoneSchema } from "@/lib/validation";

type Fail = { ok: false; error: string };

// Dev-only memory store. Story S1-3 replaces this with an insert into public.profiles.
const g = globalThis as unknown as { __mt?: { cnic: Set<string>; phone: Set<string> } };
const store = (g.__mt ??= { cnic: new Set(), phone: new Set() });

export async function requestOtp(rawPhone: string): Promise<{ ok: true } | Fail> {
  return withMinDelay(400, async () => {
    const p = phoneSchema.safeParse(rawPhone);
    if (!p.success) return { ok: false, error: "invalid_phone" };
    await getOtpProvider().send(p.data); // same answer whether or not the number exists
    return { ok: true };
  });
}

export async function verifyOtp(rawPhone: string, rawCode: string): Promise<{ ok: true; token: string } | Fail> {
  return withMinDelay(400, async () => {
    const p = phoneSchema.safeParse(rawPhone);
    const c = otpSchema.safeParse(rawCode);
    if (!p.success || !c.success || !(await getOtpProvider().check(p.data, c.data))) return { ok: false, error: "invalid_otp" };
    return { ok: true, token: signToken({ phone: p.data }, 15 * 60) };
  });
}

export async function createIdentity(input: { token: string; cnic: string; fullName: string }):
  Promise<{ ok: true; ilajkhanaId: string; meditrailId: string; cnicMask: string } | Fail> {
  return withMinDelay(400, async () => {
    const t = readToken(input.token);
    if (!t) return { ok: false, error: "invalid_otp" };
    const c = cnicSchema.safeParse(input.cnic);
    if (!c.success) return { ok: false, error: "invalid_cnic" };
    const n = nameSchema.safeParse(input.fullName);
    if (!n.success) return { ok: false, error: "invalid_name" };

    const hmac = cnicHmac(c.data);
    if (store.cnic.has(hmac) || store.phone.has(t.phone)) return { ok: false, error: "signup_failed" }; // generic on purpose
    const record = { phone: t.phone, cnic_hmac: hmac, cnic_encrypted: encryptCnic(c.data), cnic_mask: maskCnic(c.data), full_name: n.data, ilajkhana_id: newIlajkhanaId() };
    store.cnic.add(hmac);
    store.phone.add(t.phone);
    return { ok: true, ilajkhanaId: record.ilajkhana_id, meditrailId: record.ilajkhana_id, cnicMask: record.cnic_mask };
  });
}
