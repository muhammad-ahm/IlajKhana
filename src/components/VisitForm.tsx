"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { saveVisit } from "@/app/visit-actions";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import { compressImage } from "@/lib/image-client";
import { currentTimeHHMM, medicineEndDate, medicineShortName, todayIso } from "@/lib/visit-helpers";
import type { ClientVisit } from "@/lib/visit-store";
import AppShell from "./AppShell";
import { formatDate } from "./VisitsView";

type TestDraft = { key: string; id?: string; name: string; plannedDate: string };

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export default function VisitForm({ visit, existingVisits = [] }: { visit?: ClientVisit; existingVisits?: ClientVisit[] }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  const makeKey = () => `t_${++nextKey.current}`;

  const [today, setToday] = useState(() => visit?.visitDate ?? todayIso());
  const [date, setDate] = useState(visit?.visitDate ?? todayIso());
  const [time, setTime] = useState(visit?.visitTime ?? "");
  const [clinic, setClinic] = useState(visit?.clinic ?? "");
  const [doctor, setDoctor] = useState(visit?.doctor ?? "");
  const [symptoms, setSymptoms] = useState(visit?.symptoms ?? "");
  const [diagnosis, setDiagnosis] = useState(visit?.diagnosis ?? "");
  const [notes, setNotes] = useState(visit?.notes ?? "");
  const [medicinesText, setMedicinesText] = useState(visit?.medicines.join("\n") ?? "");
  const [tests, setTests] = useState<TestDraft[]>(() =>
    (visit?.tests ?? []).map((item) => ({ key: item.id, id: item.id, name: item.name, plannedDate: item.plannedDate ?? "" })),
  );
  const [followUpDate, setFollowUpDate] = useState(visit?.followUpDate ?? "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    setToday(todayIso());
    if (!visit) {
      setDate((prev) => prev || todayIso());
      setTime((prev) => prev || currentTimeHHMM());
    }
  }, [visit]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const shown = preview ?? (removed ? null : visit?.photoUrl ?? null);

  const duplicateWarning = useMemo(() => {
    const names = medicinesText
      .split(/\r?\n/)
      .map((line) => medicineShortName(line).toLowerCase())
      .filter((name) => name.length > 2);
    if (!names.length) return null;

    for (const other of existingVisits) {
      if (visit && other.id === visit.id) continue;
      for (const med of other.medicines) {
        const end = medicineEndDate(other.visitDate, med);
        if (!end || end < today) continue;
        const lowerMed = med.toLowerCase();
        if (names.some((name) => lowerMed.includes(name))) {
          return { med: medicineShortName(med), clinic: other.clinic, end };
        }
      }
    }
    return null;
  }, [existingVisits, medicinesText, today, visit]);

  const pick = async (f: File | undefined) => {
    setError("");
    if (!f) return;
    if (!["image/jpeg", "image/png"].includes(f.type)) return setError("photo_invalid");
    try {
      const small = await compressImage(f);
      if (small.size > MAX_UPLOAD_BYTES) return setError("photo_too_large");
      setPhoto(small);
      setPreview(URL.createObjectURL(small));
      setRemoved(false);
    } catch {
      setError("photo_invalid");
    }
  };

  const clearPhoto = () => {
    setPhoto(null);
    setPreview(null);
    setRemoved(true);
    if (fileRef.current) fileRef.current.value = "";
  };

  const addTest = () => setTests((prev) => [...prev, { key: makeKey(), name: "", plannedDate: "" }]);
  const updateTest = (idx: number, patch: Partial<TestDraft>) =>
    setTests((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  const removeTest = (idx: number) => setTests((prev) => prev.filter((_, i) => i !== idx));

  const submit = () => start(async () => {
    setError("");
    try {
      const fd = new FormData();
      if (visit) fd.set("id", visit.id);
      fd.set("visitDate", date);
      fd.set("visitTime", time);
      fd.set("clinic", clinic);
      fd.set("doctor", doctor);
      fd.set("symptoms", symptoms);
      fd.set("diagnosis", diagnosis);
      fd.set("notes", notes);
      fd.set("medicines", medicinesText);
      fd.set(
        "tests",
        JSON.stringify(
          tests
            .filter((item) => item.name.trim().length > 0)
            .map((item) => ({
              ...(item.id ? { id: item.id } : {}),
              name: item.name.trim(),
              plannedDate: item.plannedDate,
            })),
        ),
      );
      fd.set("followUpDate", followUpDate);
      if (photo) fd.set("photo", photo);
      else if (removed) fd.set("removePhoto", "1");
      const r = await saveVisit(fd);
      if (!r.ok) return setError(r.error);
      router.push(`/visits/${r.id}`);
      router.refresh();
    } catch (e) {
      setError(errorKey(e));
    }
  });

  return (
    <AppShell active="visits">
      <h1 className="title">{t(visit ? "visitEditTitle" : "visitNewTitle")}</h1>

      <div className="two">
        <label className="field">
          <span>{t("fDate")}</span>
          <input type="date" value={date} max={today} aria-invalid={error === "invalid_date" || undefined} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>{t("time")}</span>
          <input type="time" value={time} aria-invalid={error === "invalid_time" || undefined} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>

      <label className="field">
        <span>{t("fClinic")}</span>
        <input type="text" className="name" maxLength={100} value={clinic} aria-invalid={error === "invalid_clinic" || undefined} onChange={(e) => setClinic(e.target.value)} />
      </label>

      <label className="field">
        <span>{t("fDoctor")}</span>
        <input type="text" className="name" maxLength={100} value={doctor} aria-invalid={error === "invalid_doctor" || undefined} onChange={(e) => setDoctor(e.target.value)} />
      </label>

      <label className="field">
        <span>{t("fSym")}</span>
        <textarea maxLength={2000} value={symptoms} aria-invalid={error === "invalid_symptoms" || undefined} onChange={(e) => setSymptoms(e.target.value)} />
      </label>

      <label className="field">
        <span>{t("fDx")}</span>
        <input type="text" className="name" maxLength={200} value={diagnosis} aria-invalid={error === "invalid_diagnosis" || undefined} onChange={(e) => setDiagnosis(e.target.value)} />
      </label>

      <label className="field">
        <span>{t("fNotes")}</span>
        <textarea maxLength={2000} value={notes} aria-invalid={error === "invalid_notes" || undefined} onChange={(e) => setNotes(e.target.value)} />
        <small>{t("fNotesHint")}</small>
      </label>

      <label className="field">
        <span>{t("fMeds")}</span>
        <textarea value={medicinesText} aria-invalid={error === "invalid_medicines" || undefined} onChange={(e) => setMedicinesText(e.target.value)} />
        <small>{t("fMedsH")}</small>
      </label>

      {duplicateWarning && (
        <div className="panel warn">
          <p className="error" style={{ margin: 0 }}>
            {t("dup", {
              m: duplicateWarning.med,
              c: duplicateWarning.clinic,
              d: formatDate(duplicateWarning.end, lang),
            })}
          </p>
        </div>
      )}

      <div className="field">
        <span>{t("fTests")}</span>
        {tests.map((row, idx) => (
          <div className="trow" key={row.key}>
            <input
              type="text"
              value={row.name}
              maxLength={200}
              placeholder={t("tName")}
              onChange={(e) => updateTest(idx, { name: e.target.value })}
            />
            <input
              type="date"
              value={row.plannedDate}
              aria-label={t("fTestDate")}
              onChange={(e) => updateTest(idx, { plannedDate: e.target.value })}
            />
            <button type="button" className="x" aria-label={t("rm")} onClick={() => removeTest(idx)}>✕</button>
          </div>
        ))}
        <button type="button" className="btn ghost" onClick={addTest}>{t("addTest")}</button>
      </div>

      <label className="field">
        <span>{t("fFollow")}</span>
        <input type="date" value={followUpDate} aria-invalid={error === "invalid_follow" || undefined} onChange={(e) => setFollowUpDate(e.target.value)} />
      </label>

      <div className="field">
        <span>{t("fPhoto")}</span>
        {shown && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="prev" src={shown} alt="" />
        )}
        <input ref={fileRef} type="file" accept="image/jpeg,image/png" hidden onChange={(e) => pick(e.target.files?.[0])} />
        <div className="row inline">
          <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
            {shown ? t("changePhoto") : t("choosePhoto")}
          </button>
          {shown && <button type="button" className="link" onClick={clearPhoto}>{t("removePhoto")}</button>}
        </div>
        <small>{t("fPhotoHint")}</small>
      </div>

      {error && <p className="error" role="alert">{t(`e_${error}` as "e_network")}</p>}

      <div className="row">
        <button
          type="button"
          className="btn"
          disabled={pending || !date || clinic.trim().length < 2 || doctor.trim().length < 2}
          onClick={submit}
        >
          {t("save")}
        </button>
        <Link href={visit ? `/visits/${visit.id}` : "/visits"} className="link">{t("cancel")}</Link>
      </div>
    </AppShell>
  );
}
