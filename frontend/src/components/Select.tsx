import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  id?: string;
  ariaLabel?: string;
}

/** Стилизованный выпадающий список (замена нативного <select>, который в webview выглядит по-разному). */
export function Select({ value, options, onChange, id, ariaLabel }: SelectProps) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const current = options.find((option) => option.value === value);

  // Закрытие по клику снаружи и по Escape.
  useEffect(() => {
    if (!open) return;
    const onDocumentClick = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("click", onDocumentClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onDocumentClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Открываем список вверх, если снизу не хватает места.
  useLayoutEffect(() => {
    if (!open) {
      setUp(false);
      return;
    }
    const button = buttonRef.current;
    const list = listRef.current;
    if (!button || !list) return;
    const rect = button.getBoundingClientRect();
    const need = Math.min(list.scrollHeight, 248) + 90;
    setUp(window.innerHeight - rect.bottom < need && rect.top > need);
    list.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const index = options.findIndex((option) => option.value === value);
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = options[(index + step + options.length) % options.length];
      if (next) onChange(next.value);
    }
  };

  return (
    <div ref={boxRef} className={cn("select", open && "open", up && "up")}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        className="select-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={onButtonKeyDown}
      >
        <span>{current?.label ?? ""}</span>
        <Icon name="chevron" size={18} strokeWidth={2.2} className="select-chevron" bare />
      </button>
      {open && (
        <ul ref={listRef} id={listId} className="select-list" role="listbox">
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <li key={option.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={cn("select-item", selected && "selected")}
                  onClick={() => choose(option.value)}
                >
                  {option.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
