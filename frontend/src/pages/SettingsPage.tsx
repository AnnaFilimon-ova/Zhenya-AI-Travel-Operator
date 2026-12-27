import { Icon } from "../components/Icon";
import { Segmented, type SegmentedOption } from "../components/Segmented";
import { PERSONA_DEFS } from "../constants";
import { useI18n, type LangPreference } from "../context/I18nContext";
import { usePersona } from "../context/PersonaContext";
import { useTheme, type ThemePreference } from "../context/ThemeContext";
import { cn } from "../lib/cn";

export default function SettingsPage() {
  const { t, pref: langPref, setPref: setLangPref } = useI18n();
  const { pref: themePref, setPref: setThemePref } = useTheme();
  const { persona, status, choose } = usePersona();

  const themeOptions: SegmentedOption<ThemePreference>[] = [
    { value: "auto", label: t("theme.auto") },
    { value: "light", label: t("theme.light") },
    { value: "dark", label: t("theme.dark") },
  ];
  const langOptions: SegmentedOption<LangPreference>[] = [
    { value: "auto", label: t("lang.auto") },
    { value: "ru", label: t("lang.ru") },
    { value: "en", label: t("lang.en") },
  ];

  const statusText = status === "idle" ? "" : t(`persona.${status}`);

  return (
    <>
      <h2>{t("settings.title")}</h2>

      <h3 style={{ marginTop: 0 }}>{t("settings.theme")}</h3>
      <Segmented id="theme-switch" value={themePref} options={themeOptions} onChange={setThemePref} />

      <h3>{t("settings.language")}</h3>
      <Segmented id="lang-switch" value={langPref} options={langOptions} onChange={setLangPref} />
      <p className="hint" style={{ margin: "8px 0 0" }}>
        {t("settings.languageHint")}
      </p>

      <h3>{t("settings.persona")}</h3>
      <p className="hint" style={{ margin: "-4px 0 12px" }}>
        {t("settings.personaHint")}
      </p>
      <div className="persona" id="persona-root">
        {PERSONA_DEFS.map(({ key, image }) => {
          const on = key === persona;
          const tag = t(`persona.${key}.tag`);
          return (
            <button
              key={key}
              type="button"
              className={cn("persona-option", on && "on")}
              aria-pressed={on}
              onClick={() => void choose(key)}
            >
              <span className="persona-avatar">
                {image ? <img src={image} alt="" width={52} height={52} /> : <Icon name="persona" size={26} />}
              </span>
              <span className="persona-body">
                <b>
                  {t(`persona.${key}.title`)}
                  {tag && <span className="persona-tag">{tag}</span>}
                </b>
                <small>{t(`persona.${key}.text`)}</small>
              </span>
              <span className="persona-mark">{on && <Icon name="check" size={18} />}</span>
            </button>
          );
        })}
      </div>
      <small className="cart-note" id="persona-status">
        {statusText}
      </small>
    </>
  );
}
