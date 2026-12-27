import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export const PAGES = ["home", "settings", "profile", "nearby", "cart"] as const;
export type PageKey = (typeof PAGES)[number];

interface NavValue {
  page: PageKey;
  goTo: (page: PageKey) => void;
}

const NavContext = createContext<NavValue | null>(null);

export function NavProvider({ children }: { children: ReactNode }) {
  const [page, setPage] = useState<PageKey>("home");

  const goTo = useCallback((next: PageKey) => {
    setPage(next);
    window.scrollTo(0, 0);
  }, []);

  const value = useMemo(() => ({ page, goTo }), [page, goTo]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): NavValue {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error("useNav должен вызываться внутри <NavProvider>");
  return ctx;
}
