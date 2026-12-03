"use client";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { DoctorPassView } from "@/lib/records-store";
import { medicineEndDate, todayIso } from "@/lib/visit-helpers";
import AppShell from "./AppShell";
import { formatDate } from "./VisitsView";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <p className="hint" style={{ margin: ".9rem 0 0" }}>{label}</p>
      <p style={{ margin: ".1rem 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{children}</p>
    </>
  );
}

export default function DoctorView({ data, initialNow }: { data: DoctorPassView | null; initialNow: number }) {
  const { t, lang } = useI18n();
  const [now, setNow] = useState(initialNow);
  const [zoomed, setZoomed] = useState<Record<string, boolean>>({});
  const today = todayIso();

  useEffect(() => {
    if (!data) return;
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, [data]);

  const expired = !data || new Date(data.expiresAt).getTime() <= now;
  const remaining = data ? Math.max(0, Math.floor((new Date(data.expiresAt).getTime() - now) / 1000)) : 0;
  const p = (n: number) => String(n).padStart(2, "0");
  const hhmm = `${p(Math.floor(remaining / 3600))}:${p(Math.floor((remaining % 3600) / 60))}`;

  return (
    <AppShell doctorMode>
      {expired || !data ? (
        <p className="error">{t("docEnded")}</p>
      ) : (
        <>
          <p className="ok">{t("docBanner", { t: hhmm })}</p>
          <h1 className="title">{data.patientName}</h1>
          {data.emergency.bloodGroup && <Fact label={t("blood")}>{data.emergency.bloodGroup}</Fact>}
          {data.emergency.allergies.length > 0 && (
            <Fact label={t("allergies")}>
              {data.emergency.allergies.map((a, i) => (
                <span className="tag warn" key={i} style={{ marginInlineEnd: ".35rem" }}>{a}</span>
              ))}
            </Fact>
          )}
          {data.activeMedicines.length > 0 && (
            <Fact label={t("curMeds")}>
              {data.activeMedicines.map((m, i) => (
                <span className="tag" key={i} style={{ marginInlineEnd: ".35rem" }}>{m}</span>
              ))}
            </Fact>
          )}

          {data.visits.map((v) => (
            <div className="panel" key={v.id}>
              <h2 style={{ marginTop: 0 }}>{v.clinic}</h2>
              <Fact label={t("doctor")}>
                {v.doctor}
                {v.verifiedDoctor && <> <span className="tag ok">{t("verified")}</span></>}
              </Fact>
              <Fact label={t("date")}>
                {formatDate(v.visitDate, lang)}{v.visitTime ? ` · ${v.visitTime}` : ""}
              </Fact>
              {v.symptoms && <Fact label={t("sym")}>{v.symptoms}</Fact>}
              {v.diagnosis && <Fact label={t("dx")}>{v.diagnosis}</Fact>}
              {v.notes && <Fact label={t("notes")}>{v.notes}</Fact>}
              {v.medicines.length > 0 && (
                <Fact label={t("meds")}>
                  {v.medicines.map((m, i) => {
                    const end = medicineEndDate(v.visitDate, m);
                    return (
                      <span className="tag" key={i} style={{ marginInlineEnd: ".35rem" }}>
                        {m}{end && end >= today ? ` · ${t("until", { d: formatDate(end, lang) })}` : ""}
                      </span>
                    );
                  })}
                </Fact>
              )}
              {v.followUpDate && <Fact label={t("follow")}>{formatDate(v.followUpDate, lang)}</Fact>}

              {v.tests.map((test) => (
                <p style={{ margin: ".5rem 0 0" }} key={test.id}>
                  {test.name}{" "}
                  {test.reportUrl ? (
                    <span className="tag ok">{t("repAdded")}</span>
                  ) : test.plannedDate && test.plannedDate >= today ? (
                    <span className="tag warn">{t("planned", { d: formatDate(test.plannedDate, lang) })}</span>
                  ) : (
                    <span className="tag">{t("noRep")}</span>
                  )}
                </p>
              ))}

              {v.photoUrl && (
                <div className="pw" style={{ marginTop: ".75rem" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className={zoomed[v.id] ? "photo zoom" : "photo"}
                    src={v.photoUrl}
                    alt=""
                    onClick={() => setZoomed((prev) => ({ ...prev, [v.id]: !prev[v.id] }))}
                  />
                </div>
              )}
            </div>
          ))}

          <div className="row noprint">
            <Link href="/share" className="link">{t("backShare")}</Link>
          </div>
        </>
      )}
    </AppShell>
  );
}
