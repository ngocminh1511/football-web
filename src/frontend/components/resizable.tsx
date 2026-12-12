"use client";
import { useCallback, useEffect, useRef, useState } from "react";

interface ColSpec {
  /** Độ rộng mặc định (px). */
  initial: number;
  min: number;
  max: number;
}

/**
 * Độ rộng các cột kéo được, lưu vào localStorage theo key.
 * Trả về độ rộng hiện tại và hàm đặt lại về mặc định.
 */
export function useColumnWidths<K extends string>(storageKey: string, spec: Record<K, ColSpec>) {
  const specRef = useRef(spec);
  const defaults = () => Object.fromEntries(Object.entries(spec).map(([k, s]) => [k, (s as ColSpec).initial])) as Record<K, number>;
  const [widths, setWidths] = useState<Record<K, number>>(() => {
    const base = defaults();
    if (typeof window === "undefined") return base;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Partial<Record<K, number>>;
      for (const k of Object.keys(base) as K[]) {
        const v = saved[k];
        if (typeof v === "number") base[k] = clamp(v, spec[k]);
      }
    } catch {
      /* giá trị lưu hỏng: dùng mặc định */
    }
    return base;
  });

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(widths));
  }, [storageKey, widths]);

  const set = useCallback((k: K, w: number) => setWidths((cur) => ({ ...cur, [k]: clamp(w, specRef.current[k]) })), []);
  const reset = useCallback((k: K) => set(k, specRef.current[k].initial), [set]);
  return { widths, set, reset };
}

function clamp(v: number, s: ColSpec) {
  return Math.round(Math.min(s.max, Math.max(s.min, v)));
}

/**
 * Thanh kéo dọc giữa hai cột. direction = 1: kéo sang phải làm cột bên trái rộng ra;
 * -1: kéo sang phải làm cột bên phải hẹp lại. Bấm đúp để về mặc định.
 */
export function ResizeHandle({
  width,
  onResize,
  onReset,
  direction,
  label,
}: {
  width: number;
  onResize: (w: number) => void;
  onReset: () => void;
  direction: 1 | -1;
  label: string;
}) {
  const [dragging, setDragging] = useState(false);

  function start(e: React.PointerEvent) {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = width;
    setDragging(true);
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const move = (ev: PointerEvent) => onResize(w0 + direction * (ev.clientX - x0));
    const up = () => {
      setDragging(false);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      tabIndex={0}
      title={`${label} (kéo để đổi độ rộng, bấm đúp để về mặc định)`}
      onPointerDown={start}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onResize(width - 16 * direction);
        if (e.key === "ArrowRight") onResize(width + 16 * direction);
      }}
      className="group relative z-10 cursor-col-resize touch-none outline-none"
    >
      <span
        className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors duration-100 ${
          dragging ? "w-0.5 bg-accent" : "bg-line group-hover:w-0.5 group-hover:bg-accent group-focus-visible:bg-accent"
        }`}
      />
      <span
        className={`absolute top-1/2 left-1/2 h-8 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-100 ${
          dragging ? "bg-accent" : "bg-panel-3 group-hover:bg-accent"
        }`}
      />
    </div>
  );
}
