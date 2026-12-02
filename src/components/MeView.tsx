"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteAccount, logout } from "@/app/actions";
import { useI18n } from "@/lib/i18n";
import AppShell from "./AppShell";

export default function MeView({ id, name, phone, cnic }: { id: string; name: string; phone: string; cnic: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const leave = (fn: () => Promise<{ ok: boolean }>) => start(async () => { const r = await fn(); if (r.ok) { router.push("/"); router.refresh(); } });

  return (
    <AppShell active="account">
      <h1 className="card-title">{t("meTitle")}</h1>
      <div className="ticket">
        <p className="label">{t("doneId")}</p>
        <p className="id">{id}</p>
        <hr />
        <p className="label">{t("nameLabel")}</p>
        <p className="val">{name}</p>
        <p className="label">{t("phoneLabel")}</p>
        <p className="mask">{phone}</p>
        <p className="label">{t("doneCnic")}</p>
        <p className="mask">{cnic}</p>
      </div>
      <div className="row">
        <Link href="/visits" className="btn">{t("navVisits")}</Link>
        <button className="btn ghost" disabled={pending} onClick={() => leave(logout)}>{t("logOut")}</button>
        {!confirming && <button className="link" onClick={() => setConfirming(true)}>{t("deleteAccount")}</button>}
      </div>
      {confirming && (
        <div className="promise">
          <p className="error">{t("deleteWarn")}</p>
          <div className="row">
            <button className="btn" disabled={pending} onClick={() => leave(deleteAccount)}>{t("deleteSure")}</button>
            <button className="link" onClick={() => setConfirming(false)}>{t("cancel")}</button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
