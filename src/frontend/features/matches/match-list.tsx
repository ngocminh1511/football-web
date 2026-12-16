"use client";
import { useState } from "react";
import { statusGroup } from "@/shared/constants";
import type { MatchListItem } from "@/shared/types";
import { vnTime } from "../../lib/format";
import { Icon, Monogram, StarToggle } from "../../components";

export interface LeagueGroup {
  id: number | null;
  name: string;
  color: string | null;
  starred: boolean;
  matches: MatchListItem[];
}

const SHORT_STATUS: Record<number, string> = {
  1: "H1",
  2: "HT",
  3: "H2",
  4: "HP",
  5: "Pen",
  [-1]: "FT",
  [-10]: "Hủy",
  [-11]: "Chưa định",
  [-12]: "Dừng",
  [-13]: "Tạm dừng",
  [-14]: "Hoãn",
};

/** Nhãn trạng thái gọn: H1/HT/H2 màu xanh khi đang đá, FT khi xong, Hoãn màu vàng. */
export function StatusText({ m, upcoming = "" }: { m: MatchListItem; upcoming?: string }) {
  const g = statusGroup(m.status);
  const label = SHORT_STATUS[m.status] ?? `Mã ${m.status}`;
  if (g === "live") return <span className="tabular live-pulse font-bold text-good">{label}</span>;
  if (g === "finished") return <span className="text-mute">{label}</span>;
  if (g === "other") return <span className="font-semibold text-warn">{label}</span>;
  return <span className="text-mute">{upcoming}</span>;
}

function hasScore(m: MatchListItem) {
  return m.home_score !== null && m.away_score !== null;
}

/** Đội thắng in đậm, đội thua mờ đi khi trận đã có tỷ số. */
function teamCls(m: MatchListItem, side: "home" | "away") {
  if (!hasScore(m) || statusGroup(m.status) === "upcoming") return "text-ink";
  const a = side === "home" ? m.home_score! : m.away_score!;
  const b = side === "home" ? m.away_score! : m.home_score!;
  return a > b ? "font-bold text-ink" : a < b ? "text-mute" : "text-ink";
}

/** Nhãn giải trên từng dòng (khi xếp theo giờ, không còn tiêu đề nhóm giải). */
function LeagueTag({ m }: { m: MatchListItem }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-mute" title={m.league_name}>
      <span className="h-3 w-0.5 shrink-0 rounded" style={{ background: m.league_color ?? "var(--color-outline)" }} />
      <span className="truncate">{m.league_short ?? m.league_name}</span>
      {m.league_starred && <Icon name="star" size={11} filled className="shrink-0 text-star" />}
    </span>
  );
}

function Rank({ r }: { r: string | null }) {
  return r ? <span className="tabular ml-1 text-[11px] text-mute">[{r}]</span> : null;
}

/** Dòng trận cho điện thoại: cột giờ, hai đội, tỷ số, sao theo dõi. */
function MatchCard({
  m,
  onOpen,
  onFollow,
  selected,
  showLeague,
}: {
  m: MatchListItem;
  onOpen: (id: number) => void;
  onFollow?: (m: MatchListItem) => void;
  selected: boolean;
  showLeague?: boolean;
}) {
  const g = statusGroup(m.status);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(m.id)}
      onKeyDown={(e) => e.key === "Enter" && onOpen(m.id)}
      className={`flex w-full cursor-pointer items-stretch border-t border-line text-left transition-colors duration-100 first:border-t-0 ${selected ? "bg-accent/10" : "active:bg-panel-2"}`}
    >
      <div className="tabular flex w-[52px] shrink-0 flex-col items-center justify-center py-2.5 text-[11px] leading-4">
        <span className={`text-[12px] font-semibold ${g === "live" ? "text-mute" : "text-ink/90"}`}>{vnTime(m.kickoff_utc)}</span>
        <StatusText m={m} />
        {m.analysis_scheduled && (
          <span title="Đã hẹn nhận định" className="mt-0.5 text-primary">
            <Icon name="clock" size={12} />
          </span>
        )}
      </div>
      <div className="my-2 w-px bg-line" />
      <div className="min-w-0 flex-1 space-y-1 py-2.5 pl-2.5 text-[13.5px]">
        {showLeague && <LeagueTag m={m} />}
        {(["home", "away"] as const).map((s) => (
          <div key={s} className="flex items-center gap-1.5">
            <Monogram name={s === "home" ? m.home_name : m.away_name} />
            <span className={`truncate ${teamCls(m, s)}`}>{s === "home" ? m.home_name : m.away_name}</span>
            <Rank r={s === "home" ? m.home_rank : m.away_rank} />
          </div>
        ))}
      </div>
      <div className="tabular flex w-9 shrink-0 flex-col items-end justify-center gap-1 py-2.5 pr-2 text-[14px] font-bold">
        {hasScore(m) ? (
          <>
            <span className={g === "live" ? "text-good" : teamCls(m, "home")}>{m.home_score}</span>
            <span className={g === "live" ? "text-good" : teamCls(m, "away")}>{m.away_score}</span>
          </>
        ) : null}
      </div>
      {onFollow && (
        <>
          <div className="my-2.5 w-px bg-line" />
          <div className="flex w-10 shrink-0 items-center justify-center">
            <StarToggle on={m.is_pinned} onClick={() => onFollow(m)} />
          </div>
        </>
      )}
    </div>
  );
}

/** Dòng bảng cho máy tính. */
function MatchRow({
  m,
  onOpen,
  onFollow,
  selected,
  showLeague,
}: {
  m: MatchListItem;
  onOpen: (id: number) => void;
  onFollow?: (m: MatchListItem) => void;
  selected: boolean;
  showLeague?: boolean;
}) {
  const g = statusGroup(m.status);
  const ht = m.home_half_score !== null && m.away_half_score !== null ? `${m.home_half_score}-${m.away_half_score}` : "–";
  const corners = g !== "upcoming" && m.home_corners !== null && m.away_corners !== null ? `${m.home_corners}-${m.away_corners}` : "–";
  return (
    <tr
      onClick={() => onOpen(m.id)}
      className={`h-[35px] cursor-pointer border-t border-line text-[13px] transition-colors duration-100 ${selected ? "bg-accent/15" : "hover:bg-panel-mid"}`}
    >
      <td className="w-9 pl-3">{onFollow && <StarToggle on={m.is_pinned} size={16} onClick={() => onFollow(m)} />}</td>
      <td className="tabular w-14 px-2 font-semibold">{vnTime(m.kickoff_utc)}</td>
      <td className="w-16 px-2 text-xs">
        <span className="inline-flex items-center gap-1">
          <StatusText m={m} upcoming="Chưa đá" />
          {m.analysis_scheduled && (
            <span title="Đã hẹn nhận định" className="text-primary">
              <Icon name="clock" size={12} />
            </span>
          )}
        </span>
      </td>
      {showLeague && (
        <td className="px-2">
          <LeagueTag m={m} />
        </td>
      )}
      <td className={`truncate px-2 ${teamCls(m, "home")}`}>
        {m.home_name}
        <Rank r={m.home_rank} />
      </td>
      <td className={`tabular w-16 px-2 text-center font-bold ${g === "live" ? "text-good" : ""}`}>
        {hasScore(m) ? `${m.home_score} - ${m.away_score}` : <span className="font-normal text-mute">–</span>}
      </td>
      <td className={`truncate px-2 ${teamCls(m, "away")}`}>
        {m.away_name}
        <Rank r={m.away_rank} />
      </td>
      <td className="tabular w-14 px-2 text-center text-xs text-mute">{ht}</td>
      <td className="tabular w-14 px-2 pr-3 text-center text-xs text-mute">{corners}</td>
    </tr>
  );
}

function GroupHeader({
  g,
  open,
  onToggle,
  onStar,
  byTime,
}: {
  g: LeagueGroup;
  open: boolean;
  onToggle: () => void;
  onStar?: (leagueId: number, starred: boolean) => void;
  /** Nhóm theo giờ đá: không có màu giải và nút gắn sao. */
  byTime?: boolean;
}) {
  return (
    <div className="flex w-full items-center gap-2 bg-panel-mid px-3 py-2 text-[13px]">
      {byTime ? (
        <Icon name="clock" size={14} className="shrink-0 text-mute" />
      ) : (
        <span className="h-4 w-1 shrink-0 rounded" style={{ background: g.color ?? "var(--color-outline)" }} />
      )}
      <button onClick={onToggle} className="flex min-w-0 items-center gap-2 text-left">
        <span className="truncate font-semibold">{g.name}</span>
      </button>
      {!byTime && onStar && g.id !== null && g.id > 0 ? (
        <button
          onClick={() => onStar(g.id!, !g.starred)}
          className={`transition-colors duration-100 ${g.starred ? "text-star" : "text-outline hover:text-star"}`}
          title={g.starred ? "Bỏ gắn sao giải" : "Gắn sao giải (lên đầu danh sách, vào Trận đáng chú ý)"}
        >
          <Icon name="star" size={15} filled={g.starred} />
        </button>
      ) : null}
      <button onClick={onToggle} className="ml-auto flex items-center gap-1.5 text-xs text-mute" aria-label={open ? "Thu gọn" : "Mở rộng"}>
        <span className="tabular">{g.matches.length}</span>
        <Icon name="chevronDown" size={14} className={`transition-transform duration-150 ${open ? "" : "-rotate-90"}`} />
      </button>
    </div>
  );
}

export function MatchGroups({
  groups,
  onOpen,
  selectedId,
  defaultOpen,
  desktop,
  onStar,
  onFollow,
  byTime = false,
}: {
  /** Nhóm theo giờ đá (mỗi dòng có nhãn giải) thay cho nhóm theo giải. */
  byTime?: boolean;
  onStar?: (leagueId: number, starred: boolean) => void;
  onFollow?: (m: MatchListItem) => void;
  groups: LeagueGroup[];
  onOpen: (id: number) => void;
  selectedId: number | null;
  defaultOpen: (g: LeagueGroup, index: number) => boolean;
  desktop: boolean;
}) {
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const keyOf = (g: LeagueGroup) => `${byTime ? "h" : "l"}${g.id}`;
  const cols = byTime ? 9 : 8;
  if (desktop) {
    return (
      <div className="overflow-hidden rounded-xl border border-line bg-panel">
        <table className="w-full table-fixed">
          <colgroup>
            <col className="w-9" />
            <col className="w-14" />
            <col className="w-20" />
            {byTime && <col className="w-32" />}
            <col />
            <col className="w-16" />
            <col />
            <col className="w-14" />
            <col className="w-16" />
          </colgroup>
          <thead>
            <tr className="h-8 text-left text-[11px] font-medium text-mute">
              <th className="pl-3 font-medium">
                <Icon name="star" size={13} />
              </th>
              <th className="px-2 font-medium">Giờ</th>
              <th className="px-2 font-medium">TT</th>
              {byTime && <th className="px-2 font-medium">Giải</th>}
              <th className="px-2 font-medium">Chủ</th>
              <th className="px-2 text-center font-medium">Tỷ số</th>
              <th className="px-2 font-medium">Khách</th>
              <th className="px-2 text-center font-medium">HT</th>
              <th className="px-2 pr-3 text-center font-medium">Góc</th>
            </tr>
          </thead>
          {groups.map((g, i) => {
            const key = keyOf(g);
            const open = toggled[key] ?? defaultOpen(g, i);
            return (
              <tbody key={key}>
                <tr className="border-t border-line">
                  <td colSpan={cols} className="p-0">
                    <GroupHeader g={g} open={open} onStar={onStar} byTime={byTime} onToggle={() => setToggled((t) => ({ ...t, [key]: !open }))} />
                  </td>
                </tr>
                {open &&
                  g.matches.map((m) => (
                    <MatchRow key={m.id} m={m} onOpen={onOpen} onFollow={onFollow} selected={m.id === selectedId} showLeague={byTime} />
                  ))}
              </tbody>
            );
          })}
        </table>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {groups.map((g, i) => {
        const key = keyOf(g);
        const open = toggled[key] ?? defaultOpen(g, i);
        return (
          <div key={key} className="overflow-hidden rounded-xl border border-line bg-panel">
            <GroupHeader g={g} open={open} onStar={onStar} byTime={byTime} onToggle={() => setToggled((t) => ({ ...t, [key]: !open }))} />
            {open && (
              <div className="border-t border-line">
                {g.matches.map((m) => (
                  <MatchCard key={m.id} m={m} onOpen={onOpen} onFollow={onFollow} selected={m.id === selectedId} showLeague={byTime} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
