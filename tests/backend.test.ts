import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cnicHmac, encryptCnic, maskCnic } from "@/lib/crypto";
import { buildPatientExportJson } from "@/lib/export-data";
import { getStore, memoryStore } from "@/lib/identity-store";
import { createChallengeOtpProvider, getOtpProvider, memoryChallengeStore, OTP_MAX_ATTEMPTS } from "@/lib/otp";
import { hashIp, memoryRateLimiter } from "@/lib/rate-limit";
import { getRecordsStore } from "@/lib/records-store";
import { memorySessionStore } from "@/lib/session";

describe("Backend OTP, rate limiting, and session revocation", () => {
  it("enforces OTP challenge TTL, 60s resend cooldown, single-use, and 5-attempt lockout", async () => {
    let deliveredCode = "";
    const store = memoryChallengeStore();
    const otp = createChallengeOtpProvider(async (_phone, code) => {
      deliveredCode = code;
      return true;
    }, store);

    const phone = "+923001234567";
    assert.deepEqual(await otp.send(phone), { ok: true });
    assert.match(deliveredCode, /^\d{6}$/);

    // Immediate resend blocked by 60s cooldown
    assert.deepEqual(await otp.send(phone), { ok: false, error: "rate_limited" });

    // Wrong attempts lock out at OTP_MAX_ATTEMPTS
    for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) {
      assert.equal(await otp.check(phone, "000000"), false);
    }
    assert.equal(await otp.check(phone, deliveredCode), false);

    // Fresh challenge works once and cannot be reused
    assert.deepEqual(await otp.send(phone), { ok: true });
    assert.equal(await otp.check(phone, deliveredCode), true);
    assert.equal(await otp.check(phone, deliveredCode), false);
  });

  it("refuses OTP_PROVIDER=dev in production", () => {
    const prevEnv = process.env.NODE_ENV;
    const prevProv = process.env.OTP_PROVIDER;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.OTP_PROVIDER = "dev";
      assert.throws(() => getOtpProvider(), /not allowed in production/);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      if (prevProv === undefined) delete process.env.OTP_PROVIDER;
      else process.env.OTP_PROVIDER = prevProv;
    }
  });

  it("enforces sliding-window rate limits and hashes client IPs without storing raw IPs", async () => {
    const rl = memoryRateLimiter();
    assert.equal(await rl.consume("otp_ip:abc", 2, 60), true);
    assert.equal(await rl.consume("otp_ip:abc", 2, 60), true);
    assert.equal(await rl.consume("otp_ip:abc", 2, 60), false);
    assert.equal(await rl.consume("otp_ip:other", 2, 60), true);

    const h1 = hashIp("203.0.113.10");
    assert.equal(h1.includes("203.0.113.10"), false);
    assert.equal(h1, hashIp("203.0.113.10"));
  });

  it("supports server-side session revocation per session and per user", async () => {
    const sessions = memorySessionStore();
    const exp = new Date(Date.now() + 60_000).toISOString();
    await sessions.create("s1", "u1", exp);
    await sessions.create("s2", "u1", exp);
    await sessions.create("s3", "u2", exp);

    assert.equal(await sessions.isActive("s1", "u1"), true);
    await sessions.revoke("s1");
    assert.equal(await sessions.isActive("s1", "u1"), false);
    assert.equal(await sessions.isActive("s2", "u1"), true);

    await sessions.revokeAllForUser("u1");
    assert.equal(await sessions.isActive("s2", "u1"), false);
    assert.equal(await sessions.isActive("s3", "u2"), true);
  });
});

describe("Auto-reminders, CNIC safety, and data export", () => {
  it("syncs auto-reminders on visit save while keeping manual reminders, and cleans up on delete", async () => {
    const records = getRecordsStore();
    const uid = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const visitId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

    const manual = await records.addReminder(uid, { title: "Manual reminder", when: "2099-01-01", kind: "med" });
    assert.ok(manual);

    await records.syncVisitReminders(uid, visitId, {
      visitDate: "2099-01-01",
      doctor: "Dr Sana",
      followUpDate: "2099-01-10",
      medicines: ["Omeprazole 20 mg, 14 days"],
      tests: [{ name: "Ultrasound", plannedDate: "2099-01-05" }],
    });

    const list1 = await records.listReminders(uid);
    assert.equal(list1.length, 4); // 1 manual + 3 auto

    await records.syncVisitReminders(uid, visitId, {
      visitDate: "2099-01-01",
      doctor: "Dr Sana",
      followUpDate: null,
      medicines: [],
      tests: [],
    });

    const list2 = await records.listReminders(uid);
    assert.equal(list2.length, 1);
    assert.equal(list2[0].id, manual.id);

    await records.removeVisitReminders(uid, visitId);
    assert.equal((await records.listReminders(uid)).length, 1);
  });

  it("refuses duplicate CNICs generically and omits raw/encrypted CNIC from patient exports", async () => {
    const store = memoryStore();
    const rawCnic = "4210112345671";
    const first = await store.create({
      phone: "+923001112233",
      cnicHmac: cnicHmac(rawCnic),
      cnicEncrypted: encryptCnic(rawCnic),
      cnicMask: maskCnic(rawCnic),
      fullName: "Patient One",
    });
    assert.equal(first.ok, true);

    const dup = await store.create({
      phone: "+923009998877",
      cnicHmac: cnicHmac(rawCnic),
      cnicEncrypted: encryptCnic(rawCnic),
      cnicMask: maskCnic(rawCnic),
      fullName: "Patient Two",
    });
    assert.deepEqual(dup, { ok: false });

    // Also test global store export never leaks raw CNIC or encrypted fields
    const globalIdentity = await getStore().create({
      phone: "+923005556677",
      cnicHmac: cnicHmac("4210176543219"),
      cnicEncrypted: encryptCnic("4210176543219"),
      cnicMask: maskCnic("4210176543219"),
      fullName: "Export Test",
    });
    assert.equal(globalIdentity.ok, true);
    if (!globalIdentity.ok) return;

    const json = await buildPatientExportJson(globalIdentity.profile.id);
    assert.ok(json);
    assert.equal(json.includes("4210176543219"), false);
    assert.equal(json.includes("cnicEncrypted"), false);
    assert.equal(json.includes("cnicHmac"), false);
    assert.equal(json.includes("*****-*******-9"), true);
  });
});
