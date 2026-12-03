import "server-only";
import { getStore } from "./identity-store";
import { getRecordsStore } from "./records-store";
import { getVisitStore } from "./visit-store";

/** Builds a clean, patient-owned JSON export. Never includes CNIC raw, encrypted, or HMAC values. */
export async function buildPatientExportJson(uid: string): Promise<string | null> {
  const profile = await getStore().findById(uid);
  if (!profile) return null;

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

  return JSON.stringify(
    {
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
    },
    null,
    2,
  );
}
