import { useEffect, useMemo, useRef, useState } from "react";
import { Chip } from "../components/Chip";
import { ProfileProgress, profileCompletion } from "../components/ProfileProgress";
import { Select, type SelectOption } from "../components/Select";
import { FOOD_KEYS, GENDER_KEYS, OCCUPATION_KEYS, TRAVEL_KEYS } from "../constants";
import { useI18n } from "../context/I18nContext";
import { useMascot } from "../context/MascotContext";
import { EMPTY_PROFILE, useProfile } from "../context/ProfileContext";
import type { Profile } from "../types/api";

type SaveState = "idle" | "saving" | "saved" | "failed";

const toggleItem = (items: string[], value: string): string[] =>
  items.includes(value) ? items.filter((item) => item !== value) : [...items, value];

export default function ProfilePage() {
  const { profile, status } = useProfile();

  // Форму монтируем только после ответа сервера, чтобы черновик стартовал с реальных данных.
  if (status === "loading") return <ProfileShell loadFailed={false} />;
  return <ProfileForm initial={profile ?? EMPTY_PROFILE} loadFailed={status === "error"} />;
}

function ProfileShell({ loadFailed }: { loadFailed: boolean }) {
  const { t } = useI18n();
  return (
    <>
      <h2>{t("profile.title")}</h2>
      <p className="hint" style={{ margin: "-6px 0 14px" }}>
        {loadFailed ? t("profile.openInTelegram") : t("profile.loading")}
      </p>
    </>
  );
}

function ProfileForm({ initial, loadFailed }: { initial: Profile; loadFailed: boolean }) {
  const { t } = useI18n();
  const { react } = useMascot();
  const { save } = useProfile();

  const [draft, setDraft] = useState<Profile>(initial);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const update = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  // Реакция Жени, когда профиль впервые дошёл до 100% (не при открытии уже заполненного).
  const completion = profileCompletion(draft);
  const lastCompletion = useRef(completion);
  useEffect(() => {
    if (completion === 100 && lastCompletion.current < 100) react("complete");
    lastCompletion.current = completion;
  }, [completion, react]);

  const genderOptions = useMemo<SelectOption[]>(
    () => GENDER_KEYS.map((key) => ({ value: key, label: t(`gender.${key || "none"}`) })),
    [t],
  );
  const occupationOptions = useMemo<SelectOption[]>(
    () => OCCUPATION_KEYS.map((key) => ({ value: key, label: t(`occupation.${key || "none"}`) })),
    [t],
  );

  const toggle = (field: "travel_types" | "food_prefs", key: string) => {
    const turningOn = !draft[field].includes(key);
    update(field, toggleItem(draft[field], key));
    if (turningOn) react(key);
  };

  const onSave = async () => {
    setSaveState("saving");
    try {
      await save(draft);
      setSaveState("saved");
      react("saved");
    } catch (error) {
      console.error("Не удалось сохранить профиль:", error);
      setSaveState("failed");
    }
  };

  const statusText =
    saveState === "saving"
      ? t("profile.saving")
      : saveState === "saved"
        ? t("profile.saved")
        : saveState === "failed"
          ? t("profile.saveFailed")
          : loadFailed
            ? t("profile.openInTelegram")
            : "";

  return (
    <>
      <h2>{t("profile.title")}</h2>
      <p className="hint" style={{ margin: "-6px 0 14px" }}>
        {t("profile.hint")}
      </p>

      <ProfileProgress profile={draft} />

      <div className="card">
        <label className="field">
          <span>{t("profile.name")}</span>
          <input
            type="text"
            id="display_name"
            maxLength={50}
            placeholder={t("profile.namePlaceholder")}
            value={draft.display_name}
            onChange={(e) => update("display_name", e.target.value)}
          />
        </label>
        <label className="field">
          <span>{t("profile.gender")}</span>
          <Select id="gender" value={draft.gender} options={genderOptions} onChange={(v) => update("gender", v)} />
        </label>
        <label className="field">
          <span>{t("profile.occupation")}</span>
          <Select
            id="occupation"
            value={draft.occupation}
            options={occupationOptions}
            onChange={(v) => update("occupation", v)}
          />
        </label>
        <label className="field">
          <span>{t("profile.homeCity")}</span>
          <input
            type="text"
            id="home_city"
            maxLength={60}
            placeholder={t("profile.homeCityPlaceholder")}
            value={draft.home_city}
            onChange={(e) => update("home_city", e.target.value)}
          />
        </label>
      </div>

      <div className="card">
        <label className="row">
          <div>
            <span>{t("profile.pets")}</span>
            <small>{t("profile.petsHint")}</small>
          </div>
          <input
            type="checkbox"
            id="with_pets"
            checked={draft.with_pets}
            onChange={(e) => {
              update("with_pets", e.target.checked);
              if (e.target.checked) react("pets");
            }}
          />
        </label>
        <label className="row">
          <div>
            <span>{t("profile.accessible")}</span>
            <small>{t("profile.accessibleHint")}</small>
          </div>
          <input
            type="checkbox"
            id="accessible"
            checked={draft.accessible}
            onChange={(e) => {
              update("accessible", e.target.checked);
              if (e.target.checked) react("accessible");
            }}
          />
        </label>
      </div>

      <h3>{t("profile.travelTypes")}</h3>
      <div className="chips" id="travel_types">
        {TRAVEL_KEYS.map((key) => (
          <Chip
            key={key}
            icon={key}
            label={t(`travel.${key}`)}
            on={draft.travel_types.includes(key)}
            onClick={() => toggle("travel_types", key)}
          />
        ))}
      </div>

      <h3>{t("profile.food")}</h3>
      <div className="chips" id="food_prefs">
        {FOOD_KEYS.map((key) => (
          <Chip
            key={key}
            icon={key}
            label={t(`food.${key}`)}
            on={draft.food_prefs.includes(key)}
            onClick={() => toggle("food_prefs", key)}
          />
        ))}
      </div>

      <h3>{t("profile.favorites")}</h3>
      <textarea
        id="favorite_places"
        maxLength={500}
        placeholder={t("profile.favoritesPlaceholder")}
        value={draft.favorite_places}
        onChange={(e) => update("favorite_places", e.target.value)}
      />

      <button className="save" id="save" type="button" disabled={saveState === "saving"} onClick={() => void onSave()}>
        {t("profile.save")}
      </button>
      <div id="status" role="status">
        {statusText}
      </div>
    </>
  );
}
