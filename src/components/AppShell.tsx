"use client";
import Link from "next/link";
import { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

/** Layout for signed-in pages: plain cream page, simple header, easy-to-read content. */
export default function AppShell({ children, active }: { children: ReactNode; active?: "visits" | "account" }) {
  const { t, toggle } = useI18n();
  return (
    <div className="app">
      <header className="app-top">
        <Link href="/visits" className="app-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={32} height={32} />
          <span>{t("brand")}</span>
        </Link>
        <nav className="app-nav">
          <Link href="/visits" aria-current={active === "visits" ? "page" : undefined}>{t("navVisits")}</Link>
          <Link href="/me" aria-current={active === "account" ? "page" : undefined}>{t("navAccount")}</Link>
        </nav>
        <button type="button" className="lang" onClick={toggle}>{t("langToggle")}</button>
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}
