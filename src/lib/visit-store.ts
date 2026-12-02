import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CleanPhoto } from "./photo";
import { adminClient, hasSupabase } from "./supabase";

export const MAX_VISITS = 200; // per user: keeps storage and abuse in check
export type VisitInput = { visitDate: string; clinic: string; doctor: string; notes: string };
/** What the browser is allowed to see. No user id and no storage paths. */
export type ClientVisit = VisitInput & { id: string; photoUrl: string | null; thumbUrl: string | null };
export type PhotoChange = CleanPhoto | "remove" | null; // null = leave the photo as it is
type Fail<E extends string> = { ok: false; error: E };

/** Every method takes the signed-in user's id and only ever touches that user's rows. */
export interface VisitStore {
  list(userId: string): Promise<ClientVisit[]>;
  get(userId: string, id: string): Promise<ClientVisit | null>;
  create(userId: string, input: VisitInput, photo: CleanPhoto | null): Promise<{ ok: true; id: string } | Fail<"limit_reached" | "save_failed">>;
  update(userId: string, id: string, input: VisitInput, photo: PhotoChange): Promise<{ ok: true } | Fail<"not_found" | "save_failed">>;
  remove(userId: string, id: string): Promise<boolean>;
}

// ---------- Supabase ----------
const BUCKET = "prescriptions";
const COLS = "id, visit_date, clinic, doctor, notes, photo_path, thumb_path";
type Row = { id: string; visit_date: string; clinic: string; doctor: string; notes: string | null; photo_path: string | null; thumb_path: string | null };
const fields = (i: VisitInput) => ({ visit_date: i.visitDate, clinic: i.clinic, doctor: i.doctor, notes: i.notes });
const compact = (a: (string | null)[]) => a.filter((p): p is string => !!p);

async function sign(db: SupabaseClient, paths: string[], seconds: number): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await db.storage.from(BUCKET).createSignedUrls(paths, seconds);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.signedUrl && d.path) out[d.path] = d.signedUrl;
  return out;
}
const removeFiles = async (db: SupabaseClient, paths: (string | null)[]) => {
  const p = compact(paths);
  if (p.length) await db.storage.from(BUCKET).remove(p);
};
async function upload(db: SupabaseClient, userId: string, id: string, p: CleanPhoto): Promise<{ photoPath: string; thumbPath: string } | null> {
  const base = `${userId}/${id}/${randomUUID()}`; // new name every time, so an old signed link never shows a new photo
  const photoPath = `${base}.jpg`, thumbPath = `${base}_t.jpg`;
  const s = db.storage.from(BUCKET);
  if ((await s.upload(photoPath, p.main, { contentType: "image/jpeg", upsert: false })).error) return null;
  if ((await s.upload(thumbPath, p.thumb, { contentType: "image/jpeg", upsert: false })).error) { await s.remove([photoPath]); return null; }
  return { photoPath, thumbPath };
}

export function supabaseStore(db: SupabaseClient): VisitStore {
  const view = (r: Row, urls: Record<string, string>): ClientVisit => ({
    id: r.id, visitDate: r.visit_date, clinic: r.clinic, doctor: r.doctor, notes: r.notes ?? "",
    photoUrl: (r.photo_path && urls[r.photo_path]) || null, thumbUrl: (r.thumb_path && urls[r.thumb_path]) || null,
  });
  const owned = (userId: string, id: string) => db.from("visits").select(COLS).eq("id", id).eq("user_id", userId).maybeSingle();

  return {
    async list(userId) {
      const { data } = await db.from("visits").select(COLS).eq("user_id", userId).order("visit_date", { ascending: false }).order("created_at", { ascending: false }).limit(MAX_VISITS);
      const rows = (data ?? []) as Row[];
      const urls = await sign(db, compact(rows.map((r) => r.thumb_path)), 600); // thumbnails only: light on mobile data
      return rows.map((r) => ({ ...view(r, urls), photoUrl: null }));
    },
    async get(userId, id) {
      const { data } = await owned(userId, id);
      if (!data) return null;
      const r = data as Row;
      return view(r, await sign(db, compact([r.photo_path, r.thumb_path]), 900));
    },
    async create(userId, input, photo) {
      const { count, error } = await db.from("visits").select("id", { count: "exact", head: true }).eq("user_id", userId);
      if (error) return { ok: false, error: "save_failed" };
      if ((count ?? 0) >= MAX_VISITS) return { ok: false, error: "limit_reached" };
      const id = randomUUID();
      const up = photo ? await upload(db, userId, id, photo) : null;
      if (photo && !up) return { ok: false, error: "save_failed" };
      const { error: e } = await db.from("visits").insert({ id, user_id: userId, ...fields(input), photo_path: up?.photoPath ?? null, thumb_path: up?.thumbPath ?? null });
      if (e) { if (up) await removeFiles(db, [up.photoPath, up.thumbPath]); return { ok: false, error: "save_failed" }; }
      return { ok: true, id };
    },
    async update(userId, id, input, photo) {
      const { data: cur } = await owned(userId, id);
      if (!cur) return { ok: false, error: "not_found" };
      const old = { ...(cur as Row) }; // copy: the paths to delete must not change while we update
      let next = { photoPath: old.photo_path, thumbPath: old.thumb_path };
      let fresh: { photoPath: string; thumbPath: string } | null = null;
      if (photo === "remove") next = { photoPath: null, thumbPath: null };
      else if (photo) {
        fresh = await upload(db, userId, id, photo);
        if (!fresh) return { ok: false, error: "save_failed" };
        next = fresh;
      }
      const { error } = await db.from("visits").update({ ...fields(input), photo_path: next.photoPath, thumb_path: next.thumbPath, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", userId);
      if (error) { if (fresh) await removeFiles(db, [fresh.photoPath, fresh.thumbPath]); return { ok: false, error: "save_failed" }; }
      if (photo) await removeFiles(db, [old.photo_path, old.thumb_path]); // the replaced or removed files
      return { ok: true };
    },
    async remove(userId, id) {
      const { data: cur } = await owned(userId, id);
      if (!cur) return false;
      const old = cur as Row;
      const { error } = await db.from("visits").delete().eq("id", id).eq("user_id", userId);
      if (error) return false;
      await removeFiles(db, [old.photo_path, old.thumb_path]);
      return true;
    },
  };
}

// ---------- In-memory (local development only) ----------
type MemRow = ClientVisit & { userId: string; main: Buffer | null; thumb: Buffer | null; createdAt: number };
const dataUrl = (b: Buffer | null) => (b ? `data:image/jpeg;base64,${b.toString("base64")}` : null);

export function memoryVisitStore(): VisitStore {
  const rows = new Map<string, MemRow>();
  const mine = (userId: string) => [...rows.values()].filter((r) => r.userId === userId);
  const out = (r: MemRow, full: boolean): ClientVisit => ({ id: r.id, visitDate: r.visitDate, clinic: r.clinic, doctor: r.doctor, notes: r.notes, photoUrl: full ? dataUrl(r.main) : null, thumbUrl: dataUrl(r.thumb) });
  return {
    async list(userId) { return mine(userId).sort((a, b) => b.visitDate.localeCompare(a.visitDate) || b.createdAt - a.createdAt).map((r) => out(r, false)); },
    async get(userId, id) { const r = rows.get(id); return r && r.userId === userId ? out(r, true) : null; },
    async create(userId, input, photo) {
      if (mine(userId).length >= MAX_VISITS) return { ok: false, error: "limit_reached" };
      const id = randomUUID();
      rows.set(id, { ...input, id, userId, photoUrl: null, thumbUrl: null, main: photo?.main ?? null, thumb: photo?.thumb ?? null, createdAt: Date.now() });
      return { ok: true, id };
    },
    async update(userId, id, input, photo) {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return { ok: false, error: "not_found" };
      Object.assign(r, input);
      if (photo === "remove") { r.main = null; r.thumb = null; } else if (photo) { r.main = photo.main; r.thumb = photo.thumb; }
      return { ok: true };
    },
    async remove(userId, id) { const r = rows.get(id); if (!r || r.userId !== userId) return false; rows.delete(id); return true; },
  };
}

const g = globalThis as unknown as { __ik_visits?: VisitStore };
export function getVisitStore(): VisitStore {
  if (g.__ik_visits) return g.__ik_visits;
  if (hasSupabase()) return (g.__ik_visits = supabaseStore(adminClient()));
  if (process.env.NODE_ENV === "production") throw new Error("Supabase keys are required in production");
  return (g.__ik_visits = memoryVisitStore());
}
