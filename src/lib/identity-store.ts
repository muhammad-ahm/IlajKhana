import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { newIlajkhanaId } from "./crypto";
import { adminClient, hasSupabase } from "./supabase";

export type NewIdentity = { phone: string; cnicHmac: string; cnicEncrypted: string; cnicMask: string; fullName: string };
export type Profile = { id: string; ilajkhanaId: string; phone: string; cnicMask: string; fullName: string };

export interface IdentityStore {
  /** ok:false covers every refusal (duplicate phone, duplicate CNIC, database error) so callers can stay generic. */
  create(i: NewIdentity): Promise<{ ok: true; profile: Profile } | { ok: false }>;
  findByPhone(phone: string): Promise<Profile | null>;
  findById(id: string): Promise<Profile | null>;
  remove(id: string): Promise<void>;
  audit(userId: string | null, event: string): Promise<void>;
}

// ---------- Supabase (production and staging) ----------
const COLS = "id, ilajkhana_id, phone, cnic_mask, full_name";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toProfile = (r: any): Profile => ({ id: r.id, ilajkhanaId: r.ilajkhana_id, phone: r.phone, cnicMask: r.cnic_mask, fullName: r.full_name });

export function supabaseStore(db: SupabaseClient): IdentityStore {
  const one = async (col: string, val: string) => {
    const { data } = await db.from("profiles").select(COLS).eq(col, val).maybeSingle();
    return data ? toProfile(data) : null;
  };
  return {
    async create(i) {
      // Cheap pre-check so a refused signup does not create and delete an auth user.
      const [byPhone, byCnic] = await Promise.all([
        db.from("profiles").select("id").eq("phone", i.phone).limit(1),
        db.from("profiles").select("id").eq("cnic_hmac", i.cnicHmac).limit(1),
      ]);
      if (byPhone.error || byCnic.error || byPhone.data?.length || byCnic.data?.length) return { ok: false };

      const { data: created, error } = await db.auth.admin.createUser({ phone: i.phone, phone_confirm: true });
      if (error || !created.user) return { ok: false };
      const userId = created.user.id;

      for (let attempt = 0; attempt < 3; attempt++) {
        const ilajkhanaId = newIlajkhanaId();
        const { error: e } = await db.from("profiles").insert({
          id: userId, ilajkhana_id: ilajkhanaId, phone: i.phone, cnic_hmac: i.cnicHmac,
          cnic_encrypted: i.cnicEncrypted, cnic_mask: i.cnicMask, full_name: i.fullName,
        });
        if (!e) return { ok: true, profile: { id: userId, ilajkhanaId, phone: i.phone, cnicMask: i.cnicMask, fullName: i.fullName } };
        // Only an ID clash is worth retrying. Anything else (a duplicate that raced past the pre-check) stops here.
        if (!(e.code === "23505" && e.message.includes("ilajkhana_id"))) break;
      }
      await db.auth.admin.deleteUser(userId); // roll back, so no login exists without a profile
      return { ok: false };
    },
    findByPhone: (phone) => one("phone", phone),
    findById: (id) => one("id", id),
    async remove(id) { await db.auth.admin.deleteUser(id); }, // profile row goes with it (on delete cascade)
    async audit(userId, event) { try { await db.from("audit_log").insert({ user_id: userId, event }); } catch {} },
  };
}

// ---------- In-memory (local development only, resets on restart) ----------
export function memoryStore(): IdentityStore {
  const rows = new Map<string, Profile & { cnicHmac: string }>();
  return {
    async create(i) {
      for (const r of rows.values()) if (r.phone === i.phone || r.cnicHmac === i.cnicHmac) return { ok: false };
      const profile: Profile = { id: randomUUID(), ilajkhanaId: newIlajkhanaId(), phone: i.phone, cnicMask: i.cnicMask, fullName: i.fullName };
      rows.set(profile.id, { ...profile, cnicHmac: i.cnicHmac });
      return { ok: true, profile };
    },
    async findByPhone(phone) { return [...rows.values()].find((r) => r.phone === phone) ?? null; },
    async findById(id) { return rows.get(id) ?? null; },
    async remove(id) { rows.delete(id); },
    async audit() {},
  };
}

const g = globalThis as unknown as { __ik_store?: IdentityStore };

/** Supabase when the two keys are set. Without keys it falls back to memory in development and refuses in production. */
export function getStore(): IdentityStore {
  if (g.__ik_store) return g.__ik_store;
  if (hasSupabase()) return (g.__ik_store = supabaseStore(adminClient()));
  if (process.env.NODE_ENV === "production") throw new Error("Supabase keys are required in production");
  console.warn("[dev] Supabase keys not set: using the in-memory store. Data resets when the server restarts.");
  return (g.__ik_store = memoryStore());
}
