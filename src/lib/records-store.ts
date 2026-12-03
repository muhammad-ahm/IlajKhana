import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getStore } from "./identity-store";
import { withMinDelay } from "./security";
import { adminClient, hasSupabase } from "./supabase";
import { medicineEndDate, todayIso } from "./visit-helpers";
import { getVisitStore, type ClientVisit } from "./visit-store";

export type FamilyRelation = "me" | "mother" | "father" | "spouse" | "son" | "daughter" | "other";
export type FamilyProfile = { id: string; name: string; relation: FamilyRelation; isActive: boolean };
export type EmergencyCard = { bloodGroup: string; allergies: string[]; currentMeds: string; contactName: string; contactPhone: string };
export type ReminderKind = "med" | "test" | "report" | "visit";
export type ReminderChannels = { wa: boolean; sms: boolean; email: boolean };
export type ReminderItem = { id: string; title: string; when: string; kind: ReminderKind; enabled: boolean; visitId: string | null };
export type VisitReminderSyncInput = {
  visitDate: string;
  doctor: string;
  followUpDate: string | null;
  medicines: string[];
  tests: Array<{ name: string; plannedDate: string | null }>;
};
export type ShareStatus = "active" | "expired" | "revoked";
export type SharePass = { id: string; visitIds: string[]; status: ShareStatus; expiresAt: string; createdAt: string };
export type ShareLogEntry = { id: string; who: string | null; count: number; status: "viewed" | ShareStatus; at: string };
export type DoctorPassView = {
  patientName: string;
  expiresAt: string;
  emergency: EmergencyCard;
  visits: ClientVisit[];
  activeMedicines: string[];
};

const DURATION_MS: Record<"h1" | "h24" | "d7", number> = {
  h1: 3600 * 1000,
  h24: 24 * 3600 * 1000,
  d7: 7 * 24 * 3600 * 1000,
};

const emptyEmergency = (): EmergencyCard => ({ bloodGroup: "", allergies: [], currentMeds: "", contactName: "", contactPhone: "" });
const defaultChannels = (): ReminderChannels => ({ wa: true, sms: true, email: false });

export interface RecordsStore {
  listProfiles(userId: string, selfName: string): Promise<FamilyProfile[]>;
  getActiveProfileId(userId: string, selfName: string): Promise<string | null>;
  addProfile(userId: string, name: string, relation: Exclude<FamilyRelation, "me">): Promise<FamilyProfile | null>;
  setActiveProfile(userId: string, profileId: string): Promise<boolean>;
  removeProfile(userId: string, profileId: string): Promise<boolean>;

  getEmergencyCard(userId: string): Promise<EmergencyCard>;
  saveEmergencyCard(userId: string, card: EmergencyCard): Promise<boolean>;

  getReminderChannels(userId: string): Promise<ReminderChannels>;
  setReminderChannel(userId: string, channel: keyof ReminderChannels, enabled: boolean): Promise<boolean>;
  listReminders(userId: string): Promise<ReminderItem[]>;
  addReminder(userId: string, input: { title: string; when: string; kind: ReminderKind; visitId?: string | null }): Promise<ReminderItem | null>;
  toggleReminder(userId: string, id: string, enabled: boolean): Promise<boolean>;
  removeReminder(userId: string, id: string): Promise<boolean>;
  syncVisitReminders(userId: string, visitId: string, visit: VisitReminderSyncInput): Promise<void>;
  removeVisitReminders(userId: string, visitId: string): Promise<void>;

  listSharePasses(userId: string): Promise<SharePass[]>;
  listShareLog(userId: string): Promise<ShareLogEntry[]>;
  createSharePass(userId: string, visitIds: string[], duration: "h1" | "h24" | "d7"): Promise<SharePass | null>;
  revokeSharePass(userId: string, passId: string): Promise<boolean>;
  getDoctorView(passId: string): Promise<DoctorPassView | null>;
}

function buildAutoReminders(visit: VisitReminderSyncInput) {
  const today = todayIso();
  const rows: Array<{ title: string; when: string; kind: ReminderKind }> = [];
  for (const t of visit.tests) {
    if (t.plannedDate && t.plannedDate >= today) {
      rows.push({ title: `Test: ${t.name}`, when: t.plannedDate, kind: "test" });
    }
  }
  if (visit.followUpDate && visit.followUpDate >= today) {
    rows.push({ title: `Follow-up: ${visit.doctor}`, when: visit.followUpDate, kind: "visit" });
  }
  for (const med of visit.medicines) {
    const end = medicineEndDate(visit.visitDate, med);
    if (end && end >= today) {
      rows.push({ title: med, when: "08:00, 20:00", kind: "med" });
    }
  }
  return rows;
}

function normalizePassStatus(status: string, expiresAt: string): ShareStatus {
  if (status === "revoked") return "revoked";
  return new Date(expiresAt).getTime() <= Date.now() ? "expired" : "active";
}

// ---------- Supabase ----------
export function supabaseRecordsStore(db: SupabaseClient): RecordsStore {
  async function ensureSelfProfile(userId: string, selfName: string): Promise<FamilyProfile[]> {
    const { data } = await db
      .from("family_profiles")
      .select("id, name, relation, is_active")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    let rows = (data ?? []) as Array<{ id: string; name: string; relation: FamilyRelation; is_active: boolean }>;
    if (!rows.some((r) => r.relation === "me")) {
      const id = randomUUID();
      const makeActive = rows.length === 0 || !rows.some((r) => r.is_active);
      await db.from("family_profiles").insert({ id, user_id: userId, name: selfName || "You", relation: "me", is_active: makeActive });
      const refreshed = await db
        .from("family_profiles")
        .select("id, name, relation, is_active")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      rows = (refreshed.data ?? []) as typeof rows;
    }
    return rows.map((r) => ({ id: r.id, name: r.name, relation: r.relation, isActive: r.is_active }));
  }

  return {
    listProfiles: ensureSelfProfile,
    async getActiveProfileId(userId, selfName) {
      const profiles = await ensureSelfProfile(userId, selfName);
      const active = profiles.find((p) => p.isActive) ?? profiles.find((p) => p.relation === "me");
      return !active || active.relation === "me" ? null : active.id;
    },
    async addProfile(userId, name, relation) {
      const id = randomUUID();
      const { error } = await db.from("family_profiles").insert({ id, user_id: userId, name, relation, is_active: false });
      return error ? null : { id, name, relation, isActive: false };
    },
    async setActiveProfile(userId, profileId) {
      const { data } = await db.from("family_profiles").select("id").eq("id", profileId).eq("user_id", userId).maybeSingle();
      if (!data) return false;
      await db.from("family_profiles").update({ is_active: false }).eq("user_id", userId);
      const { error } = await db.from("family_profiles").update({ is_active: true }).eq("id", profileId).eq("user_id", userId);
      return !error;
    },
    async removeProfile(userId, profileId) {
      const { data } = await db.from("family_profiles").select("id, relation, is_active").eq("id", profileId).eq("user_id", userId).maybeSingle();
      const row = data as { id: string; relation: string; is_active: boolean } | null;
      if (!row || row.relation === "me") return false;
      const { error } = await db.from("family_profiles").delete().eq("id", profileId).eq("user_id", userId);
      if (error) return false;
      if (row.is_active) await db.from("family_profiles").update({ is_active: true }).eq("user_id", userId).eq("relation", "me");
      return true;
    },

    async getEmergencyCard(userId) {
      const { data } = await db
        .from("emergency_cards")
        .select("blood_group, allergies, current_meds, contact_name, contact_phone")
        .eq("user_id", userId)
        .maybeSingle();
      if (!data) return emptyEmergency();
      const r = data as { blood_group: string; allergies: string[] | null; current_meds: string; contact_name: string; contact_phone: string };
      return { bloodGroup: r.blood_group ?? "", allergies: r.allergies ?? [], currentMeds: r.current_meds ?? "", contactName: r.contact_name ?? "", contactPhone: r.contact_phone ?? "" };
    },
    async saveEmergencyCard(userId, card) {
      const { error } = await db.from("emergency_cards").upsert({
        user_id: userId,
        blood_group: card.bloodGroup,
        allergies: card.allergies,
        current_meds: card.currentMeds,
        contact_name: card.contactName,
        contact_phone: card.contactPhone,
        updated_at: new Date().toISOString(),
      });
      return !error;
    },

    async getReminderChannels(userId) {
      const { data } = await db.from("reminder_preferences").select("wa, sms, email").eq("user_id", userId).maybeSingle();
      if (!data) return defaultChannels();
      const r = data as ReminderChannels;
      return { wa: Boolean(r.wa), sms: Boolean(r.sms), email: Boolean(r.email) };
    },
    async setReminderChannel(userId, channel, enabled) {
      const cur = await this.getReminderChannels(userId);
      const { error } = await db.from("reminder_preferences").upsert({ user_id: userId, ...cur, [channel]: enabled });
      return !error;
    },
    async listReminders(userId) {
      const { data } = await db
        .from("reminders")
        .select("id, title, when_text, kind, enabled, visit_id")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      return ((data ?? []) as Array<{ id: string; title: string; when_text: string; kind: ReminderKind; enabled: boolean; visit_id: string | null }>).map((r) => ({
        id: r.id, title: r.title, when: r.when_text, kind: r.kind, enabled: r.enabled, visitId: r.visit_id,
      }));
    },
    async addReminder(userId, input) {
      const id = randomUUID();
      const { error } = await db.from("reminders").insert({
        id, user_id: userId, title: input.title, when_text: input.when, kind: input.kind, enabled: true, visit_id: input.visitId ?? null,
      });
      return error ? null : { id, title: input.title, when: input.when, kind: input.kind, enabled: true, visitId: input.visitId ?? null };
    },
    async toggleReminder(userId, id, enabled) {
      const { error } = await db.from("reminders").update({ enabled }).eq("id", id).eq("user_id", userId);
      return !error;
    },
    async removeReminder(userId, id) {
      const { error } = await db.from("reminders").delete().eq("id", id).eq("user_id", userId);
      return !error;
    },
    async syncVisitReminders(userId, visitId, visit) {
      await db.from("reminders").delete().eq("user_id", userId).eq("visit_id", visitId).eq("auto_generated", true);
      const items = buildAutoReminders(visit);
      if (!items.length) return;
      await db.from("reminders").insert(
        items.map((item) => ({
          id: randomUUID(),
          user_id: userId,
          title: item.title,
          when_text: item.when,
          kind: item.kind,
          enabled: true,
          visit_id: visitId,
          auto_generated: true,
        })),
      );
    },
    async removeVisitReminders(userId, visitId) {
      await db.from("reminders").delete().eq("user_id", userId).eq("visit_id", visitId);
    },

    async listSharePasses(userId) {
      const { data } = await db
        .from("share_passes")
        .select("id, visit_ids, status, expires_at, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      return ((data ?? []) as Array<{ id: string; visit_ids: string[]; status: string; expires_at: string; created_at: string }>).map((p) => ({
        id: p.id, visitIds: p.visit_ids ?? [], status: normalizePassStatus(p.status, p.expires_at), expiresAt: p.expires_at, createdAt: p.created_at,
      }));
    },
    async listShareLog(userId) {
      const { data } = await db
        .from("share_access_log")
        .select("id, who, record_count, status, accessed_at")
        .eq("user_id", userId)
        .order("accessed_at", { ascending: false });
      return ((data ?? []) as Array<{ id: string; who: string | null; record_count: number; status: ShareLogEntry["status"]; accessed_at: string }>).map((l) => ({
        id: l.id, who: l.who, count: l.record_count, status: l.status, at: l.accessed_at,
      }));
    },
    async createSharePass(userId, visitIds, duration) {
      const { data: ownedRows } = await db.from("visits").select("id").eq("user_id", userId).in("id", visitIds);
      const validIds = ((ownedRows ?? []) as Array<{ id: string }>).map((r) => r.id);
      if (!validIds.length) return null;
      const id = randomBytes(16).toString("base64url");
      const createdAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + DURATION_MS[duration]).toISOString();
      const { error } = await db.from("share_passes").insert({ id, user_id: userId, visit_ids: validIds, status: "active", expires_at: expiresAt, created_at: createdAt });
      return error ? null : { id, visitIds: validIds, status: "active", expiresAt, createdAt };
    },
    async revokeSharePass(userId, passId) {
      const { error } = await db.from("share_passes").update({ status: "revoked" }).eq("id", passId).eq("user_id", userId);
      return !error;
    },
    async getDoctorView(passId) {
      return withMinDelay(150, async () => {
        const { data } = await db.from("share_passes").select("id, user_id, visit_ids, status, expires_at").eq("id", passId).maybeSingle();
        const pass = data as { id: string; user_id: string; visit_ids: string[]; status: string; expires_at: string } | null;
        if (!pass || normalizePassStatus(pass.status, pass.expires_at) !== "active") return null;

        await db.from("share_access_log").insert({
          id: randomUUID(), user_id: pass.user_id, pass_id: pass.id, who: "Doctor scan (QR)", record_count: pass.visit_ids.length, status: "viewed",
        });

        const [profile, emergency, visits] = await Promise.all([
          getStore().findById(pass.user_id),
          this.getEmergencyCard(pass.user_id),
          Promise.all(pass.visit_ids.map((vid) => getVisitStore().get(pass.user_id, vid))),
        ]);
        const validVisits = visits.filter((v): v is ClientVisit => Boolean(v)).sort((a, b) => b.visitDate.localeCompare(a.visitDate));
        return {
          patientName: profile?.fullName ?? "Patient",
          expiresAt: pass.expires_at,
          emergency,
          visits: validVisits,
          activeMedicines: validVisits.flatMap((v) => v.medicines),
        };
      });
    },
  };
}

// ---------- In-memory (local development only) ----------
export function memoryRecordsStore(): RecordsStore {
  const profilesByUser = new Map<string, FamilyProfile[]>();
  const emergencyByUser = new Map<string, EmergencyCard>();
  const channelsByUser = new Map<string, ReminderChannels>();
  const remindersByUser = new Map<string, Array<ReminderItem & { autoGenerated?: boolean }>>();
  const passesById = new Map<string, SharePass & { userId: string }>();
  const logsByUser = new Map<string, ShareLogEntry[]>();

  function ensureSelf(userId: string, selfName: string): FamilyProfile[] {
    let list = profilesByUser.get(userId);
    if (!list) {
      list = [{ id: randomUUID(), name: selfName || "You", relation: "me", isActive: true }];
      profilesByUser.set(userId, list);
    }
    return list;
  }

  return {
    async listProfiles(userId, selfName) {
      return ensureSelf(userId, selfName).map((p) => ({ ...p }));
    },
    async getActiveProfileId(userId, selfName) {
      const list = ensureSelf(userId, selfName);
      const active = list.find((p) => p.isActive) ?? list[0];
      return !active || active.relation === "me" ? null : active.id;
    },
    async addProfile(userId, name, relation) {
      const list = ensureSelf(userId, "You");
      const created: FamilyProfile = { id: randomUUID(), name, relation, isActive: false };
      list.push(created);
      return { ...created };
    },
    async setActiveProfile(userId, profileId) {
      const list = profilesByUser.get(userId);
      if (!list || !list.some((p) => p.id === profileId)) return false;
      for (const p of list) p.isActive = p.id === profileId;
      return true;
    },
    async removeProfile(userId, profileId) {
      const list = profilesByUser.get(userId);
      if (!list) return false;
      const target = list.find((p) => p.id === profileId);
      if (!target || target.relation === "me") return false;
      const next = list.filter((p) => p.id !== profileId);
      if (target.isActive && next[0]) next[0].isActive = true;
      profilesByUser.set(userId, next);
      return true;
    },

    async getEmergencyCard(userId) {
      return { ...(emergencyByUser.get(userId) ?? emptyEmergency()) };
    },
    async saveEmergencyCard(userId, card) {
      emergencyByUser.set(userId, { ...card, allergies: [...card.allergies] });
      return true;
    },

    async getReminderChannels(userId) {
      return { ...(channelsByUser.get(userId) ?? defaultChannels()) };
    },
    async setReminderChannel(userId, channel, enabled) {
      const cur = await this.getReminderChannels(userId);
      channelsByUser.set(userId, { ...cur, [channel]: enabled });
      return true;
    },
    async listReminders(userId) {
      return (remindersByUser.get(userId) ?? []).map(({ autoGenerated: _auto, ...rest }) => rest);
    },
    async addReminder(userId, input) {
      const item: ReminderItem & { autoGenerated?: boolean } = {
        id: randomUUID(),
        title: input.title,
        when: input.when,
        kind: input.kind,
        enabled: true,
        visitId: input.visitId ?? null,
        autoGenerated: false,
      };
      const list = remindersByUser.get(userId) ?? [];
      list.unshift(item);
      remindersByUser.set(userId, list);
      const { autoGenerated: _auto, ...out } = item;
      return out;
    },
    async toggleReminder(userId, id, enabled) {
      const list = remindersByUser.get(userId);
      const item = list?.find((r) => r.id === id);
      if (!item) return false;
      item.enabled = enabled;
      return true;
    },
    async removeReminder(userId, id) {
      const list = remindersByUser.get(userId);
      if (!list) return false;
      const next = list.filter((r) => r.id !== id);
      if (next.length === list.length) return false;
      remindersByUser.set(userId, next);
      return true;
    },
    async syncVisitReminders(userId, visitId, visit) {
      const existing = (remindersByUser.get(userId) ?? []).filter((r) => !(r.visitId === visitId && r.autoGenerated));
      const generated = buildAutoReminders(visit).map((item) => ({
        id: randomUUID(),
        title: item.title,
        when: item.when,
        kind: item.kind,
        enabled: true,
        visitId,
        autoGenerated: true,
      }));
      remindersByUser.set(userId, [...generated, ...existing]);
    },
    async removeVisitReminders(userId, visitId) {
      const list = remindersByUser.get(userId);
      if (list) remindersByUser.set(userId, list.filter((r) => r.visitId !== visitId));
    },

    async listSharePasses(userId) {
      return [...passesById.values()]
        .filter((p) => p.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((p) => ({ id: p.id, visitIds: [...p.visitIds], status: normalizePassStatus(p.status, p.expiresAt), expiresAt: p.expiresAt, createdAt: p.createdAt }));
    },
    async listShareLog(userId) {
      return [...(logsByUser.get(userId) ?? [])];
    },
    async createSharePass(userId, visitIds, duration) {
      const myVisits = await getVisitStore().list(userId);
      const ownedSet = new Set(myVisits.map((v) => v.id));
      const validIds = visitIds.filter((id) => ownedSet.has(id));
      if (!validIds.length) return null;
      const id = randomBytes(16).toString("base64url");
      const createdAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + DURATION_MS[duration]).toISOString();
      const rec = { id, userId, visitIds: validIds, status: "active" as const, expiresAt, createdAt };
      passesById.set(id, rec);
      return { id, visitIds: validIds, status: "active", expiresAt, createdAt };
    },
    async revokeSharePass(userId, passId) {
      const pass = passesById.get(passId);
      if (!pass || pass.userId !== userId) return false;
      pass.status = "revoked";
      return true;
    },
    async getDoctorView(passId) {
      const pass = passesById.get(passId);
      if (!pass || normalizePassStatus(pass.status, pass.expiresAt) !== "active") return null;

      const logs = logsByUser.get(pass.userId) ?? [];
      logs.unshift({ id: randomUUID(), who: "Doctor scan (QR)", count: pass.visitIds.length, status: "viewed", at: new Date().toISOString() });
      logsByUser.set(pass.userId, logs);

      const [profile, emergency, visits] = await Promise.all([
        getStore().findById(pass.userId),
        this.getEmergencyCard(pass.userId),
        Promise.all(pass.visitIds.map((vid) => getVisitStore().get(pass.userId, vid))),
      ]);
      const validVisits = visits.filter((v): v is ClientVisit => Boolean(v)).sort((a, b) => b.visitDate.localeCompare(a.visitDate));
      return {
        patientName: profile?.fullName ?? "Patient",
        expiresAt: pass.expiresAt,
        emergency,
        visits: validVisits,
        activeMedicines: validVisits.flatMap((v) => v.medicines),
      };
    },
  };
}

const g = globalThis as unknown as { __ik_records?: RecordsStore };
export function getRecordsStore(): RecordsStore {
  if (g.__ik_records) return g.__ik_records;
  if (hasSupabase()) return (g.__ik_records = supabaseRecordsStore(adminClient()));
  if (process.env.NODE_ENV === "production") throw new Error("Supabase keys are required in production");
  return (g.__ik_records = memoryRecordsStore());
}
