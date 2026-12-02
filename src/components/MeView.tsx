"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteAccount, logout } from "@/app/actions";
import { exportPatientData } from "@/app/records-actions";
import { useI18n } from "@/lib/i18n";
import AppShell from "./AppShell";

export default function MeView({ id, name, phone, cnic }: { id: string; name: string; phone: string; cnic: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [toast, setToast] = useState("");
  const [pending, start] = useTransition();

  const leave = (fn: () => Promise<{ ok: boolean }>) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        router.push("/");
        router.refresh();
      }
    });

  const downloadData = () =>
    start(async () => {
      const r = await exportPatientData();
      if (!r.ok) return;
      const blob = new Blob([r.json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ilajkhana-my-data.json";
      a.click();
      URL.revokeObjectURL(url);
      setToast(t("saved"));
      setTimeout(() => setToast(""), 2200);
    });

  const navRows = [
    { href: "/family", title: t("famLink"), sub: t("famSub") },
    { href: "/emergency", title: t("emLink"), sub: t("emSub") },
    { href: "/summary", title: t("sumLink"), sub: t("sumSub") },
    { href: "/privacy", title: t("privT"), sub: t("privSub") },
  ];

  return (
    <AppShell active="account">
      <h1 className="title">{t("meTitle")}</h1>
      <div className="ticket">
        <p className="label">{t("doneId")}</p>
        <p className="id">{id}</p>
        <hr />
        <p className="label">{t("nameLabel")}</p>
        <p className="v" style={{ direction: "inherit" }}>{name}</p>
        <p className="label">{t("phoneLabel")}</p>
        <p className="v">{phone}</p>
        <p className="label">{t("doneCnic")}</p>
        <p className="v">{cnic}</p>
      </div>

      {navRows.map((item) => (
        <Link className="item plain" href={item.href} key={item.href}>
          <div>
            <b>{item.title}</b>
            <span>{item.sub}</span>
          </div>
          <span className="chev">›</span>
        </Link>
      ))}

      <div className="row">
        <button type="button" className="btn ghost" disabled={pending} onClick={downloadData}>{t("dlData")}</button>
        <button type="button" className="btn ghost" disabled={pending} onClick={() => leave(logout)}>{t("logOut")}</button>
        {!confirming && <button type="button" className="link" onClick={() => setConfirming(true)}>{t("deleteAccount")}</button>}
      </div>

      {confirming && (
        <div className="panel">
          <p className="error">{t("deleteWarn")}</p>
          <div className="row">
            <button type="button" className="btn danger" disabled={pending} onClick={() => leave(deleteAccount)}>{t("deleteSure")}</button>
            <button type="button" className="link" onClick={() => setConfirming(false)}>{t("cancel")}</button>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </AppShell>
  );
}
