"use server";
import { getActiveProfileContext } from "@/lib/active-profile";
import { cleanPhoto, cleanReportFile } from "@/lib/photo";
import { allowRequest } from "@/lib/rate-limit";
import { getRecordsStore } from "@/lib/records-store";
import { currentUserId } from "@/lib/session";
import { FIELD_ERROR, idSchema, parseMedicinesText, parseTestsJson, visitSchema } from "@/lib/visit-validation";
import { getVisitStore, type PhotoChange } from "@/lib/visit-store";

type Fail = { ok: false; error: string };
const text = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v : "";
};

/** Creates a visit, or updates one when `id` is in the form. The owner always comes from the session, never from the form. */
export async function saveVisit(form: FormData): Promise<{ ok: true; id: string } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  if (!(await allowRequest("visit_write", uid, 60, 600))) return { ok: false, error: "rate_limited" };

  const rawTests = parseTestsJson(text(form, "tests"));
  if (rawTests === null) return { ok: false, error: "invalid_tests" };

  const parsed = visitSchema.safeParse({
    visitDate: text(form, "visitDate"),
    visitTime: text(form, "visitTime"),
    clinic: text(form, "clinic"),
    doctor: text(form, "doctor"),
    symptoms: text(form, "symptoms"),
    diagnosis: text(form, "diagnosis"),
    notes: text(form, "notes"),
    medicines: parseMedicinesText(text(form, "medicines")),
    tests: rawTests,
    followUpDate: text(form, "followUpDate"),
  });
  if (!parsed.success) return { ok: false, error: FIELD_ERROR[String(parsed.error.issues[0].path[0])] ?? "save_failed" };

  let photo: PhotoChange = null;
  const file = form.get("photo");
  if (file instanceof File && file.size > 0) {
    const c = await cleanPhoto(file);
    if (!c.ok) return c;
    photo = { main: c.main, thumb: c.thumb };
  } else if (text(form, "removePhoto") === "1") photo = "remove";

  const store = getVisitStore();
  const records = getRecordsStore();
  const rawId = text(form, "id");
  if (!rawId) {
    const { profileId } = await getActiveProfileContext(uid);
    const r = await store.create(uid, { ...parsed.data, profileId }, photo === "remove" ? null : photo);
    if (!r.ok) return { ok: false, error: r.error };
    await records.syncVisitReminders(uid, r.id, parsed.data);
    return r;
  }
  if (!idSchema.safeParse(rawId).success) return { ok: false, error: "not_found" };
  const r = await store.update(uid, rawId, parsed.data, photo);
  if (!r.ok) return { ok: false, error: r.error };
  await records.syncVisitReminders(uid, rawId, parsed.data);
  return { ok: true, id: rawId };
}

export async function deleteVisit(id: string): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  if (!idSchema.safeParse(id).success) return { ok: false, error: "not_found" };
  const removed = await getVisitStore().remove(uid, id);
  if (!removed) return { ok: false, error: "not_found" };
  await getRecordsStore().removeVisitReminders(uid, id);
  return { ok: true };
}

export async function uploadTestReport(form: FormData): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  if (!(await allowRequest("report_write", uid, 40, 600))) return { ok: false, error: "rate_limited" };
  const visitId = text(form, "visitId");
  const testId = text(form, "testId");
  if (!idSchema.safeParse(visitId).success || !idSchema.safeParse(testId).success) return { ok: false, error: "not_found" };

  const file = form.get("report");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "report_invalid" };
  const cleaned = await cleanReportFile(file);
  if (!cleaned.ok) return cleaned;

  return getVisitStore().attachTestReport(uid, visitId, testId, {
    kind: cleaned.kind,
    buffer: cleaned.buffer,
    name: cleaned.name,
  });
}

export async function deleteTestReport(visitId: string, testId: string): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  if (!idSchema.safeParse(visitId).success || !idSchema.safeParse(testId).success) return { ok: false, error: "not_found" };
  return getVisitStore().removeTestReport(uid, visitId, testId);
}
