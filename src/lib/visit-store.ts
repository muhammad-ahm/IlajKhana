import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CleanPhoto } from "./photo";
import { adminClient, hasSupabase } from "./supabase";

export const MAX_VISITS = 200; // per user: keeps storage and abuse in check
export type VisitTestInput = { id?: string; name: string; plannedDate: string | null };
export type VisitInput = {
  visitDate: string;
  visitTime: string;
  clinic: string;
  doctor: string;
  symptoms: string;
  diagnosis: string;
  notes: string;
  medicines: string[];
  tests: VisitTestInput[];
  followUpDate: string | null;
  profileId?: string | null;
};
export type ClientVisitTest = {
  id: string;
  name: string;
  plannedDate: string | null;
  reportUrl: string | null;
  reportName: string | null;
  reportKind: "img" | "pdf" | null;
};
/** What the browser is allowed to see. No user id and no storage paths. */
export type ClientVisit = {
  id: string;
  visitDate: string;
  visitTime: string;
  clinic: string;
  doctor: string;
  symptoms: string;
  diagnosis: string;
  notes: string;
  medicines: string[];
  tests: ClientVisitTest[];
  followUpDate: string | null;
  verifiedDoctor: boolean;
  photoUrl: string | null;
  thumbUrl: string | null;
};
export type PhotoChange = CleanPhoto | "remove" | null; // null = leave the photo as it is
export type ReportUpload = { kind: "img" | "pdf"; buffer: Buffer; name: string };
type Fail<E extends string> = { ok: false; error: E };

/** Every method takes the signed-in user's id and only ever touches that user's rows. */
export interface VisitStore {
  list(userId: string, profileId?: string | null): Promise<ClientVisit[]>;
  get(userId: string, id: string): Promise<ClientVisit | null>;
  create(userId: string, input: VisitInput, photo: CleanPhoto | null): Promise<{ ok: true; id: string } | Fail<"limit_reached" | "save_failed">>;
  update(userId: string, id: string, input: VisitInput, photo: PhotoChange): Promise<{ ok: true } | Fail<"not_found" | "save_failed">>;
  remove(userId: string, id: string): Promise<boolean>;
  attachTestReport(userId: string, visitId: string, testId: string, report: ReportUpload): Promise<{ ok: true } | Fail<"not_found" | "save_failed">>;
  removeTestReport(userId: string, visitId: string, testId: string): Promise<{ ok: true } | Fail<"not_found" | "save_failed">>;
}

// ---------- Supabase ----------
const BUCKET = "prescriptions";
const REPORTS_BUCKET = "reports";
const COLS = "id, visit_date, visit_time, clinic, doctor, symptoms, diagnosis, notes, follow_up_date, verified_doctor, photo_path, thumb_path";
const MED_COLS = "visit_id, label, sort_order";
const TEST_COLS = "id, visit_id, name, planned_date, report_path, report_name, report_kind, sort_order";

type Row = {
  id: string;
  visit_date: string;
  visit_time: string | null;
  clinic: string;
  doctor: string;
  symptoms: string | null;
  diagnosis: string | null;
  notes: string | null;
  follow_up_date: string | null;
  verified_doctor: boolean | null;
  photo_path: string | null;
  thumb_path: string | null;
};
type MedRow = { visit_id: string; label: string; sort_order: number };
type TestRow = {
  id: string;
  visit_id: string;
  name: string;
  planned_date: string | null;
  report_path: string | null;
  report_name: string | null;
  report_kind: "img" | "pdf" | null;
  sort_order: number;
};

const fields = (i: VisitInput) => ({
  visit_date: i.visitDate,
  visit_time: i.visitTime,
  clinic: i.clinic,
  doctor: i.doctor,
  symptoms: i.symptoms,
  diagnosis: i.diagnosis,
  notes: i.notes,
  follow_up_date: i.followUpDate,
});
const compact = (a: (string | null)[]) => a.filter((p): p is string => !!p);

async function sign(db: SupabaseClient, bucket: string, paths: string[], seconds: number): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await db.storage.from(bucket).createSignedUrls(paths, seconds);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.signedUrl && d.path) out[d.path] = d.signedUrl;
  return out;
}
const removeFiles = async (db: SupabaseClient, bucket: string, paths: (string | null)[]) => {
  const p = compact(paths);
  if (p.length) await db.storage.from(bucket).remove(p);
};
async function upload(db: SupabaseClient, userId: string, id: string, p: CleanPhoto): Promise<{ photoPath: string; thumbPath: string } | null> {
  const base = `${userId}/${id}/${randomUUID()}`; // new name every time, so an old signed link never shows a new photo
  const photoPath = `${base}.jpg`, thumbPath = `${base}_t.jpg`;
  const s = db.storage.from(BUCKET);
  if ((await s.upload(photoPath, p.main, { contentType: "image/jpeg", upsert: false })).error) return null;
  if ((await s.upload(thumbPath, p.thumb, { contentType: "image/jpeg", upsert: false })).error) { await s.remove([photoPath]); return null; }
  return { photoPath, thumbPath };
}
async function uploadReport(db: SupabaseClient, userId: string, visitId: string, testId: string, report: ReportUpload): Promise<string | null> {
  const ext = report.kind === "pdf" ? "pdf" : "jpg";
  const path = `${userId}/${visitId}/${testId}/${randomUUID()}.${ext}`;
  const contentType = report.kind === "pdf" ? "application/pdf" : "image/jpeg";
  const { error } = await db.storage.from(REPORTS_BUCKET).upload(path, report.buffer, { contentType, upsert: false });
  return error ? null : path;
}

export function supabaseStore(db: SupabaseClient): VisitStore {
  const view = (
    r: Row,
    urls: Record<string, string>,
    medsByVisit: Map<string, string[]>,
    testsByVisit: Map<string, ClientVisitTest[]>,
  ): ClientVisit => ({
    id: r.id,
    visitDate: r.visit_date,
    visitTime: r.visit_time ?? "",
    clinic: r.clinic,
    doctor: r.doctor,
    symptoms: r.symptoms ?? "",
    diagnosis: r.diagnosis ?? "",
    notes: r.notes ?? "",
    medicines: medsByVisit.get(r.id) ?? [],
    tests: testsByVisit.get(r.id) ?? [],
    followUpDate: r.follow_up_date ?? null,
    verifiedDoctor: Boolean(r.verified_doctor),
    photoUrl: (r.photo_path && urls[r.photo_path]) || null,
    thumbUrl: (r.thumb_path && urls[r.thumb_path]) || null,
  });

  const owned = (userId: string, id: string) =>
    db.from("visits").select(COLS).eq("id", id).eq("user_id", userId).maybeSingle();

  const groupMeds = (rows: MedRow[]) => {
    const map = new Map<string, string[]>();
    for (const m of rows) {
      const list = map.get(m.visit_id) ?? [];
      list.push(m.label);
      map.set(m.visit_id, list);
    }
    return map;
  };

  const groupTests = (rows: TestRow[], reportUrls: Record<string, string>) => {
    const map = new Map<string, ClientVisitTest[]>();
    for (const r of rows) {
      const list = map.get(r.visit_id) ?? [];
      list.push({
        id: r.id,
        name: r.name,
        plannedDate: r.planned_date,
        reportUrl: (r.report_path && reportUrls[r.report_path]) || null,
        reportName: r.report_name ?? null,
        reportKind: r.report_kind ?? null,
      });
      map.set(r.visit_id, list);
    }
    return map;
  };

  return {
    async list(userId, profileId) {
      let query = db
        .from("visits")
        .select(COLS)
        .eq("user_id", userId);
      if (profileId === null) query = query.is("profile_id", null);
      else if (typeof profileId === "string") query = query.eq("profile_id", profileId);
      const { data } = await query
        .order("visit_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(MAX_VISITS);
      const rows = (data ?? []) as Row[];
      if (!rows.length) return [];
      const visitIds = rows.map((r) => r.id);
      const [{ data: medData }, { data: testData }, urls] = await Promise.all([
        db.from("visit_medicines").select(MED_COLS).eq("user_id", userId).in("visit_id", visitIds).order("sort_order", { ascending: true }),
        db.from("visit_tests").select(TEST_COLS).eq("user_id", userId).in("visit_id", visitIds).order("sort_order", { ascending: true }),
        sign(db, BUCKET, compact(rows.map((r) => r.thumb_path)), 600), // thumbnails only: light on mobile data
      ]);
      const medsByVisit = groupMeds((medData ?? []) as MedRow[]);
      const testsByVisit = groupTests((testData ?? []) as TestRow[], {});
      return rows.map((r) => ({ ...view(r, urls, medsByVisit, testsByVisit), photoUrl: null }));
    },

    async get(userId, id) {
      const { data } = await owned(userId, id);
      if (!data) return null;
      const r = data as Row;
      const [{ data: medData }, { data: testData }] = await Promise.all([
        db.from("visit_medicines").select(MED_COLS).eq("visit_id", id).eq("user_id", userId).order("sort_order", { ascending: true }),
        db.from("visit_tests").select(TEST_COLS).eq("visit_id", id).eq("user_id", userId).order("sort_order", { ascending: true }),
      ]);
      const testRows = (testData ?? []) as TestRow[];
      const [urls, reportUrls] = await Promise.all([
        sign(db, BUCKET, compact([r.photo_path, r.thumb_path]), 900),
        sign(db, REPORTS_BUCKET, compact(testRows.map((t) => t.report_path)), 900),
      ]);
      return view(r, urls, groupMeds((medData ?? []) as MedRow[]), groupTests(testRows, reportUrls));
    },

    async create(userId, input, photo) {
      const { count, error } = await db.from("visits").select("id", { count: "exact", head: true }).eq("user_id", userId);
      if (error) return { ok: false, error: "save_failed" };
      if ((count ?? 0) >= MAX_VISITS) return { ok: false, error: "limit_reached" };
      const id = randomUUID();
      const up = photo ? await upload(db, userId, id, photo) : null;
      if (photo && !up) return { ok: false, error: "save_failed" };
      const { error: e } = await db
        .from("visits")
        .insert({
          id,
          user_id: userId,
          ...(input.profileId ? { profile_id: input.profileId } : {}),
          ...fields(input),
          photo_path: up?.photoPath ?? null,
          thumb_path: up?.thumbPath ?? null,
        });
      if (e) {
        if (up) await removeFiles(db, BUCKET, [up.photoPath, up.thumbPath]);
        return { ok: false, error: "save_failed" };
      }

      if (input.medicines.length) {
        const medRows = input.medicines.map((label, idx) => ({ visit_id: id, user_id: userId, label, sort_order: idx }));
        const { error: me } = await db.from("visit_medicines").insert(medRows);
        if (me) {
          await db.from("visits").delete().eq("id", id).eq("user_id", userId);
          if (up) await removeFiles(db, BUCKET, [up.photoPath, up.thumbPath]);
          return { ok: false, error: "save_failed" };
        }
      }

      if (input.tests.length) {
        const testRows = input.tests.map((t, idx) => ({
          id: randomUUID(),
          visit_id: id,
          user_id: userId,
          name: t.name,
          planned_date: t.plannedDate,
          sort_order: idx,
        }));
        const { error: te } = await db.from("visit_tests").insert(testRows);
        if (te) {
          await db.from("visits").delete().eq("id", id).eq("user_id", userId);
          if (up) await removeFiles(db, BUCKET, [up.photoPath, up.thumbPath]);
          return { ok: false, error: "save_failed" };
        }
      }
      return { ok: true, id };
    },

    async update(userId, id, input, photo) {
      const { data: cur } = await owned(userId, id);
      if (!cur) return { ok: false, error: "not_found" };
      const old = { ...(cur as Row) }; // copy: the paths to delete must not change while we update
      const { data: oldTestData } = await db
        .from("visit_tests")
        .select(TEST_COLS)
        .eq("visit_id", id)
        .eq("user_id", userId);
      const oldTests = new Map(((oldTestData ?? []) as TestRow[]).map((t) => [t.id, t]));

      let next = { photoPath: old.photo_path, thumbPath: old.thumb_path };
      let fresh: { photoPath: string; thumbPath: string } | null = null;
      if (photo === "remove") next = { photoPath: null, thumbPath: null };
      else if (photo) {
        fresh = await upload(db, userId, id, photo);
        if (!fresh) return { ok: false, error: "save_failed" };
        next = fresh;
      }

      const { error } = await db
        .from("visits")
        .update({ ...fields(input), photo_path: next.photoPath, thumb_path: next.thumbPath, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", userId);
      if (error) {
        if (fresh) await removeFiles(db, BUCKET, [fresh.photoPath, fresh.thumbPath]);
        return { ok: false, error: "save_failed" };
      }

      const { error: delMedErr } = await db.from("visit_medicines").delete().eq("visit_id", id).eq("user_id", userId);
      if (delMedErr) return { ok: false, error: "save_failed" };
      if (input.medicines.length) {
        const medRows = input.medicines.map((label, idx) => ({ visit_id: id, user_id: userId, label, sort_order: idx }));
        const { error: insMedErr } = await db.from("visit_medicines").insert(medRows);
        if (insMedErr) return { ok: false, error: "save_failed" };
      }

      const keptIds = new Set<string>();
      const nextTests = input.tests.map((t, idx) => {
        const existing = t.id ? oldTests.get(t.id) : undefined;
        const rowId = existing ? existing.id : randomUUID();
        if (existing) keptIds.add(existing.id);
        return {
          id: rowId,
          visit_id: id,
          user_id: userId,
          name: t.name,
          planned_date: t.plannedDate,
          report_path: existing?.report_path ?? null,
          report_name: existing?.report_name ?? null,
          report_kind: existing?.report_kind ?? null,
          sort_order: idx,
        };
      });

      const { error: delTestErr } = await db.from("visit_tests").delete().eq("visit_id", id).eq("user_id", userId);
      if (delTestErr) return { ok: false, error: "save_failed" };
      if (nextTests.length) {
        const { error: insTestErr } = await db.from("visit_tests").insert(nextTests);
        if (insTestErr) return { ok: false, error: "save_failed" };
      }

      if (photo) await removeFiles(db, BUCKET, [old.photo_path, old.thumb_path]); // the replaced or removed files
      const droppedReportPaths = [...oldTests.values()].filter((t) => !keptIds.has(t.id)).map((t) => t.report_path);
      await removeFiles(db, REPORTS_BUCKET, droppedReportPaths);
      return { ok: true };
    },

    async remove(userId, id) {
      const { data: cur } = await owned(userId, id);
      if (!cur) return false;
      const old = cur as Row;
      const { data: testData } = await db
        .from("visit_tests")
        .select("report_path")
        .eq("visit_id", id)
        .eq("user_id", userId);
      const reportPaths = ((testData ?? []) as Array<{ report_path: string | null }>).map((t) => t.report_path);
      const { error } = await db.from("visits").delete().eq("id", id).eq("user_id", userId);
      if (error) return false;
      await Promise.all([
        removeFiles(db, BUCKET, [old.photo_path, old.thumb_path]),
        removeFiles(db, REPORTS_BUCKET, reportPaths),
      ]);
      return true;
    },

    async attachTestReport(userId, visitId, testId, report) {
      const { data: cur } = await db
        .from("visit_tests")
        .select(TEST_COLS)
        .eq("id", testId)
        .eq("visit_id", visitId)
        .eq("user_id", userId)
        .maybeSingle();
      if (!cur) return { ok: false, error: "not_found" };
      const old = { ...(cur as TestRow) };
      const reportPath = await uploadReport(db, userId, visitId, testId, report);
      if (!reportPath) return { ok: false, error: "save_failed" };
      const { error } = await db
        .from("visit_tests")
        .update({ report_path: reportPath, report_name: report.name, report_kind: report.kind })
        .eq("id", testId)
        .eq("visit_id", visitId)
        .eq("user_id", userId);
      if (error) {
        await removeFiles(db, REPORTS_BUCKET, [reportPath]);
        return { ok: false, error: "save_failed" };
      }
      if (old.report_path) await removeFiles(db, REPORTS_BUCKET, [old.report_path]);
      return { ok: true };
    },

    async removeTestReport(userId, visitId, testId) {
      const { data: cur } = await db
        .from("visit_tests")
        .select(TEST_COLS)
        .eq("id", testId)
        .eq("visit_id", visitId)
        .eq("user_id", userId)
        .maybeSingle();
      if (!cur) return { ok: false, error: "not_found" };
      const old = { ...(cur as TestRow) };
      const { error } = await db
        .from("visit_tests")
        .update({ report_path: null, report_name: null, report_kind: null })
        .eq("id", testId)
        .eq("visit_id", visitId)
        .eq("user_id", userId);
      if (error) return { ok: false, error: "save_failed" };
      if (old.report_path) await removeFiles(db, REPORTS_BUCKET, [old.report_path]);
      return { ok: true };
    },
  };
}

// ---------- In-memory (local development only) ----------
type MemTest = {
  id: string;
  name: string;
  plannedDate: string | null;
  reportBuffer: Buffer | null;
  reportName: string | null;
  reportKind: "img" | "pdf" | null;
};
type MemRow = {
  id: string;
  userId: string;
  profileId: string | null;
  visitDate: string;
  visitTime: string;
  clinic: string;
  doctor: string;
  symptoms: string;
  diagnosis: string;
  notes: string;
  medicines: string[];
  tests: MemTest[];
  followUpDate: string | null;
  verifiedDoctor: boolean;
  main: Buffer | null;
  thumb: Buffer | null;
  createdAt: number;
};
const dataUrl = (b: Buffer | null, mime = "image/jpeg") => (b ? `data:${mime};base64,${b.toString("base64")}` : null);

export function memoryVisitStore(): VisitStore {
  const rows = new Map<string, MemRow>();
  const mine = (userId: string) => [...rows.values()].filter((r) => r.userId === userId);
  const out = (r: MemRow, full: boolean): ClientVisit => ({
    id: r.id,
    visitDate: r.visitDate,
    visitTime: r.visitTime,
    clinic: r.clinic,
    doctor: r.doctor,
    symptoms: r.symptoms,
    diagnosis: r.diagnosis,
    notes: r.notes,
    medicines: [...r.medicines],
    tests: r.tests.map((t) => ({
      id: t.id,
      name: t.name,
      plannedDate: t.plannedDate,
      reportUrl: full ? dataUrl(t.reportBuffer, t.reportKind === "pdf" ? "application/pdf" : "image/jpeg") : null,
      reportName: t.reportName,
      reportKind: t.reportKind,
    })),
    followUpDate: r.followUpDate,
    verifiedDoctor: r.verifiedDoctor,
    photoUrl: full ? dataUrl(r.main) : null,
    thumbUrl: dataUrl(r.thumb),
  });

  return {
    async list(userId, profileId) {
      return mine(userId)
        .filter((r) => (profileId === undefined ? true : profileId === null ? r.profileId === null : r.profileId === profileId))
        .sort((a, b) => b.visitDate.localeCompare(a.visitDate) || b.createdAt - a.createdAt)
        .map((r) => out(r, false));
    },
    async get(userId, id) {
      const r = rows.get(id);
      return r && r.userId === userId ? out(r, true) : null;
    },
    async create(userId, input, photo) {
      if (mine(userId).length >= MAX_VISITS) return { ok: false, error: "limit_reached" };
      const id = randomUUID();
      rows.set(id, {
        id,
        userId,
        profileId: input.profileId ?? null,
        visitDate: input.visitDate,
        visitTime: input.visitTime,
        clinic: input.clinic,
        doctor: input.doctor,
        symptoms: input.symptoms,
        diagnosis: input.diagnosis,
        notes: input.notes,
        medicines: [...input.medicines],
        tests: input.tests.map((t) => ({
          id: randomUUID(),
          name: t.name,
          plannedDate: t.plannedDate,
          reportBuffer: null,
          reportName: null,
          reportKind: null,
        })),
        followUpDate: input.followUpDate,
        verifiedDoctor: false,
        main: photo?.main ?? null,
        thumb: photo?.thumb ?? null,
        createdAt: Date.now(),
      });
      return { ok: true, id };
    },
    async update(userId, id, input, photo) {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return { ok: false, error: "not_found" };
      const oldTests = new Map(r.tests.map((t) => [t.id, t]));
      r.visitDate = input.visitDate;
      r.visitTime = input.visitTime;
      r.clinic = input.clinic;
      r.doctor = input.doctor;
      r.symptoms = input.symptoms;
      r.diagnosis = input.diagnosis;
      r.notes = input.notes;
      r.medicines = [...input.medicines];
      r.followUpDate = input.followUpDate;
      r.tests = input.tests.map((t) => {
        const existing = t.id ? oldTests.get(t.id) : undefined;
        return existing
          ? { ...existing, name: t.name, plannedDate: t.plannedDate }
          : { id: randomUUID(), name: t.name, plannedDate: t.plannedDate, reportBuffer: null, reportName: null, reportKind: null };
      });
      if (photo === "remove") {
        r.main = null;
        r.thumb = null;
      } else if (photo) {
        r.main = photo.main;
        r.thumb = photo.thumb;
      }
      return { ok: true };
    },
    async remove(userId, id) {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return false;
      rows.delete(id);
      return true;
    },
    async attachTestReport(userId, visitId, testId, report) {
      const r = rows.get(visitId);
      if (!r || r.userId !== userId) return { ok: false, error: "not_found" };
      const t = r.tests.find((item) => item.id === testId);
      if (!t) return { ok: false, error: "not_found" };
      t.reportBuffer = report.buffer;
      t.reportName = report.name;
      t.reportKind = report.kind;
      return { ok: true };
    },
    async removeTestReport(userId, visitId, testId) {
      const r = rows.get(visitId);
      if (!r || r.userId !== userId) return { ok: false, error: "not_found" };
      const t = r.tests.find((item) => item.id === testId);
      if (!t) return { ok: false, error: "not_found" };
      t.reportBuffer = null;
      t.reportName = null;
      t.reportKind = null;
      return { ok: true };
    },
  };
}

const g = globalThis as unknown as { __ik_visits?: VisitStore };
export function getVisitStore(): VisitStore {
  if (g.__ik_visits) return g.__ik_visits;
  if (hasSupabase()) return (g.__ik_visits = supabaseStore(adminClient()));
  if (process.env.NODE_ENV === "production") throw new Error("Supabase keys are required in production");
  return (g.__ik_visits = memoryVisitStore());
}
