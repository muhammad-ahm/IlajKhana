"use client";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import type { ClientVisit } from "@/lib/visit-store";
import AppShell from "./AppShell";

export const formatDate = (iso: string, lang: "en" | "ur") =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(lang === "ur" ? "ur-PK-u-nu-latn" : "en-GB", { day: "numeric", month: "short", year: "numeric" });

export default function VisitsView({
  visits,
  activeProfile,
}: {
  visits: ClientVisit[];
  activeProfile?: { name: string; isSelf: boolean };
}) {
  const { t, lang } = useI18n();
  const profileLabel = activeProfile
    ? `${activeProfile.name}${activeProfile.isSelf ? ` ${t("you")}` : ""}`
    : "";

  return (
    <AppShell active="visits">
      <h1 className="title">{t("visitsTitle")}</h1>
      {profileLabel && (
        <p className="hint">
          <Link href="/family">{t("viewing", { n: profileLabel })}</Link>
        </p>
      )}
      <div className="row"><Link href="/visits/new" className="btn">{t("addVisit")}</Link></div>
      {visits.length === 0 ? (
        <p className="hint empty">{t("visitsEmpty")}</p>
      ) : (
        <ul className="visit-list">
          {visits.map((v) => (
            <li key={v.id}>
              <Link href={`/visits/${v.id}`} className="visit-item">
                {v.thumbUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img className="visit-thumb" src={v.thumbUrl} alt="" width={64} height={64} loading="lazy" />
                  : <span className="visit-thumb">{t("noPhoto")}</span>}
                <span className="visit-meta">
                  <strong>{v.clinic}</strong>
                  <span>{v.doctor}</span>
                  <span>{formatDate(v.visitDate, lang)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
