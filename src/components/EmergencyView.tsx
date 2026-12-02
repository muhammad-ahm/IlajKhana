"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateEmergencyCard } from "@/app/records-actions";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import type { EmergencyCard } from "@/lib/records-store";
import { BLOOD_GROUPS } from "@/lib/records-validation";
import AppShell from "./AppShell";
import QrGrid from "./QrGrid";

export default function EmergencyView({
  patientName,
  card,
}: {
  patientName: string;
  card: EmergencyCard;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [bloodGroup, setBloodGroup] = useState(card.bloodGroup);
  const [allergies, setAllergies] = useState<string[]>(card.allergies);
  const [newAllergy, setNewAllergy] = useState("");
  const [currentMeds, setCurrentMeds] = useState(card.currentMeds);
  const [contactName, setContactName] = useState(card.contactName);
  const [contactPhone, setContactPhone] = useState(card.contactPhone);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pending, start] = useTransition();

  const startEdit = () => {
    setBloodGroup(card.bloodGroup);
    setAllergies(card.allergies);
    setNewAllergy("");
    setCurrentMeds(card.currentMeds);
    setContactName(card.contactName);
    setContactPhone(card.contactPhone);
    setError("");
    setEditing(true);
  };

  const addAllergy = () => {
    const val = newAllergy.trim();
    if (val) setAllergies((prev) => [...prev, val]);
    setNewAllergy("");
  };

  const removeAllergy = (idx: number) => setAllergies((prev) => prev.filter((_, i) => i !== idx));

  const save = () =>
    start(async () => {
      setError("");
      try {
        const r = await updateEmergencyCard({ bloodGroup, allergies, currentMeds, contactName, contactPhone });
        if (!r.ok) return setError(r.error);
        setEditing(false);
        setToast(t("saved"));
        setTimeout(() => setToast(""), 2200);
        router.refresh();
      } catch (e) {
        setError(errorKey(e));
      }
    });

  const saveToPhone = () => {
    const note = [
      `Blood: ${card.bloodGroup || "-"}`,
      `Allergies: ${card.allergies.join(", ") || "None"}`,
      `Meds: ${card.currentMeds || "None"}`,
      `Emergency contact: ${card.contactName || ""} ${card.contactPhone || ""}`.trim(),
    ].join(" | ");
    const vcf = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `FN:${patientName} (IlajKhana ICE)`,
      card.contactPhone ? `TEL;TYPE=CELL:${card.contactPhone}` : "",
      `NOTE:${note}`,
      "END:VCARD",
    ]
      .filter(Boolean)
      .join("\n");
    const blob = new Blob([vcf], { type: "text/vcard" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ilajkhana-emergency.vcf";
    a.click();
    URL.revokeObjectURL(url);
    setToast(t("saved"));
    setTimeout(() => setToast(""), 2200);
  };

  const noneSpan = <span style={{ color: "var(--slate)" }}>{t("none")}</span>;

  return (
    <AppShell active="account">
      <p><Link href="/me" className="link">{t("backAcc")}</Link></p>
      <h1 className="title">{t("emT")}</h1>
      <p className="hint">{t("emH")}</p>

      {editing ? (
        <>
          <label className="field">
            <span>{t("blood")}</span>
            <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
              {BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </label>

          <div className="field">
            <span>{t("allergies")}</span>
            <div className="chips">
              {allergies.map((a, idx) => (
                <button type="button" key={`${idx}-${a}`} onClick={() => removeAllergy(idx)}>{a} ✕</button>
              ))}
            </div>
            <div className="row inline">
              <input
                type="text"
                value={newAllergy}
                style={{ flex: "1 1 10rem" }}
                aria-label={t("addAllergy")}
                placeholder={t("addAllergy")}
                onChange={(e) => setNewAllergy(e.target.value)}
              />
              <button type="button" className="btn ghost" onClick={addAllergy}>{t("addAllergy")}</button>
            </div>
          </div>

          <label className="field">
            <span>{t("emMeds")}</span>
            <input type="text" maxLength={500} value={currentMeds} onChange={(e) => setCurrentMeds(e.target.value)} />
          </label>

          <label className="field">
            <span>{t("emContact")}</span>
            <input type="text" className="name" maxLength={100} value={contactName} onChange={(e) => setContactName(e.target.value)} />
          </label>

          <label className="field">
            <span>{t("emPhone")}</span>
            <input type="tel" maxLength={30} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
          </label>

          {error && <p className="error" role="alert">{t(`e_${error}` as "e_save_failed")}</p>}

          <div className="row">
            <button type="button" className="btn" disabled={pending} onClick={save}>{t("save")}</button>
            <button type="button" className="link" onClick={() => setEditing(false)}>{t("cancel")}</button>
          </div>
        </>
      ) : (
        <>
          <div className="ticket" style={{ borderColor: "var(--err)" }}>
            <p className="label">{t("brand")}</p>
            <p className="id" style={{ fontSize: "1.6rem" }}>{patientName}</p>
            <hr />
            <p className="label">{t("blood")}</p>
            <p className="v" style={{ fontSize: "2rem", fontWeight: 700, color: "var(--err)" }}>{card.bloodGroup || "-"}</p>
            <p className="label">{t("allergies")}</p>
            <p>
              {card.allergies.length > 0
                ? card.allergies.map((a, idx) => (
                    <span className="tag warn" key={idx} style={{ marginInlineEnd: ".35rem" }}>{a}</span>
                  ))
                : noneSpan}
            </p>
            <p className="label" style={{ marginTop: ".8rem" }}>{t("emMeds")}</p>
            <p className="v" style={{ direction: "inherit" }}>{card.currentMeds || noneSpan}</p>
            <p className="label">{t("emContact")}</p>
            <p className="v" style={{ direction: "inherit" }}>
              {card.contactName || noneSpan}{card.contactPhone ? ` · ${card.contactPhone}` : ""}
            </p>
            <QrGrid seedKey={`ice-${patientName}-${card.bloodGroup}`} />
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={saveToPhone}>{t("toPhone")}</button>
            <button type="button" className="btn ghost" onClick={startEdit}>{t("editD")}</button>
          </div>
        </>
      )}

      {toast && <div className="toast">{toast}</div>}
    </AppShell>
  );
}
