"use server";
import { cleanPhoto } from "@/lib/photo";
import { currentUserId } from "@/lib/session";
import { FIELD_ERROR, idSchema, visitSchema } from "@/lib/visit-validation";
import { getVisitStore, type PhotoChange } from "@/lib/visit-store";

type Fail = { ok: false; error: string };
const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };

/** Creates a visit, or updates one when `id` is in the form. The owner always comes from the session, never from the form. */
export async function saveVisit(form: FormData): Promise<{ ok: true; id: string } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };

  const parsed = visitSchema.safeParse({ visitDate: text(form, "visitDate"), clinic: text(form, "clinic"), doctor: text(form, "doctor"), notes: text(form, "notes") });
  if (!parsed.success) return { ok: false, error: FIELD_ERROR[String(parsed.error.issues[0].path[0])] ?? "save_failed" };

  let photo: PhotoChange = null;
  const file = form.get("photo");
  if (file instanceof File && file.size > 0) {
    const c = await cleanPhoto(file);
    if (!c.ok) return c;
    photo = { main: c.main, thumb: c.thumb };
  } else if (text(form, "removePhoto") === "1") photo = "remove";

  const store = getVisitStore();
  const rawId = text(form, "id");
  if (!rawId) {
    const r = await store.create(uid, parsed.data, photo === "remove" ? null : photo);
    return r.ok ? r : { ok: false, error: r.error };
  }
  if (!idSchema.safeParse(rawId).success) return { ok: false, error: "not_found" };
  const r = await store.update(uid, rawId, parsed.data, photo);
  return r.ok ? { ok: true, id: rawId } : { ok: false, error: r.error };
}

export async function deleteVisit(id: string): Promise<{ ok: true } | Fail> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "login_failed" };
  if (!idSchema.safeParse(id).success) return { ok: false, error: "not_found" };
  return (await getVisitStore().remove(uid, id)) ? { ok: true } : { ok: false, error: "not_found" };
}
