import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PERSONA_KEYS } from "../constants";
import { api, jsonBody } from "../lib/api";
import type { Persona, SettingsResponse } from "../types/api";

export type PersonaStatus = "idle" | "saving" | "saved" | "failed";

interface PersonaValue {
  persona: Persona;
  status: PersonaStatus;
  choose: (next: Persona) => Promise<void>;
}

const PersonaContext = createContext<PersonaValue | null>(null);

export function PersonaProvider({ children }: { children: ReactNode }) {
  const [persona, setPersona] = useState<Persona>("any");
  const [status, setStatus] = useState<PersonaStatus>("idle");
  const savingRef = useRef(false);
  const personaRef = useRef(persona);
  personaRef.current = persona;

  useEffect(() => {
    let active = true;
    api<SettingsResponse>("/api/settings")
      .then((data) => {
        if (active && data.persona && PERSONA_KEYS.includes(data.persona)) setPersona(data.persona);
      })
      .catch(() => {
        /* вне Telegram настройки недоступны: остаёмся на "any" */
      });
    return () => {
      active = false;
    };
  }, []);

  const choose = useCallback(async (next: Persona) => {
    const previous = personaRef.current;
    if (next === previous || savingRef.current) return;
    savingRef.current = true;
    setPersona(next); // оптимистично
    setStatus("saving");
    try {
      await api("/api/settings", { method: "PUT", body: jsonBody({ persona: next }) });
      setStatus("saved");
    } catch {
      setPersona(previous);
      setStatus("failed");
    } finally {
      savingRef.current = false;
    }
  }, []);

  const value = useMemo(() => ({ persona, status, choose }), [persona, status, choose]);
  return <PersonaContext.Provider value={value}>{children}</PersonaContext.Provider>;
}

export function usePersona(): PersonaValue {
  const ctx = useContext(PersonaContext);
  if (!ctx) throw new Error("usePersona должен вызываться внутри <PersonaProvider>");
  return ctx;
}
