"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import Shell from "@/components/Shell";
import { DEMO, DEMO_ENABLED } from "@/lib/demo";
import { isDevTrial, TEST_OTP, TEST_PHONE } from "@/lib/dev-test";
import { errorKey } from "@/lib/client-error";
import { useI18n } from "@/lib/i18n";
import { createIdentity, requestOtp, verifyOtp } from "../actions";

type Step = "phone" | "otp" | "cnic" | "name" | "consent" | "done";
const ORDER: Step[] = ["phone", "otp", "cnic", "name", "consent"];

export default function Signup() {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState(isDevTrial ? TEST_PHONE : "");
  const [otp, setOtp] = useState("");
  const [cnic, setCnic] = useState("");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [result, setResult] = useState<{ id: string; mask: string } | null>(null);
  const [pending, start] = useTransition();
  const [preview, setPreview] = useState(false);

  // Test mode only: /signup?demo=1 fills the form, /signup?preview=done shows the success screen.
  useEffect(() => {
    if (!DEMO_ENABLED) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("demo") === "1") { setPhone(DEMO.phone); setCnic(DEMO.cnic); setName(DEMO.name); }
    if (q.get("preview") === "done") { setResult({ id: DEMO.sampleId, mask: DEMO.sampleMask }); setPreview(true); setStep("done"); }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const run = (fn: () => Promise<void>) => { setError(""); start(async () => { try { await fn(); } catch (e) { setError(errorKey(e)); } }); };
  const fail = (e: string) => setError(e);

  const sendCode = () => run(async () => {
    const r = await requestOtp(phone);
    if (!r.ok) return fail(r.error);
    setCooldown(60); setOtp(""); setStep("otp");
  });
  const verify = () => run(async () => {
    const r = await verifyOtp(phone, otp);
    if (!r.ok) return fail(r.error);
    setToken(r.token); setStep("cnic");
  });
  const create = () => run(async () => {
    const r = await createIdentity({ token, cnic, fullName: name });
    if (!r.ok) return fail(r.error);
    setResult({ id: r.ilajkhanaId, mask: r.cnicMask }); setStep("done");
  });

  const idx = ORDER.indexOf(step);
  const back = idx > 0 ? () => { setError(""); setStep(ORDER[idx - 1]); } : undefined;
  const Err = () => (error ? <p className="error" role="alert">{t(`e_${error}` as "e_network")}</p> : null);

  if (step === "done" && result) {
    return (
      <Shell>
        <h1>{t("doneTitle")}</h1>
        <div className="ticket">
          <p className="label">{t("doneId")}</p>
          <p className="id">{result.id}</p>
          <hr />
          <p className="label">{t("doneCnic")}</p>
          <p className="mask">{result.mask}</p>
        </div>
        <p className="hint">{t("doneNote")}</p>
        {preview && <p className="fine">Demo preview only. This is not a real ID.</p>}
        <Link href="/visits" className="btn">{t("next")}</Link>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="progress" role="progressbar" aria-valuemin={1} aria-valuemax={ORDER.length} aria-valuenow={idx + 1}>
        <i style={{ width: `${((idx + 1) / ORDER.length) * 100}%` }} />
      </div>
      <p className="step-count">{t("stepOf", { n: idx + 1, total: ORDER.length })}</p>

      {step === "phone" && (<>
        <h1>{t("phoneTitle")}</h1><p className="hint">{t("phoneHint")}</p>
        {isDevTrial && <p className="hint">{t("devPhoneHint", { phone: TEST_PHONE, otp: TEST_OTP })}</p>}
        <label className="field"><span>{t("phoneLabel")}</span>
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="03XX-XXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <Err />
        <div className="row">
          <button className="btn" disabled={pending || !phone} onClick={sendCode}>{t("sendCode")}</button>
          {isDevTrial && phone !== TEST_PHONE && <button className="link" type="button" onClick={() => setPhone(TEST_PHONE)}>{t("useTestPhone")}</button>}
        </div>
      </>)}

      {step === "otp" && (<>
        <h1>{t("otpTitle")}</h1><p className="hint">{t("otpHint", { phone })}</p>
        {isDevTrial && <p className="hint">{t("devOtpHint", { otp: TEST_OTP })}</p>}
        <label className="field"><span>{t("otpLabel")}</span>
          <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} /></label>
        <Err />
        <div className="row">
          <button className="btn" disabled={pending || otp.length !== 6} onClick={verify}>{t("verify")}</button>
          <button className="link" disabled={pending || cooldown > 0} onClick={sendCode}>{cooldown > 0 ? t("resendIn", { s: cooldown }) : t("resend")}</button>
          <button className="link" onClick={() => { setError(""); setStep("phone"); }}>{t("changeNumber")}</button>
        </div>
      </>)}

      {step === "cnic" && (<>
        <h1>{t("cnicTitle")}</h1><p className="hint">{t("cnicHint")}</p>
        <label className="field"><span>{t("cnicLabel")}</span>
          <input type="text" inputMode="numeric" autoComplete="off" placeholder="XXXXX-XXXXXXX-X" maxLength={15} value={cnic} onChange={(e) => setCnic(e.target.value)} /></label>
        <Err />
        <div className="row"><button className="btn" disabled={cnic.replace(/\D/g, "").length !== 13} onClick={() => setStep("name")}>{t("next")}</button></div>
      </>)}

      {step === "name" && (<>
        <h1>{t("nameTitle")}</h1><p className="hint">{t("nameHint")}</p>
        <label className="field"><span>{t("nameLabel")}</span>
          <input className="name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <Err />
        <div className="row"><button className="btn" disabled={name.trim().length < 2} onClick={() => setStep("consent")}>{t("next")}</button></div>
      </>)}

      {step === "consent" && (<>
        <h1>{t("consentTitle")}</h1><p className="hint">{t("consentBody")}</p>
        <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{t("consentCheck")}</span></label>
        <Err />
        <div className="row"><button className="btn" disabled={pending || !agree} onClick={create}>{t("create")}</button></div>
      </>)}

      {back && <div className="row"><button className="link" onClick={back}>{t("back")}</button></div>}
    </Shell>
  );
}
