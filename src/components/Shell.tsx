"use client";
import Link from "next/link";
import { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

/** Three layers: 1) full-screen photo, 2) translucent blue tint, 3) the card with the sign-in options. */
export default function Shell({ children, hero = false, wide = false }: { children: ReactNode; hero?: boolean; wide?: boolean }) {
  const { t, toggle } = useI18n();
  return (
    <div className="auth">
      <div className="auth-photo" aria-hidden="true" />
      <div className="auth-tint" aria-hidden="true" />
      <header className="auth-top">
        <Link href="/" className="brand">{t("brand")}</Link>
        <button type="button" className="lang" onClick={toggle}>{t("langToggle")}</button>
      </header>
      <div className={wide ? "auth-body wide" : "auth-body"}>
        {hero && (
          <section className="auth-hero">
            <h1>{t("heroTitle")}</h1>
            <p>{t("heroBody")}</p>
          </section>
        )}
        <main className={wide ? "card wide" : "card"}>{children}</main>
      </div>
      <Link href="/" className="logo-badge" aria-label={t("brand")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={256} height={256} />
      </Link>
    </div>
  );
}
