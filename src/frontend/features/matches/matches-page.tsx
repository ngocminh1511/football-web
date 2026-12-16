"use client";
import { matchesQuery } from "@/shared/text";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import type { MatchListItem, MatchListResponse } from "@/shared/types";
import { useApi } from "../../lib/use-api";
import { api } from "../../lib/api";
import { useIsDesktop } from "../../lib/use-media";
import { stepsForRange, useDataLoader } from "../../lib/use-data-loader";
import { vnDate, vnHour } from "../../lib/format";
import { statusGroup } from "@/shared/constants";
import { BottomSheet, Button, Chip, ErrorBox, Icon, LoadProgress, ResizeHandle, SettingsLink, Spinner, inputCls, useColumnWidths } from "../../components";
import { MatchDetailView } from "../match-detail";
import { DateNav, DatePickerButton, DateStrip } from "./date-strip";
import {
  DEFAULT_FILTERS,
  FiltersPanel,
  HourChips,
  LeagueList,
  StatusChips,
  ViewChips,
  filterCount,
  hidesFinished,
  matchesStatus,
  useListView,
  type LeagueOption,
  type MatchFilters,
} from "./filters";
import { MatchGroups, type LeagueGroup } from "./match-list";

/** Theo dõi trận / gắn sao giải: cập nhật tại chỗ rồi gọi API. */
export function useMatchActions(data: MatchListResponse | null, setData: (d: MatchListResponse) => void, reload: () => void) {
  async function star(leagueId: number, starred: boolean) {
    if (data) setData({ ...data, matches: data.matches.map((m) => (m.league_id === leagueId ? { ...m, league_starred: starred } : m)) });
    await api("/api/settings/leagues", { method: "PUT", json: { id: leagueId, is_starred: starred } }).catch(() => {});
    reload();
  }
  async function follow(m: MatchListItem) {
    const pinned = !m.is_pinned;
    if (data) setData({ ...data, matches: data.matches.map((x) => (x.id === m.id ? { ...x, is_pinned: pinned } : x)) });
    await api(`/api/matches/${m.id}/pin`, { method: "POST", json: { pinned } }).catch(() => reload());
  }
  return { star, follow };
}

/**
 * Danh sách trận. mode "live": chỉ trận đang đá hôm nay, tự làm mới mỗi phút.
 * Máy tính: cột giải | bảng trận | khung chi tiết. Điện thoại: danh sách, chạm để mở trang chi tiết.
 */
export function MatchesPage({ mode = "all" }: { mode?: "all" | "live" }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const desktop = useIsDesktop();
  const live = mode === "live";
  const date = live ? vnDate() : (params.get("date") ?? vnDate());
  const selected = params.get("m") ? Number(params.get("m")) : null;
  const [filters, setFilters] = useState<MatchFilters>({ ...DEFAULT_FILTERS, status: live ? "live" : "all" });
  const [sheet, setSheet] = useState(false);
  const [view, setView] = useListView();
  const { data, setData, error, loading, reload } = useApi<MatchListResponse>(`/api/matches?date=${date}${live ? "&live=1" : ""}`);
  const loader = useDataLoader();
  // Độ rộng cột trái (giải) và cột phải (chi tiết trận) trên máy tính; cột giữa lấy phần còn lại.
  const cols = useColumnWidths("matches.columns", {
    left: { initial: 260, min: 180, max: 480 },
    right: { initial: 460, min: 340, max: 1000 },
  });
  const { star, follow } = useMatchActions(data, setData, () => void reload());

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => void reload(), 60_000);
    return () => clearInterval(t);
  }, [live, reload]);

  // Tải tay lịch và chỉ số của ngày đang xem (thay cho việc nền tự động khi chạy ở máy).
  const loadThisDay = () => loader.run(stepsForRange(date, date, { schedule: true, stats: true }), () => void reload());

  const setParam = (p: Record<string, string | null>) => {
    const u = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(p)) v === null ? u.delete(k) : u.set(k, v);
    router.replace(`${path}?${u.toString()}`, { scroll: false });
  };

  const open = (id: number) => {
    if (desktop) setParam({ m: String(id) });
    else router.push(`/matches/${id}`);
  };

  const all = useMemo(() => data?.matches ?? [], [data]);
  const leagues = useMemo<LeagueOption[]>(() => {
    const map = new Map<number, LeagueOption>();
    for (const m of all) {
      if (m.league_id === null) continue;
      const e = map.get(m.league_id) ?? { id: m.league_id, name: m.league_name, color: m.league_color, starred: m.league_starred, count: 0 };
      e.count++;
      map.set(m.league_id, e);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [all]);

  // Lọc mọi thứ trừ trạng thái (để chip trạng thái đếm đúng), rồi mới lọc trạng thái.
  const base = useMemo(() => {
    const q = filters.q.trim();
    return all.filter((m) => {
      const h = vnHour(m.kickoff_utc);
      if (h < filters.hourFrom || h >= filters.hourTo) return false;
      if (filters.leagueIds.length && (m.league_id === null || !filters.leagueIds.includes(m.league_id))) return false;
      if (q && !matchesQuery(q, m.home_name, m.away_name, m.league_name, m.league_short)) return false;
      return true;
    });
  }, [all, filters.q, filters.hourFrom, filters.hourTo, filters.leagueIds]);
  const byStatus = useMemo(() => base.filter((m) => matchesStatus(m, filters.status)), [base, filters.status]);
  // Trận đã kết thúc chỉ hiện khi bật "Hiện trận đã kết thúc" (hoặc chọn chip Kết thúc).
  const hideFinished = !live && hidesFinished(view, filters.status);
  const canHideFinished = !live && (filters.status === "all" || filters.status === "followed");
  const finishedCount = useMemo(() => byStatus.filter((m) => statusGroup(m.status) === "finished").length, [byStatus]);
  const filtered = useMemo(
    () => (hideFinished ? byStatus.filter((m) => statusGroup(m.status) !== "finished") : byStatus),
    [byStatus, hideFinished],
  );
  const byTime = view.sortBy === "time";

  const groups = useMemo<LeagueGroup[]>(() => {
    if (byTime) {
      // Nhóm theo giờ đá (giờ Việt Nam); cùng giờ thì giải gắn sao, ưu tiên cao trước.
      const sorted = [...filtered].sort(
        (a, b) =>
          Date.parse(a.kickoff_utc) - Date.parse(b.kickoff_utc) ||
          Number(b.league_starred) - Number(a.league_starred) ||
          b.league_priority - a.league_priority ||
          a.league_name.localeCompare(b.league_name),
      );
      const byHour = new Map<number, LeagueGroup>();
      for (const m of sorted) {
        const h = vnHour(m.kickoff_utc);
        const g = byHour.get(h) ?? { id: h, name: `${String(h).padStart(2, "0")}:00`, color: null, starred: false, matches: [] };
        g.matches.push(m);
        byHour.set(h, g);
      }
      return [...byHour.values()];
    }
    const byLeague = new Map<number | null, LeagueGroup & { priority: number }>();
    for (const m of filtered) {
      const g = byLeague.get(m.league_id) ?? {
        id: m.league_id,
        name: m.league_name,
        color: m.league_color,
        starred: m.league_starred,
        priority: m.league_priority,
        matches: [] as MatchListItem[],
      };
      g.matches.push(m);
      byLeague.set(m.league_id, g);
    }
    return [...byLeague.values()].sort((a, b) => Number(b.starred) - Number(a.starred) || b.priority - a.priority || a.name.localeCompare(b.name));
  }, [filtered, byTime]);

  const nFilters = filterCount(filters);
  // Mở sẵn: giải gắn sao, ba nhóm đầu, hoặc khi đang lọc/tìm còn ít trận.
  // Xếp theo giờ: mở hết.
  const defaultOpen = (g: LeagueGroup, i: number) => byTime || g.starred || i < 3 || filtered.length <= 60 || filters.status !== "all";

  const alerts = data?.alerts.map((a, i) => (
    <div key={i} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${a.level === "error" ? "border-bad/30 bg-bad-container/30 text-bad" : "border-warn/30 bg-warn-container/30 text-warn"}`}>
      <Icon name="clock" size={14} /> {a.message}
    </div>
  ));

  const emptyText = live
    ? "Hiện không có trận nào đang đá."
    : all.length === 0
      ? "Chưa có trận cho ngày này. Bấm “Tải dữ liệu” để lấy từ iSports (khoảng 1–2 phút)."
      : "Không có trận khớp bộ lọc.";

  const body = (
    <div className="space-y-2.5">
      {alerts}
      {!live && (
        <>
          <LoadProgress {...loader} maxLog={4} />
          {data && !data.hasStarred && all.length > 0 && (
            <div className="rounded-xl border border-dashed border-line px-3 py-2.5 text-xs text-mute">
              Bấm ☆ cạnh tên giải hay xem để gắn sao: giải đó lên đầu danh sách và trận sắp đá của nó hiện ở trang Dự đoán.
            </div>
          )}
        </>
      )}
      {error && <ErrorBox message={error} />}
      {loading && !data && (
        <div className="flex items-center gap-2 p-4 text-sm text-mute">
          <Spinner /> Đang tải trận…
        </div>
      )}
      {!loading && data && filtered.length === 0 && (
        <div className="space-y-3 rounded-xl border border-dashed border-line p-6 text-center text-sm text-mute">
          <p>{emptyText}</p>
          {!live && all.length === 0 && !loader.running && (
            <Button size="sm" variant="primary" onClick={loadThisDay}>
              <Icon name="download" size={14} /> Tải dữ liệu ngày này
            </Button>
          )}
        </div>
      )}
      {groups.length > 0 && <MatchGroups
          groups={groups}
          onOpen={open}
          selectedId={selected}
          defaultOpen={defaultOpen}
          desktop={desktop}
          onStar={star}
          onFollow={follow}
          byTime={byTime}
        />}
    </div>
  );

  const loadButtons = (
    <div className="flex items-center gap-1.5">
      <Button size="sm" variant="ghost" onClick={() => reload()} title="Tải lại danh sách">
        <Icon name="refresh" size={14} /> Tải lại
      </Button>
      {!live &&
        (loader.running ? (
          <Button size="sm" variant="soft" onClick={loader.stop}>
            Dừng tải
          </Button>
        ) : (
          <Button size="sm" variant="soft" onClick={loadThisDay} title="Lấy lịch và chỉ số của ngày này từ iSports">
            <Icon name="download" size={14} /> Tải dữ liệu<span className="hidden lg:inline"> ngày này</span>
          </Button>
        ))}
    </div>
  );

  if (desktop) {
    return (
      <div
        className="grid h-[calc(100dvh-3rem)]"
        style={{ gridTemplateColumns: `${cols.widths.left}px 9px minmax(360px,1fr) 9px ${cols.widths.right}px` }}
      >
        <aside className="thin-scroll -mr-[9px] overflow-y-auto p-3 pr-[21px]">
          <LeagueList leagues={leagues} selected={filters.leagueIds} onChange={(ids) => setFilters({ ...filters, leagueIds: ids })} onStar={star} />
        </aside>
        <ResizeHandle width={cols.widths.left} onResize={(w) => cols.set("left", w)} onReset={() => cols.reset("left")} direction={1} label="Độ rộng cột giải đấu" />
        <div className="thin-scroll min-w-0 space-y-3 overflow-y-auto p-4">
          {live ? (
            <h1 className="flex items-center gap-2 text-xl font-bold">
              <span className="live-pulse h-2.5 w-2.5 rounded-full bg-good" /> Đang đá <span className="tabular text-mute">({filtered.length})</span>
            </h1>
          ) : (
            <DateStrip value={date} onChange={(d) => setParam({ date: d, m: null })} />
          )}
          <div className="space-y-2.5 rounded-xl border border-line bg-panel p-3">
            <StatusChips value={filters.status} onChange={(s) => setFilters({ ...filters, status: s })} all={base} />
            <div className="flex flex-wrap items-center gap-2">
              <HourChips value={filters} onChange={(p) => setFilters({ ...filters, ...p })} />
              <div className="relative ml-auto w-56">
                <Icon name="search" size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-mute" />
                <input className={`${inputCls} h-8 pl-8 text-xs`} placeholder="Tìm đội…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
              </div>
              {nFilters > 0 && (
                <button className="text-xs text-primary" onClick={() => setFilters({ ...DEFAULT_FILTERS, status: filters.status })}>
                  Xóa lọc
                </button>
              )}
            </div>
            {!live && <ViewChips value={view} onChange={setView} finished={canHideFinished ? finishedCount : 0} />}
          </div>
          <div className="flex items-center justify-between text-xs text-mute">
            <span className="tabular-nums">
              {filtered.length} / {all.length} trận {loading && data && <Spinner className="ml-1 h-3 w-3" />}
            </span>
            {loadButtons}
          </div>
          {body}
        </div>
        <ResizeHandle width={cols.widths.right} onResize={(w) => cols.set("right", w)} onReset={() => cols.reset("right")} direction={-1} label="Độ rộng khung chi tiết trận" />
        <div className="thin-scroll min-w-0 overflow-y-auto bg-panel/40">
          {selected ? (
            <MatchDetailView key={selected} id={selected} embedded onClose={() => setParam({ m: null })} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-mute">
              <Icon name="ball" size={32} className="text-panel-3" />
              Chọn một trận để xem chi tiết.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="sticky top-0 z-20 space-y-2 border-b border-line bg-bg/95 px-3 pt-2 pb-2.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          {live ? (
            <h1 className="flex items-center gap-2 py-1.5 text-lg font-bold">
              <span className="live-pulse h-2.5 w-2.5 rounded-full bg-good" /> Đang đá <span className="tabular">({filtered.length})</span>
            </h1>
          ) : (
            <DateNav value={date} onChange={(d) => setParam({ date: d })} />
          )}
          <div className="flex items-center">
            {!live && <DatePickerButton value={date} onChange={(d) => setParam({ date: d })} />}
            <button
              onClick={() => setSheet(true)}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-mute hover:bg-panel-2 hover:text-ink"
              aria-label="Bộ lọc"
            >
              <Icon name="filter" size={20} />
              {nFilters > 0 && <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-accent" />}
            </button>
            <SettingsLink />
          </div>
        </div>
        {!live && <StatusChips value={filters.status} onChange={(s) => setFilters({ ...filters, status: s })} all={base} />}
        {!live && <ViewChips value={view} onChange={setView} finished={canHideFinished ? finishedCount : 0} />}
      </div>
      <div className="space-y-2 px-3 pt-2.5 pb-4">
        {!live && (
          <div className="flex items-center justify-between text-xs text-mute">
            <span className="tabular-nums">
              {filtered.length} / {all.length} trận {loading && data && <Spinner className="ml-1 h-3 w-3" />}
            </span>
            {loadButtons}
          </div>
        )}
        {filters.q && (
          <Chip active onClick={() => setFilters({ ...filters, q: "" })}>
            “{filters.q}” <Icon name="close" size={12} />
          </Chip>
        )}
        {body}
      </div>
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="Bộ lọc">
        <FiltersPanel value={filters} onChange={setFilters} leagues={leagues} onStar={star} />
      </BottomSheet>
    </div>
  );
}
