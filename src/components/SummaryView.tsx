"use client";
import Link from "next/link";
import { type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import type { EmergencyCard } from "@/lib/records-store";
import { medicineEndDate, todayIso } from "@/lib/visit-helpers";
import type { ClientVisit } from "@/lib/visit-store";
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

export default function SummaryView({
  ilajkhanaId,
  profileName,
  isSelf,
  emergency,
  visits,
}: {
  ilajkhanaId: string;
  profileName: string;
  isSelf: boolean;
  emergency: EmergencyCard;
  visits: ClientVisit[];
}) {
  const { t, lang } = useI18n();
  const today = todayIso();
  const profileLabel = `${profileName}${isSelf ? ` ${t("you")}` : ""}`;

  const currentMeds = visits.flatMap((v) =>
    v.medicines
      .map((m) => ({ med: m, end: medicineEndDate(v.visitDate, m) }))
      .filter((o): o is { med: string; end: string } => Boolean(o.end && o.end >= today)),
  );

  return (
    <AppShell active="account">
      <p className="noprint"><Link href="/me" className="link">{t("backAcc")}</Link></p>
      <h1 className="title">{t("sumLink")}</h1>
      <p className="hint">{profileLabel} · {ilajkhanaId}</p>

      {emergency.bloodGroup && <Fact label={t("blood")}>{emergency.bloodGroup}</Fact>}
      {emergency.allergies.length > 0 && (
        <Fact label={t("allergies")}>
          {emergency.allergies.map((a, i) => (
            <span className="tag warn" key={i} style={{ marginInlineEnd: ".35rem" }}>{a}</span>
          ))}
        </Fact>
      )}
      {currentMeds.length > 0 && (
        <Fact label={t("curMeds")}>
          {currentMeds.map((c, i) => (
            <span className="tag" key={i} style={{ marginInlineEnd: ".35rem" }}>
              {c.med} · {t("until", { d: formatDate(c.end, lang) })}
            </span>
          ))}
        </Fact>
      )}

      {visits.map((v) => (
        <div className="panel" key={v.id}>
          <h2 style={{ marginTop: 0 }}>{v.clinic}</h2>
          <Fact label={t("doctor")}>
            {v.doctor}{v.verifiedDoctor && <> <span className="tag ok">{t("verified")}</span></>}
          </Fact>
          <Fact label={t("date")}>{formatDate(v.visitDate, lang)}{v.visitTime ? ` · ${v.visitTime}` : ""}</Fact>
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
              {test.reportName ? (
                <span className="tag ok">{t("repAdded")}</span>
              ) : test.plannedDate && test.plannedDate >= today ? (
                <span className="tag warn">{t("planned", { d: formatDate(test.plannedDate, lang) })}</span>
              ) : (
                <span className="tag">{t("noRep")}</span>
              )}
            </p>
          ))}
        </div>
      ))}

      <div className="row noprint">
        <button type="button" className="btn" onClick={() => window.print()}>{t("printB")}</button>
      </div>
    </AppShell>
  );
}
