"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { createDoctorPass, revokeDoctorPass } from "@/app/records-actions";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import type { ShareLogEntry, SharePass } from "@/lib/records-store";
import type { ClientVisit } from "@/lib/visit-store";
import AppShell from "./AppShell";
import QrGrid from "./QrGrid";
import { formatDate } from "./VisitsView";

function formatDateTime(iso: string, lang: "en" | "ur") {
  const loc = lang === "ur" ? "ur-PK-u-nu-latn" : "en-GB";
  return iso.length > 10
    ? new Date(iso).toLocaleString(loc, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : formatDate(iso, lang);
}

function formatCountdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

export default function ShareView({
  visits,
  passes,
  accessLog,
  initialNow,
  activeProfile,
}: {
  visits: ClientVisit[];
  passes: SharePass[];
  accessLog: ShareLogEntry[];
  initialNow: number;
  activeProfile?: { name: string; isSelf: boolean };
}) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(() => visits.slice(0, 2).map((v) => v.id));
  const [duration, setDuration] = useState<"h1" | "h24" | "d7">("h1");
  const [now, setNow] = useState(initialNow);
  const [origin, setOrigin] = useState("https://ilajkhana.pk");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pending, start] = useTransition();

  const activePass = useMemo(
    () => passes.find((p) => p.status === "active" && new Date(p.expiresAt).getTime() > now) ?? null,
    [now, passes],
  );

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!activePass) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activePass]);

  const profileLabel = activeProfile ? `${activeProfile.name}${activeProfile.isSelf ? ` ${t("you")}` : ""}` : "";

  const toggleVisit = (id: string, checked: boolean) => {
    setSelected((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)));
  };

  const makeQr = () => start(async () => {
    setError("");
    if (selected.length === 0) return setError("none");
    try {
      const r = await createDoctorPass(selected, duration);
      if (!r.ok) return setError(r.error);
      router.refresh();
    } catch (e) {
      setError(errorKey(e));
    }
  });

  const revoke = (passId: string) => start(async () => {
    setError("");
    try {
      await revokeDoctorPass(passId);
      router.refresh();
    } catch (e) {
      setError(errorKey(e));
    }
  });

  const copyLink = async (passId: string) => {
    const url = `${origin}/p/${passId}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {}
    setToast(t("linkCopied"));
    setTimeout(() => setToast(""), 2200);
  };

  const historyRows = useMemo(() => {
    const passItems = passes.map((p) => ({
      id: `p_${p.id}`,
      title: t("passRow", { n: p.visitIds.length }),
      sub: formatDateTime(p.createdAt, lang),
      status: p.status === "active" && new Date(p.expiresAt).getTime() <= now ? ("expired" as const) : p.status,
      at: p.createdAt,
    }));
    const logItems = accessLog.map((l) => ({
      id: `l_${l.id}`,
      title: l.who ?? t("passRow", { n: l.count }),
      sub: `${t("viewedRow", { n: l.count })} · ${formatDateTime(l.at, lang)}`,
      status: l.status,
      at: l.at,
    }));
    return [...passItems, ...logItems].sort((a, b) => b.at.localeCompare(a.at));
  }, [accessLog, lang, now, passes, t]);

  return (
    <AppShell active="share">
      <h1 className="title">{t("shTitle")}</h1>
      {profileLabel && (
        <p className="hint"><Link href="/family">{t("viewing", { n: profileLabel })}</Link></p>
      )}

      {activePass ? (
        <>
          <QrGrid seedKey={activePass.id} />
          <p className="ok" style={{ textAlign: "center" }}>
            {t("qrExp", { t: formatCountdown(new Date(activePass.expiresAt).getTime() - now) })}
          </p>
          <div className="panel" style={{ marginTop: 0 }}>
            <small>{t("shLink")}</small>
            <p dir="ltr" style={{ margin: ".2rem 0", wordBreak: "break-all" }}>
              <b>{`${origin}/p/${activePass.id}`}</b>
            </p>
            <small>{t("shIncl", { n: activePass.visitIds.length })}</small>
          </div>
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => copyLink(activePass.id)}>{t("copyLink")}</button>
            <Link href={`/doctor?pass=${activePass.id}`} className="btn ghost">{t("asDoctor")}</Link>
            <button type="button" className="btn danger" disabled={pending} onClick={() => revoke(activePass.id)}>{t("revoke")}</button>
          </div>
        </>
      ) : (
        <>
          <p className="hint">{t("shHint")}</p>
          {visits.length === 0 ? (
            <p className="hint">{t("visitsEmpty")}</p>
          ) : (
            visits.map((v) => (
              <label className="check" key={v.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(v.id)}
                  onChange={(e) => toggleVisit(v.id, e.target.checked)}
                />
                <span>{v.clinic} · {formatDate(v.visitDate, lang)}</span>
              </label>
            ))
          )}
          <label className="field" style={{ marginTop: "1rem" }}>
            <span>{t("shAccess")}</span>
            <select value={duration} onChange={(e) => setDuration(e.target.value as "h1" | "h24" | "d7")}>
              {(["h1", "h24", "d7"] as const).map((d) => (
                <option key={d} value={d}>{t(d)}</option>
              ))}
            </select>
          </label>
          {error && <p className="error" role="alert">{t(`e_${error}` as "e_none")}</p>}
          <div className="row">
            <button type="button" className="btn" disabled={pending || visits.length === 0} onClick={makeQr}>{t("mkQR")}</button>
          </div>
          <p className="fine">{t("shEnc")}</p>
        </>
      )}

      <h2>{t("whoLooked")}</h2>
      {historyRows.length === 0 ? (
        <p className="hint">{t("nothing")}</p>
      ) : (
        historyRows.map((row) => (
          <div className="item plain" key={row.id}>
            <div>
              <b>{row.title}</b>
              <span>{row.sub}</span>
            </div>
            <span className={`tag ${row.status === "viewed" || row.status === "active" ? "ok" : row.status === "revoked" ? "warn" : ""}`}>
              {t(`st_${row.status}` as "st_active")}
            </span>
          </div>
        ))
      )}

      {toast && <div className="toast">{toast}</div>}
    </AppShell>
  );
}
