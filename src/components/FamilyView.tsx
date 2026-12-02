"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addFamilyMember, deleteFamilyMember, switchFamilyProfile } from "@/app/records-actions";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import type { FamilyProfile } from "@/lib/records-store";
import { RELATIONS } from "@/lib/records-validation";
import AppShell from "./AppShell";

export default function FamilyView({
  profiles,
  visitCounts,
}: {
  profiles: FamilyProfile[];
  visitCounts: Record<string, number>;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState<(typeof RELATIONS)[number]>("mother");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pending, start] = useTransition();

  const switchTo = (id: string) =>
    start(async () => {
      await switchFamilyProfile(id);
      router.refresh();
    });

  const remove = (id: string) =>
    start(async () => {
      await deleteFamilyMember(id);
      router.refresh();
    });

  const saveMember = () =>
    start(async () => {
      setError("");
      if (name.trim().length < 2) return setError("req");
      try {
        const r = await addFamilyMember({ name: name.trim(), relation });
        if (!r.ok) return setError(r.error);
        setName("");
        setAdding(false);
        setToast(t("saved"));
        setTimeout(() => setToast(""), 2200);
        router.refresh();
      } catch (e) {
        setError(errorKey(e));
      }
    });

  return (
    <AppShell active="account">
      <p><Link href="/me" className="link">{t("backAcc")}</Link></p>
      <h1 className="title">{t("famT")}</h1>
      <p className="hint">{t("famH")}</p>

      {profiles.map((p) => {
        const countKey = p.relation === "me" ? "me" : p.id;
        const count = visitCounts[countKey] ?? 0;
        return (
          <div className="item plain" key={p.id}>
            <div>
              <b>{p.name}{p.relation === "me" ? ` ${t("you")}` : ""}</b>
              <span>{t(`rel_${p.relation}` as "rel_me")} · {t("nVisits", { n: count })}</span>
            </div>
            {p.isActive ? (
              <span className="tag ok">{t("active")}</span>
            ) : (
              <div style={{ display: "flex", gap: ".5rem", alignItems: "center" }}>
                <button type="button" className="link" disabled={pending} onClick={() => switchTo(p.id)}>
                  {t("setActive")}
                </button>
                {p.relation !== "me" && (
                  <button type="button" className="x" disabled={pending} aria-label={t("rm")} onClick={() => remove(p.id)}>✕</button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {adding ? (
        <div className="panel">
          <label className="field">
            <span>{t("famName")}</span>
            <input type="text" className="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>{t("famRel")}</span>
            <select value={relation} onChange={(e) => setRelation(e.target.value as (typeof RELATIONS)[number])}>
              {RELATIONS.map((rel) => (
                <option key={rel} value={rel}>{t(`rel_${rel}` as "rel_mother")}</option>
              ))}
            </select>
          </label>
          {error && <p className="error" role="alert">{t(`e_${error}` as "e_req")}</p>}
          <div className="row">
            <button type="button" className="btn" disabled={pending} onClick={saveMember}>{t("save")}</button>
            <button type="button" className="link" onClick={() => { setAdding(false); setError(""); }}>{t("cancel")}</button>
          </div>
        </div>
      ) : (
        <div className="row">
          <button type="button" className="btn ghost" onClick={() => { setAdding(true); setError(""); }}>{t("famAdd")}</button>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </AppShell>
  );
}
