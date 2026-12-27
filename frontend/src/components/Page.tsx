import type { ReactNode } from "react";
import { useNav, type PageKey } from "../context/NavContext";
import { cn } from "../lib/cn";

interface PageProps {
  name: PageKey;
  children: ReactNode;
}

/** Страницы остаются смонтированными (состояние форм и результатов поиска не теряется), скрываются через CSS. */
export function Page({ name, children }: PageProps) {
  const { page } = useNav();
  return (
    <section className={cn("page", page === name && "active")} id={`page-${name}`}>
      {children}
    </section>
  );
}
