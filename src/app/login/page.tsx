"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import Shell from "@/components/Shell";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import { loginWithCode, requestOtp } from "../actions";

export default function Login() {
  const { t } = useI18n();
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "otp" | "done">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const run = (fn: () => Promise<void>) => { setError(""); start(async () => { try { await fn(); } catch (e) { setError(errorKey(e)); } }); };
  const send = () => run(async () => { const r = await requestOtp(phone); if (!r.ok) return setError(r.error); setCooldown(60); setOtp(""); setStep("otp"); });
  const verify = () => run(async () => { const r = await loginWithCode(phone, otp); if (!r.ok) return setError(r.error); router.push("/visits"); });
  const Err = () => (error ? <p className="error" role="alert">{t(`e_${error}` as "e_network")}</p> : null);

  return (
    <Shell>
      <h1 className="card-title">{t("loginTitle")}</h1>
      {step === "phone" && (<>
        <p className="hint">{t("phoneHint")}</p>
        <label className="field"><span>{t("phoneLabel")}</span>
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="03XX-XXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <Err />
        <div className="row"><button className="btn" disabled={pending || !phone} onClick={send}>{t("sendCode")}</button></div>
      </>)}
      {step === "otp" && (<>
        <p className="hint">{t("otpHint", { phone })}</p>
        <label className="field"><span>{t("otpLabel")}</span>
          <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} /></label>
        <Err />
        <div className="row">
          <button className="btn" disabled={pending || otp.length !== 6} onClick={verify}>{t("verify")}</button>
          <button className="link" disabled={pending || cooldown > 0} onClick={send}>{cooldown > 0 ? t("resendIn", { s: cooldown }) : t("resend")}</button>
          <button className="link" onClick={() => { setError(""); setStep("phone"); }}>{t("changeNumber")}</button>
        </div>
      </>)}
      {step === "done" && <p className="ok">{t("loginDone")}</p>}
      <div className="row"><Link href="/signup" className="link">{t("newHere")}</Link></div>
    </Shell>
  );
}
