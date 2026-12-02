import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { cleanPhoto, cleanReportFile, MAX_PDF_REPORT_BYTES, MAX_UPLOAD_BYTES } from "@/lib/photo";
import { memoryVisitStore, supabaseStore, type VisitInput } from "@/lib/visit-store";
import { parseMedicinesText, parseTestsJson, visitSchema } from "@/lib/visit-validation";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

const sampleInput = (): VisitInput => ({
  visitDate: "2026-03-01",
  visitTime: "14:30",
  clinic: "City Clinic",
  doctor: "Dr Ayesha",
  symptoms: "Fever and cough for 3 days",
  diagnosis: "Viral flu",
  notes: "Rest and fluids.",
  medicines: ["Amoxicillin 500 mg, 5 days", "Paracetamol 500 mg, 3 days"],
  tests: [{ name: "CBC and fasting sugar", plannedDate: "2026-03-10" }],
  followUpDate: "2026-03-15",
});

type FakeRow = Record<string, unknown>;

function createFakeSupabase() {
  const tables: Record<string, FakeRow[]> = {
    visits: [],
    visit_medicines: [],
    visit_tests: [],
  };
  const storageFiles = new Map<string, { bucket: string; body: unknown; contentType: string }>();
  const queryLog: Array<{ table: string; op: string; eqs: Array<[string, unknown]> }> = [];

  const db = {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      const inFilters: Array<[string, unknown[]]> = [];
      const orders: Array<[string, boolean]> = [];
      let op = "select";
      let countHead = false;
      let updatePatch: FakeRow | null = null;
      let rowLimit = Infinity;

      const applyFilters = (rows: FakeRow[]) =>
        rows.filter(
          (r) =>
            filters.every(([col, val]) => r[col] === val) &&
            inFilters.every(([col, vals]) => vals.includes(r[col])),
        );

      const execSelect = () => {
        queryLog.push({ table, op, eqs: [...filters] });
        let matched = applyFilters(tables[table] ?? []);
        for (const [col, asc] of [...orders].reverse()) {
          matched = [...matched].sort((a, b) => {
            const av = a[col];
            const bv = b[col];
            if (av === bv) return 0;
            if (typeof av === "number" && typeof bv === "number") return asc ? av - bv : bv - av;
            return asc ? String(av ?? "").localeCompare(String(bv ?? "")) : String(bv ?? "").localeCompare(String(av ?? ""));
          });
        }
        if (Number.isFinite(rowLimit)) matched = matched.slice(0, rowLimit);
        return { data: countHead ? null : matched.map((r) => ({ ...r })), count: matched.length, error: null };
      };

      const builder: Record<string, unknown> = {
        select(_cols?: string, opts?: { count?: string; head?: boolean }) {
          if (opts?.head) countHead = true;
          return builder;
        },
        insert(payload: FakeRow | FakeRow[]) {
          queryLog.push({ table, op: "insert", eqs: [...filters] });
          const items = Array.isArray(payload) ? payload : [payload];
          for (const item of items) {
            tables[table].push({
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              verified_doctor: false,
              ...item,
            });
          }
          return Promise.resolve({ error: null });
        },
        update(patch: FakeRow) {
          op = "update";
          updatePatch = patch;
          return builder;
        },
        delete() {
          op = "delete";
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push([col, val]);
          return builder;
        },
        in(col: string, vals: unknown[]) {
          inFilters.push([col, vals]);
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orders.push([col, opts?.ascending !== false]);
          return builder;
        },
        limit(n: number) {
          rowLimit = n;
          return builder;
        },
        maybeSingle() {
          const res = execSelect();
          return Promise.resolve({ data: res.data?.[0] ?? null, error: null });
        },
        then(resolve: (val: unknown) => void, reject?: (err: unknown) => void) {
          try {
            if (op === "update" && updatePatch) {
              queryLog.push({ table, op: "update", eqs: [...filters] });
              for (const row of applyFilters(tables[table] ?? [])) Object.assign(row, updatePatch);
              return Promise.resolve({ error: null }).then(resolve, reject);
            }
            if (op === "delete") {
              queryLog.push({ table, op: "delete", eqs: [...filters] });
              const toDelete = new Set(applyFilters(tables[table] ?? []));
              if (table === "visits") {
                const deletedIds = new Set([...toDelete].map((v) => v.id));
                tables.visit_medicines = tables.visit_medicines.filter((m) => !deletedIds.has(m.visit_id));
                tables.visit_tests = tables.visit_tests.filter((t) => !deletedIds.has(t.visit_id));
              }
              tables[table] = (tables[table] ?? []).filter((r) => !toDelete.has(r));
              return Promise.resolve({ error: null }).then(resolve, reject);
            }
            return Promise.resolve(execSelect()).then(resolve, reject);
          } catch (err) {
            return Promise.reject(err).then(resolve, reject);
          }
        },
      };
      return builder;
    },
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, body: unknown, opts: { contentType: string }) {
            storageFiles.set(`${bucket}:${path}`, { bucket, body, contentType: opts.contentType });
            return { error: null };
          },
          async createSignedUrls(paths: string[]) {
            return {
              data: paths.map((p) => ({
                path: p,
                signedUrl: `https://signed.example/${bucket}/${p}`,
              })),
            };
          },
          async remove(paths: string[]) {
            for (const p of paths) storageFiles.delete(`${bucket}:${p}`);
            return { error: null };
          },
        };
      },
    },
  };

  return { db: db as unknown as Parameters<typeof supabaseStore>[0], storageFiles, queryLog };
}

describe("Visits v2 cross-user isolation", () => {
  it("prevents a second user from listing, reading, updating, deleting, or editing reports in memoryVisitStore", async () => {
    const store = memoryVisitStore();
    const tinyImg = await sharp({ create: { width: 10, height: 10, channels: 3, background: { r: 255, g: 255, b: 255 } } })
      .jpeg()
      .toBuffer();

    const created = await store.create(USER_A, sampleInput(), { main: tinyImg, thumb: tinyImg });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const visitA = await store.get(USER_A, created.id);
    assert.ok(visitA);
    assert.equal(visitA.tests.length, 1);
    const testId = visitA.tests[0].id;

    const repRes = await store.attachTestReport(USER_A, created.id, testId, {
      kind: "pdf",
      buffer: Buffer.from("%PDF-1.4\n%test"),
      name: "cbc.pdf",
    });
    assert.equal(repRes.ok, true);

    // Second user cannot see or touch User A's visit or test reports
    assert.deepEqual(await store.list(USER_B), []);
    assert.equal(await store.get(USER_B, created.id), null);
    assert.deepEqual(await store.update(USER_B, created.id, sampleInput(), null), { ok: false, error: "not_found" });
    assert.equal(await store.remove(USER_B, created.id), false);
    assert.deepEqual(
      await store.attachTestReport(USER_B, created.id, testId, {
        kind: "pdf",
        buffer: Buffer.from("%PDF-1.4\n%hack"),
        name: "hack.pdf",
      }),
      { ok: false, error: "not_found" },
    );
    assert.deepEqual(await store.removeTestReport(USER_B, created.id, testId), { ok: false, error: "not_found" });

    // User A's visit, medicines, tests, and report remain intact
    const stillThere = await store.get(USER_A, created.id);
    assert.ok(stillThere);
    assert.equal(stillThere.medicines.length, 2);
    assert.equal(stillThere.tests[0].reportName, "cbc.pdf");
    assert.equal("userId" in stillThere, false);
  });

  it("filters every Supabase query by user_id and isolates User B from User A", async () => {
    const { db, storageFiles, queryLog } = createFakeSupabase();
    const store = supabaseStore(db);
    const tinyImg = await sharp({ create: { width: 10, height: 10, channels: 3, background: { r: 200, g: 220, b: 240 } } })
      .jpeg()
      .toBuffer();

    const created = await store.create(USER_A, sampleInput(), { main: tinyImg, thumb: tinyImg });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.equal(storageFiles.size, 2, "after create");

    const visitA = await store.get(USER_A, created.id);
    assert.ok(visitA);
    assert.equal(visitA.medicines.length, 2);
    assert.equal(visitA.tests.length, 1);
    const testId = visitA.tests[0].id;

    const attached = await store.attachTestReport(USER_A, created.id, testId, {
      kind: "pdf",
      buffer: Buffer.from("%PDF-1.4\n%cbc"),
      name: "cbc-report.pdf",
    });
    assert.equal(attached.ok, true);
    assert.equal(storageFiles.size, 3, "after attach");

    queryLog.length = 0;

    // User B tries every operation against User A's visit and test
    assert.deepEqual(await store.list(USER_B), []);
    assert.equal(await store.get(USER_B, created.id), null);
    assert.deepEqual(await store.update(USER_B, created.id, sampleInput(), null), { ok: false, error: "not_found" });
    assert.equal(await store.remove(USER_B, created.id), false);
    assert.deepEqual(
      await store.attachTestReport(USER_B, created.id, testId, {
        kind: "pdf",
        buffer: Buffer.from("%PDF-1.4\n%x"),
        name: "x.pdf",
      }),
      { ok: false, error: "not_found" },
    );
    assert.deepEqual(await store.removeTestReport(USER_B, created.id, testId), { ok: false, error: "not_found" });

    // Every single query issued for User B filtered on user_id === USER_B
    assert.ok(queryLog.length >= 6);
    for (const q of queryLog) {
      assert.ok(
        q.eqs.some(([col, val]) => col === "user_id" && val === USER_B),
        `Expected user_id filter on ${q.table} (${q.op})`,
      );
    }

    // Preserves report when User A edits visit keeping existing test id, and deletes storage when removed
    const updated = await store.update(
      USER_A,
      created.id,
      { ...sampleInput(), tests: [{ id: testId, name: "CBC updated", plannedDate: "2026-03-11" }] },
      null,
    );
    assert.equal(updated.ok, true);
    const afterUpdate = await store.get(USER_A, created.id);
    assert.equal(afterUpdate?.tests[0].name, "CBC updated");
    assert.equal(afterUpdate?.tests[0].reportName, "cbc-report.pdf");

    assert.equal(storageFiles.size, 3, `Expected 3 storage files, got: ${[...storageFiles.keys()].join(", ")}`); // photo + thumb + pdf report
    assert.equal(await store.remove(USER_A, created.id), true);
    assert.equal(storageFiles.size, 0);
  });
});

describe("Photo cleaning, 4 MB limit, and Zod validation", () => {
  it("strips EXIF from photos and enforces 4 MB and 1 MB limits", async () => {
    const withExif = await sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 255, g: 255, b: 255 } } })
      .withMetadata({ exif: { IFD0: { ImageDescription: "SecretGPS" } } })
      .jpeg()
      .toBuffer();

    const file = new File([new Uint8Array(withExif)], "rx.jpg", { type: "image/jpeg" });
    const cleaned = await cleanPhoto(file);
    assert.equal(cleaned.ok, true);
    if (cleaned.ok) {
      const meta = await sharp(cleaned.main).metadata();
      assert.equal(meta.exif, undefined);
    }

    const tooBigPhoto = new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], "huge.jpg", { type: "image/jpeg" });
    assert.deepEqual(await cleanPhoto(tooBigPhoto), { ok: false, error: "photo_too_large" });

    const fakePhoto = new File([Buffer.from("<html>not a jpg</html>")], "fake.jpg", { type: "image/jpeg" });
    assert.deepEqual(await cleanPhoto(fakePhoto), { ok: false, error: "photo_invalid" });

    const tooBigPdf = new File(
      [Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(MAX_PDF_REPORT_BYTES)])],
      "big.pdf",
      { type: "application/pdf" },
    );
    assert.deepEqual(await cleanReportFile(tooBigPdf), { ok: false, error: "report_too_large" });

    const validPdf = new File([Buffer.from("%PDF-1.4\n%ok")], "lab.pdf", { type: "application/pdf" });
    const pdfRes = await cleanReportFile(validPdf);
    assert.equal(pdfRes.ok, true);
    if (pdfRes.ok) assert.equal(pdfRes.kind, "pdf");
  });

  it("validates v2 visit fields with Zod", () => {
    const ok = visitSchema.safeParse({
      visitDate: "2026-03-01",
      visitTime: "09:15",
      clinic: "City Clinic",
      doctor: "Dr Ayesha",
      symptoms: "Fever",
      diagnosis: "Flu",
      notes: "",
      medicines: parseMedicinesText("Panadol 500mg, 3 days\n\nRestolin"),
      tests: parseTestsJson(JSON.stringify([{ name: "CBC", plannedDate: "2026-04-01" }])) ?? [],
      followUpDate: "2026-04-05",
    });
    assert.equal(ok.success, true);

    assert.equal(parseTestsJson("{bad-json"), null);
    const badClinic = visitSchema.safeParse({
      visitDate: "2026-03-01",
      visitTime: "25:99",
      clinic: "A",
      doctor: "Dr Ayesha",
      symptoms: "",
      diagnosis: "",
      notes: "",
      medicines: [],
      tests: [],
      followUpDate: "",
    });
    assert.equal(badClinic.success, false);
  });
});
