"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { ReminderItem } from "@/lib/records-store";
import { medicineEndDate, todayIso } from "@/lib/visit-helpers";
import type { ClientVisit } from "@/lib/visit-store";
import AppShell from "./AppShell";
import { formatDate } from "./VisitsView";

export default function TimelineView({
  visits,
  reminders,
  activeProfile,
}: {
  visits: ClientVisit[];
  reminders: ReminderItem[];
  activeProfile?: { name: string; isSelf: boolean };
}) {
  const { t, lang } = useI18n();
  const today = todayIso();
  const loc = lang === "ur" ? "ur-PK-u-nu-latn" : "en-GB";

  const [query, setQuery] = useState("");
  const [chip, setChip] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [clinicFilter, setClinicFilter] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("");
  const [medFilter, setMedFilter] = useState("");
  const [condFilter, setCondFilter] = useState("");

  const profileLabel = activeProfile ? `${activeProfile.name}${activeProfile.isSelf ? ` ${t("you")}` : ""}` : "";

  const currentMeds = useMemo(
    () =>
      visits
        .flatMap((v) =>
          v.medicines
            .map((med) => ({ med, end: medicineEndDate(v.visitDate, med) }))
            .filter((o): o is { med: string; end: string } => Boolean(o.end && o.end >= today)),
        )
        .sort((a, b) => a.end.localeCompare(b.end)),
    [today, visits],
  );

  const recentTests = useMemo(
    () =>
      visits
        .flatMap((v) => v.tests.map((test) => ({ visitDate: v.visitDate, test })))
        .sort((a, b) => (b.test.plannedDate || b.visitDate).localeCompare(a.test.plannedDate || a.visitDate))
        .slice(0, 3),
    [visits],
  );

  const upcomingFollowUps = useMemo(() => {
    const fromVisits = visits
      .filter((v) => v.followUpDate && v.followUpDate >= today)
      .map((v) => ({ date: v.followUpDate!, label: `${v.doctor} · ${v.clinic}` }));
    const fromReminders = reminders
      .filter((r) => r.enabled && r.kind === "visit" && /^\d{4}-\d{2}-\d{2}/.test(r.when) && r.when.slice(0, 10) >= today)
      .filter((r) => !visits.some((v) => v.followUpDate === r.when.slice(0, 10)))
      .map((r) => ({ date: r.when.slice(0, 10), label: r.title }));
    return [...fromVisits, ...fromReminders].sort((a, b) => a.date.localeCompare(b.date));
  }, [reminders, today, visits]);

  const years = useMemo(
    () => [...new Set(visits.map((v) => v.visitDate.slice(0, 4)))].sort().reverse().map((y) => `y${y}`),
    [visits],
  );
  const clinicOptions = useMemo(() => [...new Set(visits.map((v) => v.clinic))].sort(), [visits]);
  const doctorOptions = useMemo(() => [...new Set(visits.map((v) => v.doctor))].sort(), [visits]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hasSub = (haystack: string, needle: string) => !needle.trim() || haystack.toLowerCase().includes(needle.trim().toLowerCase());
    return visits
      .filter((v) => {
        if (chip === "test" && v.tests.length === 0) return false;
        if (chip === "med" && v.medicines.length === 0) return false;
        if (chip.startsWith("y") && v.visitDate.slice(0, 4) !== chip.slice(1)) return false;
        if (fromDate && v.visitDate < fromDate) return false;
        if (toDate && v.visitDate > toDate) return false;
        if (clinicFilter && v.clinic !== clinicFilter) return false;
        if (doctorFilter && v.doctor !== doctorFilter) return false;
        if (medFilter.trim() && !v.medicines.some((m) => hasSub(m, medFilter))) return false;
        if (condFilter.trim() && !hasSub(v.diagnosis, condFilter) && !hasSub(v.symptoms, condFilter)) return false;
        if (q) {
          const blob = [v.clinic, v.doctor, v.symptoms, v.diagnosis, v.notes, ...v.medicines, ...v.tests.map((r) => r.name)]
            .join(" ")
            .toLowerCase();
          if (!blob.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  }, [chip, clinicFilter, condFilter, doctorFilter, fromDate, medFilter, query, toDate, visits]);

  const groupedMonths = useMemo(() => {
    const groups: Array<{ key: string; title: string; items: ClientVisit[] }> = [];
    for (const v of filtered) {
      const ym = v.visitDate.slice(0, 7);
      let grp = groups[groups.length - 1];
      if (!grp || grp.key !== ym) {
        const title = new Date(`${ym}-01T00:00:00`).toLocaleDateString(loc, { month: "long", year: "numeric" });
        grp = { key: ym, title, items: [] };
        groups.push(grp);
      }
      grp.items.push(v);
    }
    return groups;
  }, [filtered, loc]);

  const clearFilters = () => {
    setFromDate("");
    setToDate("");
    setClinicFilter("");
    setDoctorFilter("");
    setMedFilter("");
    setCondFilter("");
  };

  return (
    <AppShell active="timeline">
      <h1 className="title">{t("tlTitle")}</h1>
      {profileLabel && (
        <p className="hint"><Link href="/family">{t("viewing", { n: profileLabel })}</Link></p>
      )}

      <div className="sum">
        <div className="panel">
          <h3>{t("curMeds")}</h3>
          {currentMeds.length === 0 ? (
            <small>{t("nothing")}</small>
          ) : (
            currentMeds.map((c, idx) => (
              <div style={{ margin: ".35rem 0" }} key={`${idx}-${c.med}`}>
                <b>{c.med}</b><br />
                <small>{t("until", { d: formatDate(c.end, lang) })}</small>
              </div>
            ))
          )}
        </div>

        <div className="panel">
          <h3>{t("recTests")}</h3>
          {recentTests.length === 0 ? (
            <small>{t("nothing")}</small>
          ) : (
            recentTests.map((o) => (
              <div style={{ margin: ".35rem 0" }} key={o.test.id}>
                <b>{o.test.name}</b><br />
                <small>
                  {o.test.reportName
                    ? t("repAdded")
                    : o.test.plannedDate && o.test.plannedDate >= today
                      ? t("planned", { d: formatDate(o.test.plannedDate, lang) })
                      : t("noRep")}
                </small>
              </div>
            ))
          )}
        </div>

        <div className="panel">
          <h3>{t("upFollow")}</h3>
          {upcomingFollowUps.length === 0 ? (
            <small>{t("nothing")}</small>
          ) : (
            upcomingFollowUps.map((f, idx) => (
              <div style={{ margin: ".35rem 0" }} key={`${idx}-${f.date}`}>
                <b>{f.label}</b><br />
                <small>{formatDate(f.date, lang)}</small>
              </div>
            ))
          )}
        </div>
      </div>

      <input
        type="search"
        value={query}
        placeholder={t("search")}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="chips">
        {["all", "test", "med", ...years].map((c) => (
          <button
            key={c}
            type="button"
            className={c === chip ? "on" : undefined}
            onClick={() => setChip(c)}
          >
            {c.startsWith("y") ? c.slice(1) : t(`k_${c}` as "k_all")}
          </button>
        ))}
        <button
          type="button"
          className={filtersOpen ? "on" : undefined}
          onClick={() => setFiltersOpen((o) => !o)}
        >
          {t("filters")}
        </button>
      </div>

      {filtersOpen && (
        <div className="panel">
          <div className="two">
            <label className="field">
              <span>{t("fFrom")}</span>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </label>
            <label className="field">
              <span>{t("fTo")}</span>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </label>
          </div>
          <label className="field">
            <span>{t("fClinicF")}</span>
            <select value={clinicFilter} onChange={(e) => setClinicFilter(e.target.value)}>
              <option value="">{t("anyOpt")}</option>
              {clinicOptions.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{t("fDoctorF")}</span>
            <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)}>
              <option value="">{t("anyOpt")}</option>
              {doctorOptions.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{t("fMedF")}</span>
            <input type="text" value={medFilter} onChange={(e) => setMedFilter(e.target.value)} />
          </label>
          <label className="field">
            <span>{t("fCondF")}</span>
            <input type="text" value={condFilter} onChange={(e) => setCondFilter(e.target.value)} />
          </label>
          <button type="button" className="link" onClick={clearFilters}>{t("clearF")}</button>
        </div>
      )}

      {groupedMonths.length === 0 ? (
        <p className="hint">{t("noRes")}</p>
      ) : (
        <div className="tl">
          {groupedMonths.map((grp) => (
            <div key={grp.key}>
              <h3>{grp.title}</h3>
              {grp.items.map((v) => (
                <Link className="item plain" href={`/visits/${v.id}`} key={v.id}>
                  <div>
                    <b>{v.clinic}</b>
                    <span>{v.doctor} · {formatDate(v.visitDate, lang)}</span>
                    {v.diagnosis && <span>{v.diagnosis}</span>}
                    <div style={{ marginTop: ".25rem" }}>
                      {v.medicines.slice(0, 2).map((m, i) => (
                        <span className="tag" key={i} style={{ marginInlineEnd: ".3rem" }}>{m}</span>
                      ))}
                      {v.tests.map((r) =>
                        r.reportName ? (
                          <span className="tag ok" key={r.id} style={{ marginInlineEnd: ".3rem" }}>{t("repAdded")}</span>
                        ) : r.plannedDate && r.plannedDate >= today ? (
                          <span className="tag warn" key={r.id} style={{ marginInlineEnd: ".3rem" }}>
                            {t("due", { d: formatDate(r.plannedDate, lang) })}
                          </span>
                        ) : (
                          <span className="tag" key={r.id} style={{ marginInlineEnd: ".3rem" }}>{r.name}</span>
                        ),
                      )}
                    </div>
                  </div>
                  <span className="chev">›</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
