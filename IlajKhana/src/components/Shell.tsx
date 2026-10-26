"use client";
import Link from "next/link";
import { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

export default function Shell({ children }: { children: ReactNode }) {
  const { t, toggle } = useI18n();
  return (
    <div className="shell">
      <header className="top">
        <Link href="/" className="brand">{t("brand")}</Link>
        <button type="button" className="lang" onClick={toggle} lang={t("langToggle") === "English" ? "en" : "ur"}>{t("langToggle")}</button>
      </header>
      <main>{children}</main>
    </div>
  );
}
