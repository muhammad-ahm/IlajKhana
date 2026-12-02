"use client";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import AppShell from "./AppShell";

const KEYS = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"] as const;

export default function PrivacyView({ signedIn }: { signedIn: boolean }) {
  const { t } = useI18n();
  return (
    <AppShell active={signedIn ? "account" : undefined}>
      <p><Link href={signedIn ? "/me" : "/"} className="link">{signedIn ? t("backAcc") : t("back")}</Link></p>
      <h1 className="title">{t("privT")}</h1>
      {KEYS.map((k) => (
        <div className="item plain" key={k}>
          <div><span style={{ color: "var(--navy)" }}>{t(k)}</span></div>
          <span className="ok">✓</span>
        </div>
      ))}
      <p className="fine">{t("disclaimer")}</p>
    </AppShell>
  );
}
