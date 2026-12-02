import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getRecordsStore } from "@/lib/records-store";
import {
  emergencyCardSchema,
  familyMemberSchema,
  passTokenSchema,
  reminderSchema,
  sharePassSchema,
} from "@/lib/records-validation";
import { getVisitStore } from "@/lib/visit-store";

const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("Patient records cross-user isolation", () => {
  it("isolates family profiles, emergency cards, reminders, and share passes per user", async () => {
    const records = getRecordsStore();
    const visits = getVisitStore();

    // User A sets up family member, emergency card, reminder, and visit
    const famA = await records.addProfile(USER_A, "Mother A", "mother");
    assert.ok(famA);
    assert.equal(await records.setActiveProfile(USER_B, famA.id), false);
    assert.equal(await records.removeProfile(USER_B, famA.id), false);

    await records.saveEmergencyCard(USER_A, {
      bloodGroup: "O+",
      allergies: ["Penicillin"],
      currentMeds: "Metformin 500 mg",
      contactName: "Mother A",
      contactPhone: "03001234567",
    });
    const cardB = await records.getEmergencyCard(USER_B);
    assert.equal(cardB.bloodGroup, "");
    assert.deepEqual(cardB.allergies, []);

    const remA = await records.addReminder(USER_A, { title: "Take Panadol", when: "2026-12-10 08:00", kind: "med" });
    assert.ok(remA);
    assert.deepEqual(await records.listReminders(USER_B), []);
    assert.equal(await records.toggleReminder(USER_B, remA.id, false), false);
    assert.equal(await records.removeReminder(USER_B, remA.id), false);

    const createdVisit = await visits.create(
      USER_A,
      {
        visitDate: "2026-03-01",
        visitTime: "10:00",
        clinic: "City Clinic",
        doctor: "Dr Ayesha",
        symptoms: "Fever",
        diagnosis: "Flu",
        notes: "",
        medicines: ["Panadol 500 mg, 3 days"],
        tests: [],
        followUpDate: null,
      },
      null,
    );
    assert.equal(createdVisit.ok, true);
    if (!createdVisit.ok) return;

    // User B cannot create a share pass for User A's visit
    const hijackPass = await records.createSharePass(USER_B, [createdVisit.id], "h1");
    assert.equal(hijackPass, null);

    // User A creates a pass, User B cannot list or revoke it
    const passA = await records.createSharePass(USER_A, [createdVisit.id], "h1");
    assert.ok(passA);
    assert.deepEqual(await records.listSharePasses(USER_B), []);
    assert.equal(await records.revokeSharePass(USER_B, passA.id), false);

    // Active pass returns doctor view; once User A revokes it, doctor view ends
    const docView = await records.getDoctorView(passA.id);
    assert.ok(docView);
    assert.equal(docView.visits.length, 1);
    assert.equal(docView.emergency.bloodGroup, "O+");

    assert.equal(await records.revokeSharePass(USER_A, passA.id), true);
    assert.equal(await records.getDoctorView(passA.id), null);
  });

  it("validates family, emergency, reminder, and share pass inputs with Zod", () => {
    assert.equal(familyMemberSchema.safeParse({ name: "A", relation: "mother" }).success, false);
    assert.equal(familyMemberSchema.safeParse({ name: "Mother", relation: "mother" }).success, true);

    assert.equal(
      emergencyCardSchema.safeParse({
        bloodGroup: "Z+",
        allergies: [],
        currentMeds: "",
        contactName: "",
        contactPhone: "",
      }).success,
      false,
    );

    assert.equal(reminderSchema.safeParse({ title: "CBC", date: "2026-12-10", time: "09:30", kind: "test" }).success, true);
    assert.equal(reminderSchema.safeParse({ title: "X", date: "2026-12-10", time: "", kind: "test" }).success, false);

    assert.equal(sharePassSchema.safeParse({ visitIds: [], duration: "h1" }).success, false);
    assert.equal(passTokenSchema.safeParse("bad token!").success, false);
  });
});
