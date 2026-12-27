import { useEffect, useState } from "react";
import { SPLASH_MAX_MS, SPLASH_MIN_MS } from "../constants";
import { useI18n } from "../context/I18nContext";
import { cn } from "../lib/cn";

type Phase = "show" | "hide" | "gone";

export function Splash() {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>("show");

  useEffect(() => {
    const shownAt = performance.now();
    const timers: number[] = [];
    let started = false;

    const hide = () => {
      if (started) return;
      started = true;
      const wait = Math.max(0, SPLASH_MIN_MS - (performance.now() - shownAt));
      timers.push(
        window.setTimeout(() => {
          setPhase("hide");
          timers.push(window.setTimeout(() => setPhase("gone"), 600));
        }, wait),
      );
    };

    if (document.readyState === "complete") hide();
    else window.addEventListener("load", hide, { once: true });
    timers.push(window.setTimeout(hide, SPLASH_MAX_MS));

    return () => {
      window.removeEventListener("load", hide);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div className={cn("splash", phase === "hide" && "hide")} id="splash" role="status" aria-live="polite">
      <div className="splash-art">
        <div className="splash-logo" />
      </div>
      <h1>{t("app.name")}</h1>
      <p>{t("home.tagline")}</p>
      <div className="splash-bar">
        <i />
      </div>
    </div>
  );
}
