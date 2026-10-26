"use client";
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { en, ur } from "./messages";

type Lang = "en" | "ur";
type Key = keyof typeof en;
const Ctx = createContext<{ lang: Lang; toggle: () => void; t: (k: Key, v?: Record<string, string | number>) => string } | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>("en");

  useEffect(() => {
    try { if (localStorage.getItem("lang") === "ur") setLang("ur"); } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
    try { localStorage.setItem("lang", lang); } catch {}
  }, [lang]);

  const t = useCallback((k: Key, v: Record<string, string | number> = {}) =>
    Object.entries(v).reduce((s, [n, val]) => s.replace(`{${n}}`, String(val)), (lang === "ur" ? ur : en)[k]), [lang]);

  return <Ctx.Provider value={{ lang, toggle: () => setLang((l) => (l === "en" ? "ur" : "en")), t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useI18n must be used inside I18nProvider");
  return c;
}
