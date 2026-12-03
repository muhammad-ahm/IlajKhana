"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { createReminder, deleteReminderItem, toggleReminderChannel, toggleReminderItem } from "@/app/records-actions";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import type { ReminderChannels, ReminderItem, ReminderKind } from "@/lib/records-store";
import { todayIso } from "@/lib/visit-helpers";
import AppShell from "./AppShell";
import { formatDate } from "./VisitsView";

export default function RemindersView({
  initialReminders,
  initialChannels,
}: {
  initialReminders: ReminderItem[];
  initialChannels: ReminderChannels;
}) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const today = todayIso();

  const [channels, setChannels] = useState(initialChannels);
  const [reminders, setReminders] = useState(initialReminders);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [kind, setKind] = useState<ReminderKind>("med");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pending, start] = useTransition();

  // Keep client state aligned when Server Component props refresh after mutations.
  useEffect(() => {
    setChannels(initialChannels);
  }, [initialChannels]);
  useEffect(() => {
    setReminders(initialReminders);
  }, [initialReminders]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  const sorted = useMemo(() => {
    const dk = (r: ReminderItem) => (/^\d{4}-\d{2}-\d{2}/.test(r.when) ? r.when.slice(0, 10) : today);
    return [...reminders].sort((a, b) => Number(b.enabled) - Number(a.enabled) || dk(a).localeCompare(dk(b)));
  }, [reminders, today]);

  const formatWhen = (when: string) => {
    if (/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(when)) {
      return formatDate(when.slice(0, 10), lang) + when.slice(10).replace(" ", ", ");
    }
    return when;
  };

  const soonTag = (r: ReminderItem) => {
    if (!r.enabled || !/^\d{4}-\d{2}-\d{2}/.test(r.when)) return null;
    const d = Math.round((new Date(`${r.when.slice(0, 10)}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 864e5);
    if (d === 0) return <span className="tag ok">{t("dueToday")}</span>;
    if (d > 0 && d <= 7) return <span className="tag">{t("dueSoon")}</span>;
    return null;
  };

  const toggleChan = (ch: keyof ReminderChannels) => {
    const next = !channels[ch];
    setChannels((prev) => ({ ...prev, [ch]: next }));
    start(async () => {
      const r = await toggleReminderChannel(ch, next);
      if (!r.ok) setChannels((prev) => ({ ...prev, [ch]: !next }));
      router.refresh();
    });
  };

  const toggleItem = (id: string, enabled: boolean) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, enabled } : r)));
    start(async () => {
      const r = await toggleReminderItem(id, enabled);
      if (!r.ok) setReminders((prev) => prev.map((item) => (item.id === id ? { ...item, enabled: !enabled } : item)));
      router.refresh();
    });
  };

  const removeItem = (id: string) => {
    const prevList = reminders;
    setReminders((prev) => prev.filter((r) => r.id !== id));
    start(async () => {
      const r = await deleteReminderItem(id);
      if (!r.ok) setReminders(prevList);
      router.refresh();
    });
  };

  const saveNew = () => start(async () => {
    setError("");
    if (title.trim().length < 2) return setError("req");
    try {
      const r = await createReminder({ title: title.trim(), date, time, kind });
      if (!r.ok) return setError(r.error);
      setTitle("");
      setTime("");
      setAdding(false);
      showToast(t("saved"));
      router.refresh();
    } catch (e) {
      setError(errorKey(e));
    }
  });

  return (
    <AppShell active="reminders">
      <h1 className="title">{t("remTitle")}</h1>
      <p className="hint" style={{ margin: 0 }}>{t("chans")}</p>
      <div className="chips">
        {(["wa", "sms", "email"] as const).map((c) => (
          <button
            key={c}
            type="button"
            className={channels[c] ? "on" : undefined}
            onClick={() => toggleChan(c)}
          >
            {t(c)}
          </button>
        ))}
      </div>

      {sorted.length === 0 ? (
        <p className="hint">{t("remEmpty")}</p>
      ) : (
        sorted.map((r) => (
          <div className="item plain" key={r.id}>
            <div>
              <b>{r.title}</b>
              <span>
                {formatWhen(r.when)} · {t(`k_${r.kind}2` as "k_med2")} {soonTag(r)}
              </span>
            </div>
            <div style={{ display: "flex", gap: ".6rem", alignItems: "center" }}>
              <label className="sw">
                <input
                  type="checkbox"
                  checked={r.enabled}
                  onChange={(e) => toggleItem(r.id, e.target.checked)}
                />
                <i />
              </label>
              <button type="button" className="x" aria-label={t("rm")} onClick={() => removeItem(r.id)}>✕</button>
            </div>
          </div>
        ))
      )}

      {adding ? (
        <div className="panel">
          <label className="field">
            <span>{t("remName")}</span>
            <input type="text" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>{t("remWhen")}</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>{t("remTime")}</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <label className="field">
            <span>{t("remKind")}</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as ReminderKind)}>
              {(["med", "test", "report", "visit"] as const).map((k) => (
                <option key={k} value={k}>{t(`k_${k}2` as "k_med2")}</option>
              ))}
            </select>
          </label>
          {error && <p className="error" role="alert">{t(`e_${error}` as "e_req")}</p>}
          <div className="row">
            <button type="button" className="btn" disabled={pending} onClick={saveNew}>{t("save")}</button>
            <button type="button" className="link" onClick={() => { setAdding(false); setError(""); }}>{t("cancel")}</button>
          </div>
        </div>
      ) : (
        <div className="row">
          <button type="button" className="btn ghost" onClick={() => { setAdding(true); setError(""); }}>{t("remAdd")}</button>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </AppShell>
  );
}
