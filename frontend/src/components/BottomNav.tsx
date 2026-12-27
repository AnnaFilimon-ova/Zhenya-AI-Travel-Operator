import { useCart } from "../context/CartContext";
import { useI18n } from "../context/I18nContext";
import { PAGES, useNav, type PageKey } from "../context/NavContext";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";
import type { IconName } from "./iconPaths";

const NAV_ICONS: Record<PageKey, IconName> = {
  home: "home",
  settings: "settings",
  profile: "profile",
  nearby: "nearby",
  cart: "cart",
};

export function BottomNav() {
  const { t } = useI18n();
  const { page, goTo } = useNav();
  const { count } = useCart();

  return (
    <nav>
      {PAGES.map((key) => (
        <button key={key} type="button" className={cn(page === key && "active")} onClick={() => goTo(key)}>
          <span className="ico">
            <Icon name={NAV_ICONS[key]} bare />
            {key === "cart" && (
              <span className="nav-count" hidden={count === 0}>
                {count}
              </span>
            )}
          </span>
          <span>{t(`nav.${key}`)}</span>
        </button>
      ))}
    </nav>
  );
}
