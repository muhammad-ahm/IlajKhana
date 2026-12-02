"use server";
import { getStore } from "@/lib/identity-store";
import { getRecordsStore } from "@/lib/records-store";
import { channelToggleSchema, emergencyCardSchema, familyMemberSchema, reminderSchema, sharePassSchema } from "@/lib/records-validation";
import { currentUserId } from "@/lib/session";
import { getVisitStore } from "@/lib/visit-store";
import { idSchema } from "@/lib/visit-validation";

type Fail = { ok: false; error: string };

export async function addFamilyMember(input: { name: string; relation: string }): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  const parsed = familyMemberSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "req" };
  const created = await getRecordsStore().addProfile(uid, parsed.data.name, parsed.data.relation);
  return created ? { ok: true } : { ok: false, error: "save_failed" };
}

export async function switchFamilyProfile(profileId: string): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  if (!idSchema.safeParse(profileId).success) return { ok: false, error: "save_failed" };
  return (await getRecordsStore().setActiveProfile(uid, profileId)) ? { ok: true } : { ok: false, error: "save_failed" };
}

export async function deleteFamilyMember(profileId: string): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  if (!idSchema.safeParse(profileId).success) return { ok: false, error: "save_failed" };
  return (await getRecordsStore().removeProfile(uid, profileId)) ? { ok: true } : { ok: false, error: "save_failed" };
}

export async function updateEmergencyCard(input: {
  bloodGroup: string;
  allergies: string[];
  currentMeds: string;
  contactName: string;
  contactPhone: string;
}): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  const parsed = emergencyCardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "save_failed" };
  return (await getRecordsStore().saveEmergencyCard(uid, parsed.data)) ? { ok: true } : { ok: false, error: "save_failed" };
}

export async function toggleReminderChannel(channel: string, enabled: boolean): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  const parsed = channelToggleSchema.safeParse({ channel, enabled });
  if (!parsed.success) return { ok: false, error: "save_failed" };
  return (await getRecordsStore().setReminderChannel(uid, parsed.data.channel, parsed.data.enabled))
    ? { ok: true }
    : { ok: false, error: "save_failed" };
}

export async function createReminder(input: { title: string; date: string; time: string; kind: string }): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  const parsed = reminderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "req" };
  const when = parsed.data.time ? `${parsed.data.date} ${parsed.data.time}` : parsed.data.date;
  const created = await getRecordsStore().addReminder(uid, { title: parsed.data.title, when, kind: parsed.data.kind });
  return created ? { ok: true } : { ok: false, error: "save_failed" };
}

export async function toggleReminderItem(id: string, enabled: boolean): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  if (!idSchema.safeParse(id).success) return { ok: false, error: "save_failed" };
  return (await getRecordsStore().toggleReminder(uid, id, enabled)) ? { ok: true } : { ok: false, error: "save_failed" };
}

export async function deleteReminderItem(id: string): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  if (!idSchema.safeParse(id).success) return { ok: false, error: "save_failed" };
  return (await getRecordsStore().removeReminder(uid, id)) ? { ok: true } : { ok: false, error: "save_failed" };
}

export async function createDoctorPass(visitIds: string[], duration: string): Promise<{ ok: true; passId: string } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  const parsed = sharePassSchema.safeParse({ visitIds, duration });
  if (!parsed.success) return { ok: false, error: "none" };
  const pass = await getRecordsStore().createSharePass(uid, parsed.data.visitIds, parsed.data.duration);
  return pass ? { ok: true, passId: pass.id } : { ok: false, error: "none" };
}

export async function revokeDoctorPass(passId: string): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  return (await getRecordsStore().revokeSharePass(uid, passId)) ? { ok: true } : { ok: false, error: "save_failed" };
}

export async function exportPatientData(): Promise<{ ok: true; json: string } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  const profile = await getStore().findById(uid);
  if (!profile) return { ok: false, error: "login_failed" };

  const records = getRecordsStore();
  const [family, emergency, visits, reminders, channels, shares, accessLog] = await Promise.all([
    records.listProfiles(uid, profile.fullName),
    records.getEmergencyCard(uid),
    getVisitStore().list(uid),
    records.listReminders(uid),
    records.getReminderChannels(uid),
    records.listSharePasses(uid),
    records.listShareLog(uid),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    account: {
      ilajkhanaId: profile.ilajkhanaId,
      fullName: profile.fullName,
      phone: `${profile.phone.slice(0, 5)}*****${profile.phone.slice(-2)}`,
      cnicMask: profile.cnicMask,
    },
    family,
    emergency,
    visits: visits.map((v) => ({
      visitDate: v.visitDate,
      visitTime: v.visitTime,
      clinic: v.clinic,
      doctor: v.doctor,
      symptoms: v.symptoms,
      diagnosis: v.diagnosis,
      notes: v.notes,
      medicines: v.medicines,
      tests: v.tests.map((t) => ({ name: t.name, plannedDate: t.plannedDate, reportName: t.reportName })),
      followUpDate: v.followUpDate,
    })),
    reminders,
    channels,
    shares,
    accessLog,
  };
  return { ok: true, json: JSON.stringify(payload, null, 2) };
}
