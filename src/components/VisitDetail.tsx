"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState, useTransition } from "react";
import { deleteTestReport, deleteVisit, uploadTestReport } from "@/app/visit-actions";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import { compressImage } from "@/lib/image-client";
import { medicineEndDate, todayIso } from "@/lib/visit-helpers";
import type { ClientVisit, ClientVisitTest } from "@/lib/visit-store";
import AppShell from "./AppShell";
import { formatDate } from "./VisitsView";

const MAX_PDF_BYTES = 1024 * 1024;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <p className="hint" style={{ margin: ".9rem 0 0" }}>{label}</p>
      <p style={{ margin: ".1rem 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{children}</p>
    </>
  );
}

export default function VisitDetail({ visit }: { visit: ClientVisit }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const reportInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [zoom, setZoom] = useState(false);
  const [zoomedReports, setZoomedReports] = useState<Record<string, boolean>>({});
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const today = todayIso();

  const del = () => start(async () => {
    setError("");
    try {
      const r = await deleteVisit(visit.id);
      if (!r.ok) return setError(r.error);
      router.push("/visits");
      router.refresh();
    } catch (e) {
      setError(errorKey(e));
    }
  });

  const handleReportPick = (testId: string, file: File | undefined) => {
    if (!file) return;
    setError("");
    start(async () => {
      try {
        let uploadFile: File = file;
        if (file.type === "application/pdf") {
          if (file.size > MAX_PDF_BYTES) return setError("report_too_large");
        } else if (file.type === "image/jpeg" || file.type === "image/png") {
          uploadFile = await compressImage(file);
          if (uploadFile.size > MAX_UPLOAD_BYTES) return setError("report_too_large");
        } else {
          return setError("report_invalid");
        }

        const fd = new FormData();
        fd.set("visitId", visit.id);
        fd.set("testId", testId);
        fd.set("report", uploadFile);
        const r = await uploadTestReport(fd);
        if (!r.ok) return setError(r.error);
        router.refresh();
      } catch (e) {
        setError(errorKey(e));
      } finally {
        const input = reportInputRefs.current[testId];
        if (input) input.value = "";
      }
    });
  };

  const handleRemoveReport = (testId: string) => start(async () => {
    setError("");
    try {
      const r = await deleteTestReport(visit.id, testId);
      if (!r.ok) return setError(r.error);
      router.refresh();
    } catch (e) {
      setError(errorKey(e));
    }
  });

  const renderTestStatus = (test: ClientVisitTest) => {
    if (test.reportUrl) return <span className="tag ok">{t("repAdded")}</span>;
    if (test.plannedDate && test.plannedDate >= today) {
      return <span className="tag warn">{t("planned", { d: formatDate(test.plannedDate, lang) })}</span>;
    }
    return <span className="tag">{t("noRep")}</span>;
  };

  return (
    <AppShell active="visits">
      <p><Link href="/visits" className="link">{t("backToVisits")}</Link></p>
      <h1 className="title">{visit.clinic}</h1>

      <Fact label={t("doctor")}>
        {visit.doctor}
        {visit.verifiedDoctor && <> <span className="tag ok">{t("verified")}</span></>}
      </Fact>

      <Fact label={t("date")}>
        {formatDate(visit.visitDate, lang)}
        {visit.visitTime ? ` · ${visit.visitTime}` : ""}
      </Fact>

      {visit.symptoms && <Fact label={t("sym")}>{visit.symptoms}</Fact>}
      {visit.diagnosis && <Fact label={t("dx")}>{visit.diagnosis}</Fact>}
      {visit.notes && <Fact label={t("notes")}>{visit.notes}</Fact>}

      {visit.medicines.length > 0 && (
        <Fact label={t("meds")}>
          {visit.medicines.map((med, idx) => {
            const end = medicineEndDate(visit.visitDate, med);
            return (
              <span className="tag" key={`${idx}-${med}`} style={{ marginInlineEnd: ".35rem", marginBottom: ".25rem" }}>
                {med}{end && end >= today ? ` · ${t("until", { d: formatDate(end, lang) })}` : ""}
              </span>
            );
          })}
        </Fact>
      )}

      {visit.followUpDate && <Fact label={t("follow")}>{formatDate(visit.followUpDate, lang)}</Fact>}

      {visit.tests.length > 0 && (
        <>
          <h2>{t("tests")}</h2>
          {visit.tests.map((test) => (
            <div className="panel" style={{ marginTop: ".75rem" }} key={test.id}>
              <b>{test.name}</b>{" "}
              {test.plannedDate && <small>{formatDate(test.plannedDate, lang)}</small>}
              <div style={{ margin: ".4rem 0" }}>{renderTestStatus(test)}</div>

              {!test.reportUrl ? (
                <>
                  <input
                    ref={(el) => { reportInputRefs.current[test.id] = el; }}
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    hidden
                    onChange={(e) => handleReportPick(test.id, e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={pending}
                    onClick={() => reportInputRefs.current[test.id]?.click()}
                  >
                    {t("addRep")}
                  </button>
                  <small style={{ display: "block", marginTop: ".35rem" }}>{t("e_report_invalid")}</small>
                </>
              ) : (
                <>
                  {test.reportKind === "img" ? (
                    <div className="pw">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        className={zoomedReports[test.id] ? "photo zoom" : "photo"}
                        src={test.reportUrl}
                        alt=""
                        onClick={() => setZoomedReports((prev) => ({ ...prev, [test.id]: !prev[test.id] }))}
                      />
                    </div>
                  ) : (
                    <a
                      className="btn ghost"
                      href={test.reportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={test.reportName ?? "report.pdf"}
                    >
                      {t("viewRep")} · {test.reportName ?? "report.pdf"}
                    </a>
                  )}
                  <button
                    type="button"
                    className="link"
                    disabled={pending}
                    onClick={() => handleRemoveReport(test.id)}
                  >
                    {t("rmRep")}
                  </button>
                </>
              )}
            </div>
          ))}
        </>
      )}

      {visit.photoUrl && (
        <>
          <h2>{t("rxPhoto")}</h2>
          <div className="pw">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={zoom ? "photo zoom" : "photo"} src={visit.photoUrl} alt="" onClick={() => setZoom(!zoom)} />
          </div>
          <small>{t("zoomHint")}</small>
        </>
      )}

      {error && <p className="error" role="alert">{t(`e_${error}` as "e_network")}</p>}

      <div className="row">
        <Link href={`/visits/${visit.id}/edit`} className="btn">{t("edit")}</Link>
        {!confirming && <button type="button" className="link" onClick={() => setConfirming(true)}>{t("deleteVisit")}</button>}
      </div>

      {confirming && (
        <div className="panel">
          <p className="error">{t("deleteVisitWarn")}</p>
          <div className="row">
            <button type="button" className="btn danger" disabled={pending} onClick={del}>{t("deleteSure")}</button>
            <button type="button" className="link" onClick={() => setConfirming(false)}>{t("cancel")}</button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
