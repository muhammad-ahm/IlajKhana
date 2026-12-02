"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveVisit } from "@/app/visit-actions";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import { compressImage } from "@/lib/image-client";
import type { ClientVisit } from "@/lib/visit-store";
import AppShell from "./AppShell";

const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

export default function VisitForm({ visit }: { visit?: ClientVisit }) {
  const { t } = useI18n();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [date, setDate] = useState(visit?.visitDate ?? today());
  const [clinic, setClinic] = useState(visit?.clinic ?? "");
  const [doctor, setDoctor] = useState(visit?.doctor ?? "");
  const [notes, setNotes] = useState(visit?.notes ?? "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const shown = preview ?? (removed ? null : visit?.photoUrl ?? null);

  const pick = async (f: File | undefined) => {
    setError("");
    if (!f) return;
    if (!["image/jpeg", "image/png"].includes(f.type)) return setError("photo_invalid");
    try {
      const small = await compressImage(f);
      setPhoto(small); setPreview(URL.createObjectURL(small)); setRemoved(false);
    } catch { setError("photo_invalid"); }
  };
  const clearPhoto = () => { setPhoto(null); setPreview(null); setRemoved(true); if (fileRef.current) fileRef.current.value = ""; };

  const submit = () => start(async () => {
    setError("");
    try {
      const fd = new FormData();
      if (visit) fd.set("id", visit.id);
      fd.set("visitDate", date); fd.set("clinic", clinic); fd.set("doctor", doctor); fd.set("notes", notes);
      if (photo) fd.set("photo", photo); else if (removed) fd.set("removePhoto", "1");
      const r = await saveVisit(fd);
      if (!r.ok) return setError(r.error);
      router.push(`/visits/${r.id}`); router.refresh();
    } catch (e) { setError(errorKey(e)); }
  });

  return (
    <AppShell active="visits">
      <h1 className="card-title">{visit ? t("visitEditTitle") : t("visitNewTitle")}</h1>
      <label className="field"><span>{t("fDate")}</span>
        <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="field"><span>{t("fClinic")}</span>
        <input type="text" className="name" maxLength={100} value={clinic} onChange={(e) => setClinic(e.target.value)} /></label>
      <label className="field"><span>{t("fDoctor")}</span>
        <input type="text" className="name" maxLength={100} value={doctor} onChange={(e) => setDoctor(e.target.value)} /></label>
      <label className="field"><span>{t("fNotes")}</span>
        <textarea maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <small className="hint">{t("fNotesHint")}</small></label>

      <div className="field">
        <span>{t("fPhoto")}</span>
        {shown
          // eslint-disable-next-line @next/next/no-img-element
          ? <img className="form-photo" src={shown} alt="" />
          : null}
        <input ref={fileRef} type="file" accept="image/jpeg,image/png" hidden onChange={(e) => pick(e.target.files?.[0])} />
        <div className="row inline">
          <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>{shown ? t("changePhoto") : t("choosePhoto")}</button>
          {shown && <button type="button" className="link" onClick={clearPhoto}>{t("removePhoto")}</button>}
        </div>
        <small className="hint">{t("fPhotoHint")}</small>
      </div>

      {error && <p className="error" role="alert">{t(`e_${error}` as "e_network")}</p>}
      <div className="row">
        <button className="btn" disabled={pending || !date || clinic.trim().length < 2 || doctor.trim().length < 2} onClick={submit}>{t("save")}</button>
        <Link href={visit ? `/visits/${visit.id}` : "/visits"} className="link">{t("cancel")}</Link>
      </div>
    </AppShell>
  );
}
