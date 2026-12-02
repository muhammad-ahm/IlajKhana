"use client";
import Link from "next/link";
import { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

export type AppNav = "visits" | "timeline" | "reminders" | "share" | "account";

/** Layout for signed-in pages (or read-only doctor view when doctorMode=true). */
export default function AppShell({
  children,
  active,
  doctorMode = false,
}: {
  children: ReactNode;
  active?: AppNav;
  doctorMode?: boolean;
}) {
  const { t, toggle } = useI18n();
  return (
    <div className="app">
      <header className="app-top">
        <Link href={doctorMode ? "#" : "/visits"} className="app-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={32} height={32} />
          <span>{t("brand")}</span>
        </Link>
        {doctorMode ? (
          <span className="tag ok">{t("docTitle")}</span>
        ) : (
          <nav className="app-nav">
            <Link href="/visits" aria-current={active === "visits" ? "page" : undefined}>{t("navVisits")}</Link>
            <Link href="/timeline" aria-current={active === "timeline" ? "page" : undefined}>{t("navTimeline")}</Link>
            <Link href="/reminders" aria-current={active === "reminders" ? "page" : undefined}>{t("navReminders")}</Link>
            <Link href="/share" aria-current={active === "share" ? "page" : undefined}>{t("navShare")}</Link>
            <Link href="/me" aria-current={active === "account" ? "page" : undefined}>{t("navAccount")}</Link>
          </nav>
        )}
        <button type="button" className="lang" onClick={toggle}>{t("langToggle")}</button>
      </header>
      <main className="app-main">{children}</main>
      <footer className="app-foot noprint">
        {!doctorMode && <><Link href="/privacy">{t("privT")}</Link> · </>}
        {t("disclaimer")}
      </footer>
    </div>
  );
}
