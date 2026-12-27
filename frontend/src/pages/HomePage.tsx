import { useMemo, useRef } from "react";
import { BUDGET_OCCUPATIONS, FEATURE_DEFS, isTravelKey, type FeatureDef } from "../constants";
import { Icon } from "../components/Icon";
import type { IconName } from "../components/iconPaths";
import { useI18n } from "../context/I18nContext";
import { useMascot } from "../context/MascotContext";
import { useNav, type PageKey } from "../context/NavContext";
import { useProfile } from "../context/ProfileContext";
import { useDragScroll } from "../hooks/useDragScroll";
import { cssVars } from "../lib/cssVars";
import { tg } from "../lib/telegram";

interface Spark {
  left: string;
  top: number;
  delay: string;
  size: number;
  blue: boolean;
}

const SPARKS: readonly Spark[] = [
  { left: "12%", top: 70, delay: "0s", size: 12, blue: false },
  { left: "84%", top: 64, delay: "1.2s", size: 14, blue: true },
  { left: "8%", top: 300, delay: "0.6s", size: 11, blue: true },
  { left: "90%", top: 250, delay: "1.8s", size: 15, blue: false },
  { left: "22%", top: 470, delay: "2.2s", size: 12, blue: false },
  { left: "78%", top: 440, delay: "0.3s", size: 14, blue: true },
  { left: "50%", top: 36, delay: "2.5s", size: 11, blue: true },
  { left: "94%", top: 380, delay: "1s", size: 12, blue: false },
];

interface OrbitItem {
  angle: number;
  icon: IconName;
  tone?: "warm" | "cool";
}

const NEAR_ORBIT: readonly OrbitItem[] = [
  { angle: 0, icon: "map" },
  { angle: 90, icon: "nearby", tone: "warm" },
  { angle: 180, icon: "compass" },
  { angle: 270, icon: "rails", tone: "warm" },
];

const FAR_ORBIT: readonly OrbitItem[] = [
  { angle: 45, icon: "plane" },
  { angle: 225, icon: "events", tone: "cool" },
];

function Orbit({ items, seconds, radius, className }: { items: readonly OrbitItem[]; seconds: number; radius: number; className: string }) {
  return (
    <div className={className} style={cssVars({ "--t": `${seconds}s` })}>
      {items.map((item) => (
        <span className="o" key={item.angle} style={cssVars({ "--a": `${item.angle}deg`, "--r": `${radius}px` })}>
          <span className={item.tone ? `chip-o ${item.tone}` : "chip-o"}>
            <Icon name={item.icon} size={20} bare />
          </span>
        </span>
      ))}
    </div>
  );
}

export default function HomePage() {
  const { t } = useI18n();
  const { react } = useMascot();
  const { goTo } = useNav();
  const { profile } = useProfile();
  const listRef = useRef<HTMLDivElement>(null);
  useDragScroll(listRef);

  const name = profile?.display_name || tg.initDataUnsafe?.user?.first_name || "";
  const greeting = name ? t("home.helloName", { name }) : t("home.hello");
  const budget = BUDGET_OCCUPATIONS.includes(profile?.occupation ?? "");

  const ideas = useMemo(() => (profile?.travel_types ?? []).filter(isTravelKey), [profile?.travel_types]);

  /** Женя отвечает в чате, а мини-апп закрывается: пользователь продолжает диалог там. */
  const continueInChat = (key: string) => {
    react(key);
    window.setTimeout(() => tg.close(), 1500);
  };

  const featureAction = (feature: FeatureDef) => {
    const pages: Partial<Record<FeatureDef["key"], PageKey>> = { cart: "cart", prefs: "profile", places: "nearby" };
    const target = pages[feature.key];
    if (target) goTo(target);
    else continueInChat("tripGo");
  };

  return (
    <>
      <div className="hero">
        <div className="hero-bg" aria-hidden="true">
          <span className="cloud c1" />
          <span className="cloud c2" />
          <span className="cloud c3" />
          {SPARKS.map((spark) => (
            <span
              key={`${spark.left}-${spark.top}`}
              className={spark.blue ? "spark blue" : "spark"}
              style={{
                left: spark.left,
                top: spark.top,
                animationDelay: spark.delay,
                transformOrigin: "center",
                width: spark.size,
                height: spark.size,
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2z" />
              </svg>
            </span>
          ))}
        </div>
        <div className="hero-art">
          <Orbit className="orbit" items={NEAR_ORBIT} seconds={26} radius={128} />
          <Orbit className="orbit far rev" items={FAR_ORBIT} seconds={38} radius={162} />
          <img src="/static/zhenya.webp" alt={t("app.name")} />
        </div>
        <h1 id="greeting">{greeting}</h1>
        <p>{t("home.tagline")}</p>
        <button className="hero-btn" id="cta-chat" type="button" onClick={() => tg.close()}>
          {t("home.cta")}
        </button>
      </div>

      {budget && (
        <div className="note" id="budget-note">
          <span className="with-ico">
            <Icon name="student" size={20} />
            {t("home.budgetNote")}
          </span>
        </div>
      )}

      <div className="how">
        <div className="section-head">
          <h2>{t("how.title")}</h2>
        </div>
        <ol className="how-list">
          {[1, 2, 3].map((n) => (
            <li key={n}>
              <span className="how-n">{n}</span>
              <div>
                <b>{t(`how.s${n}.title`)}</b>
                <small>{t(`how.s${n}.text`)}</small>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="section-head">
        <h2>{t("home.forYou")}</h2>
      </div>
      <p className="hint" style={{ margin: "-6px 0 12px" }}>
        {t("home.forYouHint")}
      </p>
      <div className="scroller" id="interest-list" ref={listRef}>
        {ideas.length === 0 ? (
          <div className="idea empty">
            <b>{t("home.emptyTitle")}</b>
            <small>{t("home.emptyText")}</small>
            <button type="button" onClick={() => goTo("profile")}>
              {t("home.fillProfile")}
            </button>
          </div>
        ) : (
          ideas.map((key, index) => (
            <button
              key={key}
              type="button"
              className={`idea v${index % 4}`}
              style={cssVars({ "--i": index })}
              onClick={() => continueInChat("ideaGo")}
            >
              <div className="icon">
                <Icon name={key} size={24} bare />
              </div>
              <b>{t(`idea.${key}.title`)}</b>
              <small>{t(`idea.${key}.text`)}</small>
              <span className="more">
                <span>{t("home.ideaOpen")}</span>
                <Icon name="arrow" size={15} />
              </span>
            </button>
          ))
        )}
      </div>

      <div className="section-head">
        <h2>{t("home.features")}</h2>
      </div>
      <div className="grid" id="features">
        {FEATURE_DEFS.map((feature, index) => (
          <button
            key={feature.key}
            type="button"
            className={`tile v${(Math.floor(index / 2) + index) % 2}${feature.soon ? " is-soon" : ""}`}
            style={cssVars({ "--i": index })}
            onClick={() => featureAction(feature)}
          >
            <div className="icon">
              <Icon name={feature.icon} size={22} bare />
            </div>
            <b>{t(`feature.${feature.key}.title`)}</b>
            <small>{t(`feature.${feature.key}.text`)}</small>
            {feature.soon ? (
              <span className="badge">{t("common.soon")}</span>
            ) : (
              <span className="arrow">
                <Icon name="arrow" size={15} bare />
              </span>
            )}
          </button>
        ))}
      </div>
    </>
  );
}
