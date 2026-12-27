import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readStorage, writeStorage } from "../lib/storage";
import { isInTelegram, tg } from "../lib/telegram";

export type Theme = "light" | "dark";
export type ThemePreference = Theme | "auto";

const KEY = "zhenya-theme";
const HEADER_COLORS: Record<Theme, string> = { light: "#ffffff", dark: "#162238" };
const BG_COLORS: Record<Theme, string> = { light: "#f4f7fc", dark: "#0e1626" };

function readPreference(): ThemePreference {
  const value = readStorage(KEY);
  return value === "light" || value === "dark" ? value : "auto";
}

function systemTheme(): Theme {
  if (isInTelegram) return tg.colorScheme === "dark" ? "dark" : "light";
  return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
}

interface ThemeValue {
  pref: ThemePreference;
  theme: Theme;
  setPref: (pref: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePreference>(readPreference);
  const [system, setSystem] = useState<Theme>(systemTheme);

  useEffect(() => {
    const update = () => setSystem(systemTheme());
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    try { tg.onEvent?.("themeChanged", update); } catch { /* старый клиент */ }
    media?.addEventListener?.("change", update);
    return () => {
      try { tg.offEvent?.("themeChanged", update); } catch { /* старый клиент */ }
      media?.removeEventListener?.("change", update);
    };
  }, []);

  const theme: Theme = pref === "auto" ? system : pref;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      tg.setHeaderColor(HEADER_COLORS[theme]);
      tg.setBackgroundColor(BG_COLORS[theme]);
    } catch {
      /* старые клиенты Telegram не поддерживают цвета */
    }
  }, [theme]);

  const setPref = useCallback((next: ThemePreference) => {
    writeStorage(KEY, next);
    setPrefState(next);
  }, []);

  const value = useMemo(() => ({ pref, theme, setPref }), [pref, theme, setPref]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme должен вызываться внутри <ThemeProvider>");
  return ctx;
}
