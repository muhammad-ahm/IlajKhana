"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteVisit } from "@/app/visit-actions";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import type { ClientVisit } from "@/lib/visit-store";
import AppShell from "./AppShell";
import { formatDate } from "./VisitsView";

export default function VisitDetail({ visit }: { visit: ClientVisit }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [zoom, setZoom] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const del = () => start(async () => {
    setError("");
    try { const r = await deleteVisit(visit.id); if (!r.ok) return setError(r.error); router.push("/visits"); router.refresh(); }
    catch (e) { setError(errorKey(e)); }
  });

  return (
    <AppShell active="visits">
      <p><Link href="/visits" className="link">{t("backToVisits")}</Link></p>
      <h1 className="card-title">{visit.clinic}</h1>
      <div className="detail">
        <p className="label">{t("fDoctor")}</p><p className="val">{visit.doctor}</p>
        <p className="label">{t("fDate")}</p><p className="val">{formatDate(visit.visitDate, lang)}</p>
        {visit.notes && (<><p className="label">{t("fNotes")}</p><p className="val">{visit.notes}</p></>)}
      </div>
      {visit.photoUrl && (
        <div className={zoom ? "visit-photo zoomed" : "visit-photo"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={visit.photoUrl} alt="" onClick={() => setZoom(!zoom)} />
          <small className="hint">{t("zoomHint")}</small>
        </div>
      )}
      {error && <p className="error" role="alert">{t(`e_${error}` as "e_network")}</p>}
      <div className="row">
        <Link href={`/visits/${visit.id}/edit`} className="btn">{t("edit")}</Link>
        {!confirming && <button className="link" onClick={() => setConfirming(true)}>{t("deleteVisit")}</button>}
      </div>
      {confirming && (
        <div className="promise">
          <p className="error">{t("deleteVisitWarn")}</p>
          <div className="row">
            <button className="btn" disabled={pending} onClick={del}>{t("deleteSure")}</button>
            <button className="link" onClick={() => setConfirming(false)}>{t("cancel")}</button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
