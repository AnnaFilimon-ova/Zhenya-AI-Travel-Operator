import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "../lib/cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  id?: string;
}

interface PillState {
  left: number;
  width: number;
  instant: boolean;
}

/** Переключатель-сегмент с «плавающей» пилюлей под активной кнопкой. */
export function Segmented<T extends string>({ value, options, onChange, id }: SegmentedProps<T>) {
  const boxRef = useRef<HTMLDivElement>(null);
  const previousValue = useRef<T | null>(null);
  const [pill, setPill] = useState<PillState>({ left: 0, width: 0, instant: true });

  const place = useCallback((animate: boolean) => {
    const active = boxRef.current?.querySelector<HTMLButtonElement>("button.active");
    if (!active || active.offsetWidth === 0) return;
    const next: PillState = { left: active.offsetLeft, width: active.offsetWidth, instant: !animate };
    setPill((prev) =>
      prev.left === next.left && prev.width === next.width && prev.instant === next.instant ? prev : next,
    );
  }, []);

  // Подписи меняются вместе с языком — от них зависит ширина кнопок.
  const signature = options.map((option) => option.label).join("|");

  useLayoutEffect(() => {
    place(previousValue.current !== null && previousValue.current !== value);
    previousValue.current = value;
  }, [value, signature, place]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => place(false));
    observer.observe(box);
    void document.fonts?.ready.then(() => place(false));
    return () => observer.disconnect();
  }, [place]);

  return (
    <div ref={boxRef} id={id} className="segmented has-pill" role="group">
      <span
        className={cn("seg-pill", pill.instant && "instant")}
        style={{ width: pill.width, transform: `translateX(${pill.left}px)` }}
      />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cn(option.value === value && "active")}
          aria-pressed={option.value === value}
          onClick={() => option.value !== value && onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
