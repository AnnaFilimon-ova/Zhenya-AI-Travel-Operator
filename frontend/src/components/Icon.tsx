import { ICON_PATHS, type IconName } from "./iconPaths";

interface IconProps {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  /** Без обёртки <span class="ico-svg">: нужно там, где CSS ожидает голый <svg> (карточки, навигация). */
  bare?: boolean;
}

export function Icon({ name, size = 22, strokeWidth = 1.9, className = "svg-icon", bare = false }: IconProps) {
  const svg = (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] }}
    />
  );
  return bare ? svg : <span className="ico-svg">{svg}</span>;
}
