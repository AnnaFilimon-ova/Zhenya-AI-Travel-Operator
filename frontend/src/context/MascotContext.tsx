import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MASCOT_HEADS, MASCOT_SHOW_MS } from "../constants";
import reactions from "../locales/reactions";
import type { Persona } from "../types/api";
import { cn } from "../lib/cn";
import { useI18n } from "./I18nContext";
import { usePersona } from "./PersonaContext";

interface MascotValue {
  /** Показать реакцию Жени по ключу из locales/reactions.ts. Если ключа нет — ничего не происходит. */
  react: (key: string) => void;
  say: (message: string, persona?: Persona) => void;
  hide: () => void;
}

const MascotContext = createContext<MascotValue | null>(null);

export function MascotProvider({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  const { persona: currentPersona } = usePersona();

  const [message, setMessage] = useState("");
  const [headPersona, setHeadPersona] = useState<Persona>("any");
  const [visible, setVisible] = useState(false);

  const hideTimer = useRef(0);
  const frame = useRef(0);
  const visibleRef = useRef(false);
  const personaRef = useRef(currentPersona);
  const langRef = useRef(lang);
  personaRef.current = currentPersona;
  langRef.current = lang;

  const setShown = useCallback((value: boolean) => {
    visibleRef.current = value;
    setVisible(value);
  }, []);

  const hide = useCallback(() => {
    window.clearTimeout(hideTimer.current);
    cancelAnimationFrame(frame.current);
    setShown(false);
  }, [setShown]);

  const say = useCallback(
    (text: string, persona: Persona = personaRef.current) => {
      setMessage(text);
      setHeadPersona(persona);
      window.clearTimeout(hideTimer.current);
      cancelAnimationFrame(frame.current);

      const show = () => {
        setShown(true);
        hideTimer.current = window.setTimeout(hide, MASCOT_SHOW_MS);
      };

      if (visibleRef.current) {
        // Перезапускаем CSS-анимацию: сначала убираем класс .show, через кадр возвращаем.
        setShown(false);
        frame.current = requestAnimationFrame(() => {
          frame.current = requestAnimationFrame(show);
        });
      } else {
        show();
      }
    },
    [hide, setShown],
  );

  const react = useCallback(
    (key: string) => {
      const set = reactions[langRef.current]?.[key] ?? reactions.ru[key];
      if (!set) return;
      const persona = personaRef.current;
      const text = persona === "male" ? set[2] : set[Math.floor(Math.random() * 2)];
      say(text, persona);
    },
    [say],
  );

  useEffect(
    () => () => {
      window.clearTimeout(hideTimer.current);
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  const value = useMemo(() => ({ react, say, hide }), [react, say, hide]);

  return (
    <MascotContext.Provider value={value}>
      {children}
      <div className={cn("mascot", visible && "show")} id="mascot" role="status" aria-live="polite" onClick={hide}>
        <img className="mascot-head" src={MASCOT_HEADS[headPersona] ?? MASCOT_HEADS.any} alt="" width={64} height={56} />
        <div className="mascot-bubble">
          <p className="mascot-text">{message}</p>
        </div>
      </div>
    </MascotContext.Provider>
  );
}

export function useMascot(): MascotValue {
  const ctx = useContext(MascotContext);
  if (!ctx) throw new Error("useMascot должен вызываться внутри <MascotProvider>");
  return ctx;
}
