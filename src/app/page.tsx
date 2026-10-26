"use client";
import Link from "next/link";
import Shell from "@/components/Shell";
import { DEMO_ENABLED } from "@/lib/demo";
import { useI18n } from "@/lib/i18n";

export default function Welcome() {
  const { t } = useI18n();
  return (
    <Shell hero>
      <h2 className="card-title">{t("welcomeTitle")}</h2>
      <p className="hint">{t("welcomeHint")}</p>
      <div className="row">
        <Link href="/signup" className="btn">{t("getStarted")}</Link>
        <Link href="/login" className="btn ghost">{t("logIn")}</Link>
      </div>
      <p className="divider"><span>{t("orContinue")}</span></p>
      {/* Other access methods. Not wired yet: any of them must still end at the CNIC step. */}
      <div className="alt">
        <button type="button" className="btn ghost" disabled>{t("google")} <small>{t("soon")}</small></button>
        <button type="button" className="btn ghost" disabled>{t("emailLink")} <small>{t("soon")}</small></button>
      </div>
      <p className="fine">{t("promiseBody")}</p>
      {DEMO_ENABLED && <p className="fine"><Link href="/demo" className="link">Try the demo (test mode)</Link></p>}
    </Shell>
  );
}
