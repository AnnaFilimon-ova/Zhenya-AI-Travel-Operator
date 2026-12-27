import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, jsonBody } from "../lib/api";
import type { Profile } from "../types/api";

export const EMPTY_PROFILE: Profile = {
  display_name: "",
  gender: "",
  occupation: "",
  home_city: "",
  with_pets: false,
  accessible: false,
  travel_types: [],
  food_prefs: [],
  favorite_places: "",
};

export type LoadStatus = "loading" | "ready" | "error";

interface ProfileValue {
  /** Сохранённый на сервере профиль. null, пока не загружен или загрузка не удалась. */
  profile: Profile | null;
  status: LoadStatus;
  save: (next: Profile) => Promise<void>;
}

const ProfileContext = createContext<ProfileValue | null>(null);

function normalize(data: Partial<Profile>): Profile {
  return {
    ...EMPTY_PROFILE,
    ...data,
    display_name: data.display_name ?? "",
    home_city: data.home_city ?? "",
    favorite_places: data.favorite_places ?? "",
    travel_types: Array.isArray(data.travel_types) ? data.travel_types : [],
    food_prefs: Array.isArray(data.food_prefs) ? data.food_prefs : [],
  };
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");

  useEffect(() => {
    let active = true;
    api<Partial<Profile>>("/api/profile")
      .then((data) => {
        if (!active) return;
        setProfile(normalize(data));
        setStatus("ready");
      })
      .catch((error: unknown) => {
        console.error("Не удалось загрузить профиль:", error);
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const save = useCallback(async (next: Profile) => {
    await api("/api/profile", { method: "PUT", body: jsonBody(next) });
    setProfile(next);
    setStatus("ready");
  }, []);

  const value = useMemo(() => ({ profile, status, save }), [profile, status, save]);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile должен вызываться внутри <ProfileProvider>");
  return ctx;
}
