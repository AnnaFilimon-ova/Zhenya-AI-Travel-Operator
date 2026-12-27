import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DICTS, type Lang } from "../locales";
import { readStorage, writeStorage } from "../lib/storage";
import { tg } from "../lib/telegram";

export type LangPreference = Lang | "auto";
export type TranslateVars = Record<string, string | number>;

const STORAGE_KEY = "zhenya-lang";
const RUSSIAN_LIKE = ["ru", "uk", "be", "kk"];

function readPreference(): LangPreference {
  const value = readStorage(STORAGE_KEY);
  return value === "ru" || value === "en" ? value : "auto";
}

export function resolveLang(pref: LangPreference, code?: string | null): Lang {
  if (pref === "ru" || pref === "en") return pref;
  const base = String(code || "ru").toLowerCase().split("-")[0];
  return RUSSIAN_LIKE.includes(base) ? "ru" : "en";
}

function systemLanguageCode(): string {
  return tg.initDataUnsafe?.user?.language_code || (typeof navigator !== "undefined" ? navigator.language : "ru");
}

interface I18nValue {
  lang: Lang;
  locale: string;
  pref: LangPreference;
  setPref: (pref: LangPreference) => void;
  t: (key: string, vars?: TranslateVars) => string;
  has: (key: string) => boolean;
  /** Склонение по базе: plural(3, "nights") -> t("nights.few") */
  plural: (n: number, base: string) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<LangPreference>(readPreference);
  const lang = resolveLang(pref, systemLanguageCode());

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setPref = useCallback((next: LangPreference) => {
    writeStorage(STORAGE_KEY, next);
    setPrefState(next);
  }, []);

  const value = useMemo<I18nValue>(() => {
    const dict = DICTS[lang];
    const has = (key: string) => key in dict || key in DICTS.ru;

    const t = (key: string, vars?: TranslateVars) => {
      const text = dict[key] ?? DICTS.ru[key] ?? key;
      return vars ? text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match)) : text;
    };

    const plural = (n: number, base: string) => {
      let form: "one" | "few" | "many" = "many";
      if (lang === "ru") {
        const m10 = n % 10;
        const m100 = n % 100;
        if (m10 === 1 && m100 !== 11) form = "one";
        else if ([2, 3, 4].includes(m10) && ![12, 13, 14].includes(m100)) form = "few";
      } else if (n === 1) {
        form = "one";
      }
      return t(`${base}.${form}`);
    };

    return { lang, locale: lang === "ru" ? "ru-RU" : "en-US", pref, setPref, t, has, plural };
  }, [lang, pref, setPref]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n должен вызываться внутри <I18nProvider>");
  return ctx;
}
