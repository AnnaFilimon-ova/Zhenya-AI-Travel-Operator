import type { IconName } from "./components/iconPaths";
import type { Persona } from "./types/api";

export const TRAVEL_KEYS = [
  "beach", "city", "nature", "culture", "active", "relax",
  "gastro", "nightlife", "gothic", "aesthetic", "music", "shopping",
] as const satisfies readonly IconName[];
export type TravelKey = (typeof TRAVEL_KEYS)[number];

export const FOOD_KEYS = [
  "vegan", "vegetarian", "meat", "fish", "seafood", "halal",
] as const satisfies readonly IconName[];
export type FoodKey = (typeof FOOD_KEYS)[number];

export const OCCUPATION_KEYS = [
  "", "schoolchild", "student", "working", "freelancer", "entrepreneur", "retired", "other",
] as const;

export const GENDER_KEYS = ["", "female", "male", "other"] as const;

export const BUDGET_OCCUPATIONS: readonly string[] = ["schoolchild", "student"];

export const isTravelKey = (key: string): key is TravelKey =>
  (TRAVEL_KEYS as readonly string[]).includes(key);

export interface FeatureDef {
  key: "trip" | "cart" | "prefs" | "places";
  icon: IconName;
  soon: boolean;
}

export const FEATURE_DEFS: readonly FeatureDef[] = [
  { key: "trip", icon: "plane", soon: false },
  { key: "cart", icon: "cart", soon: false },
  { key: "prefs", icon: "prefs", soon: false },
  { key: "places", icon: "places", soon: false },
];

export const PERSONA_DEFS: readonly { key: Persona; image: string }[] = [
  { key: "female", image: "/static/zhenya-female.webp" },
  { key: "male", image: "/static/zhenya-male.webp" },
  { key: "any", image: "" },
];
export const PERSONA_KEYS: readonly Persona[] = PERSONA_DEFS.map((p) => p.key);

export const MASCOT_HEADS: Record<Persona, string> = {
  female: "/static/zhenya-female.webp",
  male: "/static/zhenya-male.webp",
  any: "/static/zhenya-female.webp",
};

export const NEARBY_CATEGORY_ICONS: Record<string, IconName> = {
  food: "gastro", sights: "aesthetic", culture: "culture", nature: "nature", evening: "nightlife",
  gothic: "gothic", beach: "beach", active: "active", relax: "relax", music: "music", shopping: "shopping",
};

export const NEARBY_FALLBACK_CATEGORIES: readonly string[] = ["food", "sights", "culture", "nature", "evening"];

export const NEARBY_RADII = [500, 1000, 2000] as const;

/** Ключ города = то, что понимает бэкенд; подпись берётся из локали по ключу city.<Название>. */
export const NEARBY_CITIES = [
  "Москва", "Санкт-Петербург", "Сочи", "Казань", "Калининград",
  "Екатеринбург", "Нижний Новгород", "Иркутск", "Кисловодск", "Рязань",
] as const;

export const SPLASH_MIN_MS = 1100;
export const SPLASH_MAX_MS = 6000;
export const MASCOT_SHOW_MS = 4400;
