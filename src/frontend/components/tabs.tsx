"use client";
import { useRef, type ReactNode } from "react";

export interface TabDef {
  key: string;
  label: string;
}

/** Thanh tab; trên điện thoại vuốt ngang vùng nội dung để đổi tab. */
export function Tabs({
  tabs,
  active,
  onChange,
  children,
  extra,
}: {
  tabs: TabDef[];
  active: string;
  onChange: (k: string) => void;
  children: ReactNode;
  /** Nút phụ ở cuối thanh tab (vd. "Phân tích AI"). */
  extra?: ReactNode;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const idx = tabs.findIndex((t) => t.key === active);
  return (
    <div>
      <div className="no-scrollbar sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-line bg-bg/95 px-1 backdrop-blur">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-[13px] transition-colors duration-150 ${
              t.key === active ? "border-primary font-semibold text-ink" : "border-transparent text-mute hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
        {extra && <div className="sticky right-0 ml-auto flex shrink-0 items-center bg-bg/95 pl-2">{extra}</div>}
      </div>
      <div
        onTouchStart={(e) => (start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => {
          if (!start.current) return;
          const dx = e.changedTouches[0].clientX - start.current.x;
          const dy = e.changedTouches[0].clientY - start.current.y;
          start.current = null;
          // Chỉ đổi tab khi vuốt ngang rõ ràng (không lẫn với cuộn dọc hoặc cuộn bảng kèo).
          if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
          if ((e.target as HTMLElement).closest("[data-no-swipe]")) return;
          const next = dx < 0 ? idx + 1 : idx - 1;
          if (next >= 0 && next < tabs.length) onChange(tabs[next].key);
        }}
        className="pt-3"
      >
        {children}
      </div>
    </div>
  );
}
