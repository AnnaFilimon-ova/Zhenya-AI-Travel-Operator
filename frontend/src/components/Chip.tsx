import { cn } from "../lib/cn";
import { Icon } from "./Icon";
import type { IconName } from "./iconPaths";

interface ChipProps {
  label: string;
  on: boolean;
  onClick: () => void;
  icon?: IconName;
  suggested?: boolean;
}

export function Chip({ label, on, onClick, icon, suggested }: ChipProps) {
  return (
    <button type="button" className={cn("chip", on && "on", suggested && "suggested")} aria-pressed={on} onClick={onClick}>
      {icon && <Icon name={icon} size={16} />}
      <span>{label}</span>
    </button>
  );
}
