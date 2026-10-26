"use client";
import Link from "next/link";
import Shell from "@/components/Shell";
import { useI18n } from "@/lib/i18n";

export default function Welcome() {
  const { t } = useI18n();
  return (
    <Shell>
      <h1>{t("heroTitle")}</h1>
      <p className="lead">{t("heroBody")}</p>
      <div className="row">
        <Link href="/signup" className="btn">{t("getStarted")}</Link>
        <Link href="/login" className="btn ghost">{t("logIn")}</Link>
      </div>
      <h2>{t("howTitle")}</h2>
      <ol className="steps">
        <li>{t("how1")}</li>
        <li>{t("how2")}</li>
        <li>{t("how3")}</li>
      </ol>
      <section className="promise">
        <h2>{t("promiseTitle")}</h2>
        <p>{t("promiseBody")}</p>
      </section>
    </Shell>
  );
}
