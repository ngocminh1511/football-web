"use client";
import { useEffect, useRef } from "react";
import { DAY_RANGE } from "@/shared/constants";
import { addDays, dayLabel, vnDate } from "../../lib/format";
import { Icon } from "../../components";

const WEEKDAYS_LONG = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

/** "Thứ bảy, 12/12/2026". */
export function longDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS_LONG[d.getUTCDay()]}, ${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

function rangeDays(): string[] {
  const today = vnDate();
  return Array.from({ length: DAY_RANGE.to - DAY_RANGE.from + 1 }, (_, i) => addDays(today, DAY_RANGE.from + i));
}

/** Máy tính: dải chip ngày từ hôm qua đến 6 ngày tới, kèm ô chọn ngày bất kỳ. */
export function DateStrip({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const today = vnDate();
  const days = rangeDays();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("[data-active=true]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [value]);
  return (
    <div className="flex items-center gap-2">
      <div ref={ref} className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto" data-no-swipe>
        {days.map((d) => {
          const active = d === value;
          const name = d === today ? "Hôm nay" : d === addDays(today, -1) ? "Hôm qua" : d === addDays(today, 1) ? "Ngày mai" : dayLabel(d).split(" ")[0];
          return (
            <button
              key={d}
              data-active={active}
              onClick={() => onChange(d)}
              className={`h-7 shrink-0 rounded-full px-3 text-xs transition-colors duration-100 ${
                active ? "bg-accent font-semibold text-on-accent" : "border border-line bg-panel text-mute hover:bg-panel-2 hover:text-ink"
              }`}
            >
              {name} <span className="tabular">{d.slice(8, 10)}/{d.slice(5, 7)}</span>
            </button>
          );
        })}
      </div>
      <DatePickerButton value={value} onChange={onChange} />
    </div>
  );
}

/** Nút lịch: mở ô chọn ngày của trình duyệt. */
export function DatePickerButton({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <label className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-panel text-mute hover:bg-panel-2 hover:text-ink" title="Chọn ngày">
      <Icon name="calendar" size={18} />
      <input
        ref={input}
        type="date"
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={() => input.current?.showPicker?.()}
        className="absolute inset-0 cursor-pointer opacity-0"
        aria-label="Chọn ngày"
      />
    </label>
  );
}

/** Điện thoại: ‹ Thứ bảy, 12/12/2026 › */
export function DateNav({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const today = vnDate();
  return (
    <div className="flex min-w-0 items-center gap-1">
      <button className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-panel-2" aria-label="Ngày trước" onClick={() => onChange(addDays(value, -1))}>
        <Icon name="chevronLeft" size={20} />
      </button>
      <button className="font-head min-w-0 truncate text-[15px] font-bold" onClick={() => onChange(today)} title="Về hôm nay">
        {longDate(value)}
      </button>
      <button className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-panel-2" aria-label="Ngày sau" onClick={() => onChange(addDays(value, 1))}>
        <Icon name="chevronRight" size={20} />
      </button>
    </div>
  );
}
