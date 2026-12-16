"use client";
import { matchesQuery } from "@/shared/text";
import { useEffect, useState } from "react";
import { statusGroup, type StatusGroup } from "@/shared/constants";
import type { MatchListItem } from "@/shared/types";
import { Chip, Icon, StarToggle, inputCls } from "../../components";

export type StatusFilter = StatusGroup | "all" | "followed";

export interface MatchFilters {
  q: string;
  status: StatusFilter;
  hourFrom: number;
  hourTo: number;
  /** Rỗng = mọi giải. */
  leagueIds: number[];
}

export const DEFAULT_FILTERS: MatchFilters = { q: "", status: "all", hourFrom: 0, hourTo: 24, leagueIds: [] };

/** Cách xem danh sách (lưu trong trình duyệt): nhóm theo giải hoặc theo giờ đá; có hiện trận đã kết thúc không. */
export interface ListView {
  sortBy: "league" | "time";
  showFinished: boolean;
}

export const DEFAULT_VIEW: ListView = { sortBy: "league", showFinished: false };
const VIEW_KEY = "matches.view";

export function useListView(): [ListView, (v: ListView) => void] {
  const [view, setView] = useState<ListView>(DEFAULT_VIEW);
  useEffect(() => {
    try {
      setView({ ...DEFAULT_VIEW, ...(JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}") as Partial<ListView>) });
    } catch {
      /* bản lưu hỏng: dùng mặc định */
    }
  }, []);
  const save = (v: ListView) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify(v));
    } catch {
      /* trình duyệt chặn lưu: vẫn đổi trong phiên này */
    }
  };
  return [view, save];
}

/** Ẩn trận đã kết thúc khi đang xem "Tất cả" hoặc "Theo dõi" mà chưa bật "Hiện trận đã kết thúc". */
export function hidesFinished(view: ListView, status: StatusFilter): boolean {
  return !view.showFinished && (status === "all" || status === "followed");
}

/** Chọn xếp theo giải / theo giờ, và bật hiện trận đã kết thúc. */
export function ViewChips({ value, onChange, finished }: { value: ListView; onChange: (v: ListView) => void; finished: number }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Chip active={value.sortBy === "league"} onClick={() => onChange({ ...value, sortBy: "league" })}>
        Theo giải
      </Chip>
      <Chip active={value.sortBy === "time"} onClick={() => onChange({ ...value, sortBy: "time" })}>
        <Icon name="clock" size={12} /> Theo giờ
      </Chip>
      {finished > 0 && (
        <Chip active={value.showFinished} onClick={() => onChange({ ...value, showFinished: !value.showFinished })}>
          {value.showFinished ? "Ẩn" : "Hiện"} trận đã kết thúc <span className="tabular opacity-80">{finished}</span>
        </Chip>
      )}
    </div>
  );
}

export interface LeagueOption {
  id: number;
  name: string;
  color: string | null;
  starred: boolean;
  count: number;
}

const STATUS_OPTIONS: { v: StatusFilter; label: string }[] = [
  { v: "all", label: "Tất cả" },
  { v: "followed", label: "Theo dõi" },
  { v: "live", label: "Đang đá" },
  { v: "upcoming", label: "Chưa đá" },
  { v: "finished", label: "Kết thúc" },
  { v: "other", label: "Hoãn/hủy" },
];

export const HOUR_PRESETS = [
  { label: "Cả ngày", from: 0, to: 24 },
  { label: "0–6h", from: 0, to: 6 },
  { label: "6–12h", from: 6, to: 12 },
  { label: "12–18h", from: 12, to: 18 },
  { label: "18–24h", from: 18, to: 24 },
];

export function matchesStatus(m: MatchListItem, s: StatusFilter): boolean {
  if (s === "all") return true;
  if (s === "followed") return m.is_pinned;
  return statusGroup(m.status) === s;
}

export function filterCount(f: MatchFilters): number {
  return (f.q ? 1 : 0) + (f.hourFrom !== 0 || f.hourTo !== 24 ? 1 : 0) + (f.leagueIds.length ? 1 : 0);
}

/** Dải chip trạng thái kèm số trận. */
export function StatusChips({ value, onChange, all }: { value: StatusFilter; onChange: (s: StatusFilter) => void; all: MatchListItem[] }) {
  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto" data-no-swipe>
      {STATUS_OPTIONS.map((o) => {
        const n = all.filter((m) => matchesStatus(m, o.v)).length;
        if (n === 0 && o.v !== "all" && o.v !== value) return null;
        return (
          <Chip key={o.v} active={value === o.v} onClick={() => onChange(o.v)}>
            {o.v === "live" && <span className="live-pulse h-1.5 w-1.5 rounded-full bg-good" />}
            <span className={o.v === "live" && value !== o.v ? "text-good" : ""}>{o.label}</span>
            <span className="tabular opacity-80">{n}</span>
          </Chip>
        );
      })}
    </div>
  );
}

export function HourChips({ value, onChange }: { value: MatchFilters; onChange: (p: Partial<MatchFilters>) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {HOUR_PRESETS.map((h) => (
        <Chip key={h.label} active={value.hourFrom === h.from && value.hourTo === h.to} onClick={() => onChange({ hourFrom: h.from, hourTo: h.to })}>
          {h.label}
        </Chip>
      ))}
    </div>
  );
}

function LeagueItem({
  l,
  checked,
  onToggle,
  onStar,
}: {
  l: LeagueOption;
  checked: boolean;
  onToggle: () => void;
  onStar?: (id: number, starred: boolean) => void;
}) {
  return (
    <div className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] transition-colors duration-100 ${checked ? "bg-panel-2" : "hover:bg-panel"}`}>
      <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <span
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${checked ? "border-accent bg-accent text-on-accent" : "border-outline"}`}
        >
          {checked && (
            <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m2.5 6 2.5 2.5 4.5-5" />
            </svg>
          )}
        </span>
        <span className="h-3 w-0.5 shrink-0 rounded" style={{ background: l.color ?? "var(--color-line)" }} />
        <span className={`truncate ${checked ? "font-semibold text-ink" : "text-ink/90"}`}>{l.name}</span>
      </button>
      {onStar && (
        <span className={l.starred ? "" : "opacity-0 group-hover:opacity-100"}>
          <StarToggle on={l.starred} size={14} onClick={() => onStar(l.id, !l.starred)} title={l.starred ? "Bỏ gắn sao giải" : "Gắn sao giải"} />
        </span>
      )}
      <span className="tabular w-6 text-right text-xs text-mute">{l.count}</span>
    </div>
  );
}

/** Cây giải đấu: giải gắn sao trước, rồi các giải khác. */
export function LeagueList({
  leagues,
  selected,
  onChange,
  onStar,
}: {
  leagues: LeagueOption[];
  selected: number[];
  onChange: (ids: number[]) => void;
  onStar?: (id: number, starred: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const shown = leagues.filter((l) => matchesQuery(q, l.name));
  const starred = shown.filter((l) => l.starred);
  const others = shown.filter((l) => !l.starred);
  const toggle = (id: number) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div className="space-y-3">
      <div className="relative">
        <Icon name="search" size={16} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-mute" />
        <input className={`${inputCls} h-9 pl-8`} placeholder="Tìm giải đấu…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {starred.length > 0 && (
        <div>
          <div className="mb-1 flex items-center justify-between px-1 text-xs font-semibold text-star">
            <span className="flex items-center gap-1">
              <Icon name="star" size={14} filled /> Giải gắn sao
            </span>
            <span className="tabular text-mute">{starred.length}</span>
          </div>
          {starred.map((l) => (
            <LeagueItem key={l.id} l={l} checked={selected.includes(l.id)} onToggle={() => toggle(l.id)} onStar={onStar} />
          ))}
        </div>
      )}
      {others.length > 0 && (
        <div className={starred.length ? "border-t border-line pt-3" : ""}>
          <div className="mb-1 px-1 text-xs text-mute">Giải khác</div>
          {others.map((l) => (
            <LeagueItem key={l.id} l={l} checked={selected.includes(l.id)} onToggle={() => toggle(l.id)} onStar={onStar} />
          ))}
        </div>
      )}
      {shown.length === 0 && <p className="px-1 text-xs text-mute">Không có giải phù hợp.</p>}
      {selected.length > 0 && (
        <button className="px-1 text-xs text-primary" onClick={() => onChange([])}>
          Bỏ chọn {selected.length} giải
        </button>
      )}
    </div>
  );
}

/** Bộ lọc đầy đủ (ngăn kéo trên điện thoại). */
export function FiltersPanel({
  value,
  onChange,
  leagues,
  onStar,
}: {
  value: MatchFilters;
  onChange: (f: MatchFilters) => void;
  leagues: LeagueOption[];
  onStar?: (id: number, starred: boolean) => void;
}) {
  const set = (p: Partial<MatchFilters>) => onChange({ ...value, ...p });
  return (
    <div className="space-y-4">
      <input className={inputCls} placeholder="Tìm đội hoặc giải…" value={value.q} onChange={(e) => set({ q: e.target.value })} />
      <div>
        <div className="mb-1.5 text-xs text-mute">Khung giờ (giờ Việt Nam)</div>
        <HourChips value={value} onChange={set} />
      </div>
      <div>
        <div className="mb-1.5 text-xs text-mute">Giải</div>
        <LeagueList leagues={leagues} selected={value.leagueIds} onChange={(ids) => set({ leagueIds: ids })} onStar={onStar} />
      </div>
      <button className="text-xs text-primary" onClick={() => onChange({ ...DEFAULT_FILTERS, status: value.status })}>
        Xóa bộ lọc
      </button>
    </div>
  );
}
