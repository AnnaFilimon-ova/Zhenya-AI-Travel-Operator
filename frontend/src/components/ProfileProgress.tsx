import { useEffect, useRef, useState } from "react";
import { useI18n } from "../context/I18nContext";
import { cn } from "../lib/cn";
import type { Profile } from "../types/api";
import { Icon } from "./Icon";
import type { IconName } from "./iconPaths";

interface StepDef {
  key: "name" | "occupation" | "food" | "travel" | "place";
  icon: IconName;
  /** id элемента формы, к которому скроллим по клику */
  target: string;
  done: (profile: Profile) => boolean;
}

const STEPS: readonly StepDef[] = [
  { key: "name", icon: "profile", target: "display_name", done: (p) => p.display_name.trim().length > 0 },
  { key: "occupation", icon: "student", target: "occupation", done: (p) => p.occupation !== "" },
  { key: "food", icon: "gastro", target: "food_prefs", done: (p) => p.food_prefs.length > 0 },
  { key: "travel", icon: "aesthetic", target: "travel_types", done: (p) => p.travel_types.length > 0 },
  { key: "place", icon: "places", target: "favorite_places", done: (p) => p.favorite_places.trim().length > 0 },
];

export function profileCompletion(profile: Profile): number {
  const done = STEPS.filter((step) => step.done(profile)).length;
  return Math.round((done / STEPS.length) * 100);
}

function scrollToField(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  if (el.tagName !== "DIV") window.setTimeout(() => el.focus({ preventScroll: true }), 350);
}

export function ProfileProgress({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const doneFlags = STEPS.map((step) => step.done(profile));
  const value = profileCompletion(profile);
  const complete = value === 100;

  // Шаг, который только что стал выполненным, получает анимацию «pop».
  const previous = useRef<boolean[] | null>(null);
  const [popped, setPopped] = useState<ReadonlySet<string>>(new Set());
  const signature = doneFlags.join(",");

  useEffect(() => {
    const before = previous.current;
    const now = signature.split(",").map((flag) => flag === "true");
    if (before) {
      setPopped((current) => {
        const next = new Set(current);
        now.forEach((isDone, i) => {
          const key = STEPS[i].key;
          if (isDone && !before[i]) next.add(key);
          if (!isDone) next.delete(key);
        });
        return next;
      });
    }
    previous.current = now;
  }, [signature]);

  return (
    <div className={cn("progress-card", complete && "complete")} id="profile-progress">
      <div className="progress-top">
        <b>{t(complete ? "progress.complete" : "progress.title")}</b>
        <span className="progress-pct">{value}%</span>
      </div>
      <div className="progress-track">
        <i style={{ width: `${value}%` }} />
      </div>
      <div className="progress-steps">
        {STEPS.map((step, i) => (
          <button
            key={step.key}
            type="button"
            className={cn("step", doneFlags[i] && "done", popped.has(step.key) && "pop")}
            onClick={() => scrollToField(step.target)}
          >
            <span className="bub-ic">
              <Icon name={step.icon} size={16} />
              <span className="bub-ck">
                <Icon name="check" size={10} />
              </span>
            </span>
            <span className="bub-label">{t(`progress.${step.key}`)}</span>
          </button>
        ))}
      </div>
      <small className="progress-hint">{t("progress.hint")}</small>
    </div>
  );
}
