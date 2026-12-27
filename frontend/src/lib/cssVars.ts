import type { CSSProperties } from "react";

/** Позволяет передавать CSS custom properties (--i, --a и т.п.) в style без кастов по всему коду. */
export const cssVars = (vars: Record<`--${string}`, string | number>): CSSProperties =>
  vars as CSSProperties;
