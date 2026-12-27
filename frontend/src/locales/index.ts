import en from "./en";
import ru from "./ru";

export type Lang = "ru" | "en";
export type Dictionary = Record<string, string>;

export const DICTS: Record<Lang, Dictionary> = { ru, en };
