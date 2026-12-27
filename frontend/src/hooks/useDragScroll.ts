import { useEffect, type RefObject } from "react";

/** Горизонтальный скролл колесом и перетаскивание мышью для карусели (на тач-экранах работает нативный скролл). */
export function useDragScroll(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const list = ref.current;
    if (!list) return;

    let down = false;
    let moved = false;
    let startX = 0;
    let startLeft = 0;

    const onWheel = (event: WheelEvent) => {
      if (list.scrollWidth <= list.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      list.scrollLeft += event.deltaY;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      down = true;
      moved = false;
      startX = event.clientX;
      startLeft = list.scrollLeft;
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!down) return;
      const dx = event.clientX - startX;
      if (Math.abs(dx) > 5) {
        moved = true;
        list.style.scrollSnapType = "none";
      }
      if (moved) list.scrollLeft = startLeft - dx;
    };
    const onPointerUp = () => {
      if (!down) return;
      down = false;
      list.style.scrollSnapType = "";
    };
    // Если был drag — гасим следующий click, чтобы карточка не открылась.
    const onClickCapture = (event: MouseEvent) => {
      if (!moved) return;
      event.stopPropagation();
      event.preventDefault();
      moved = false;
    };

    list.addEventListener("wheel", onWheel, { passive: false });
    list.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    list.addEventListener("click", onClickCapture, true);

    return () => {
      list.removeEventListener("wheel", onWheel);
      list.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      list.removeEventListener("click", onClickCapture, true);
    };
  }, [ref]);
}
