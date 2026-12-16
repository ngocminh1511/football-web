import "server-only";
import { BATCH_FILL_HOURS, BATCH_MAX, FINISHED_STATUS, VOID_STATUSES } from "@/shared/constants";
import type { MatchListItem, OddsLine } from "@/shared/types";
import { freshnessSeconds, pickBatchIds } from "../calc/batch";
import { analyzedUpcomingMatchIds } from "../db/analyses";
import { getCache, isFresh, setCacheMany } from "../db/cache";
import { starredLeagueIds } from "../db/leagues";
import { getMatches, pinnedMatchesBetween, upcomingRefs, upsertMatches, type MatchUpsert } from "../db/matches";
import { insertChangedOdds } from "../db/odds";
import { pendingScheduleIds } from "../db/schedules";
import {
  fetchCornerHandicapAll,
  fetchCornerTotalAll,
  fetchLineups,
  fetchLineupsAll,
  fetchMatchesById,
  fetchOddsAllMany,
  oddsToSnapshots,
  parseCornerOdds,
  parseOddsAll,
  parseSchedule,
} from "../isports";
import { getAppSettings } from "./settings";

/*
 * iSports tính phí theo request, không theo số trận trong phản hồi. Ở đây mỗi request lấy dữ liệu
 * cho cả nhóm trận (tối đa 100), rồi lưu riêng từng trận vào api_cache với thời hạn theo giờ đá.
 * Mở trận khác trong nhóm thì đọc bản đã lưu, không gọi iSports.
 */

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const isFinal = (status: number) => status === FINISHED_STATUS || VOID_STATUSES.includes(status);

export interface MatchRef {
  id: number;
  kickoff_utc: string;
}

export interface Limit {
  onLimit: "stale" | "wait";
  maxWait: number;
}
/** Người dùng mở trang: chờ iSports tối đa 12 giây. */
export const PAGE_LIMIT: Limit = { onLimit: "stale", maxWait: 12 };
/** Việc nền: chờ đủ khoảng cách gọi. */
export const JOB_LIMIT: Limit = { onLimit: "wait", maxWait: 15 };

export const oddsKey = (id: number) => `odds:match:${id}`;
export const freshKey = (id: number) => `fresh:match:${id}`;
const lineupKey = (id: number) => `lineup:match:${id}`;
/** Dấu "vừa lấy đội hình mọi trận": trận không có trong phản hồi đó là chưa có đội hình. */
const LINEUP_ALL_KEY = "lineup:all";

export interface OddsCache {
  lines: OddsLine[];
  fetchedAt: string | null;
}

interface Candidates {
  ids: number[];
  kickoff: Map<number, string>;
  /** Trận cần ghi lịch sử kèo (để có kèo đóng cửa và biểu đồ). */
  record: Set<number>;
}

/**
 * Trận cho một request gom, theo thứ tự: trận đang mở; trận của mình (ghim, có nhận định, có lịch hẹn)
 * chưa xong, từ 3 giờ trước tới 7 ngày tới; trận giải gắn sao rồi trận khác sắp đá trong 12 giờ tới.
 */
async function candidates(current: MatchRef | null): Promise<Candidates> {
  const now = Date.now();
  const from = iso(now - 3 * HOUR);
  const to = iso(now + 7 * 24 * HOUR);
  const fillTo = iso(now + BATCH_FILL_HOURS * HOUR);
  const [pinned, analyzed, scheduled, starredIds, settings] = await Promise.all([
    pinnedMatchesBetween(from, to),
    analyzedUpcomingMatchIds(from, to),
    pendingScheduleIds(),
    starredLeagueIds(),
    getAppSettings(),
  ]);
  const pinnedIds = new Set(pinned.map((m) => m.id));
  const rest = await getMatches([...new Set([...analyzed, ...scheduled])].filter((id) => !pinnedIds.has(id)));
  const mine = [...pinned, ...rest]
    .filter((m) => !isFinal(m.status))
    .sort((a, b) => Date.parse(a.kickoff_utc) - Date.parse(b.kickoff_utc));
  const [starred, others] = await Promise.all([
    upcomingRefs(iso(now), fillTo, starredIds, BATCH_MAX),
    upcomingRefs(iso(now), fillTo, null, BATCH_MAX),
  ]);

  const kickoff = new Map<number, string>();
  for (const r of [...mine, ...starred, ...others]) kickoff.set(r.id, r.kickoff_utc);
  if (current) kickoff.set(current.id, current.kickoff_utc);

  const ids = pickBatchIds({
    current: current?.id,
    mine: mine.map((m) => m.id),
    starred: starred.map((m) => m.id),
    others: others.map((m) => m.id),
  });
  const inBatch = new Set(ids);
  const soon = now + 2 * HOUR;
  const record = new Set<number>(
    [
      ...(current ? [current.id] : []),
      ...mine.map((m) => m.id),
      // Giải gắn sao: chỉ ghi khi bật cài đặt, và chỉ trận sắp đá trong 2 giờ (đủ có kèo đóng cửa).
      ...(settings.cornerOddsForStarred ? starred.filter((m) => Date.parse(m.kickoff_utc) < soon).map((m) => m.id) : []),
    ].filter((id) => inBatch.has(id)),
  );
  return { ids, kickoff, record };
}

const message = (r: PromiseRejectedResult) => (r.reason instanceof Error ? r.reason.message : String(r.reason));

/**
 * Kèo cho cả nhóm trong 3 lượt: odds/all (tối đa 100 trận) và hai endpoint kèo góc (mọi trận có kèo).
 * Lưu kèo từng trận vào cache, ghi lịch sử kèo cho trận của mình.
 */
export async function refreshOddsBatch(opts: { current?: MatchRef | null; force?: boolean; limit: Limit }) {
  const c = await candidates(opts.current ?? null);
  const lines = new Map<number, OddsLine[]>();
  const errors: string[] = [];
  if (!c.ids.length) return { ids: c.ids, lines, fetchedAt: null as string | null, errors, snapshots: 0 };

  const [all, ch, ct] = await Promise.allSettled([
    fetchOddsAllMany(c.ids, { ...opts.limit, force: true }),
    fetchCornerHandicapAll({ ...opts.limit, force: opts.force }),
    fetchCornerTotalAll({ ...opts.limit, force: opts.force }),
  ]);
  if (all.status === "rejected") errors.push(`kèo bàn: ${message(all)}`);
  if (ch.status === "rejected") errors.push(`chấp góc: ${message(ch)}`);
  if (ct.status === "rejected") errors.push(`tài xỉu góc: ${message(ct)}`);
  const fetchedAt = all.status === "fulfilled" ? all.value.fetchedAt : null;

  for (const id of c.ids) {
    lines.set(id, [
      ...(all.status === "fulfilled" ? parseOddsAll(all.value.data, id) : []),
      ...(ch.status === "fulfilled" ? parseCornerOdds(ch.value.data, "ah_corners", id) : []),
      ...(ct.status === "fulfilled" ? parseCornerOdds(ct.value.data, "ou_corners", id) : []),
    ]);
  }

  // Chỉ lưu khi lấy được kèo bàn; lỗi thì lần mở sau gọi lại.
  let snapshots = 0;
  if (all.status === "fulfilled") {
    const now = Date.now();
    await setCacheMany(
      c.ids.map((id) => ({
        key: oddsKey(id),
        body: { lines: lines.get(id) ?? [], fetchedAt } satisfies OddsCache,
        ttlSeconds: freshnessSeconds(c.kickoff.get(id) ?? "", now),
      })),
    );
    const at = fetchedAt ?? new Date().toISOString();
    const counts = await Promise.all(
      [...c.record]
        .filter((id) => lines.get(id)?.length)
        .map((id) => insertChangedOdds(id, oddsToSnapshots(id, lines.get(id)!, at)).catch(() => 0)),
    );
    snapshots = counts.reduce((a, b) => a + b, 0);
  }
  return { ids: c.ids, lines, fetchedAt, errors, snapshots };
}

const differs = (x: MatchUpsert, m: MatchListItem) =>
  x.status !== m.status ||
  x.home_score !== m.home_score ||
  x.away_score !== m.away_score ||
  x.home_half_score !== m.home_half_score ||
  x.away_half_score !== m.away_half_score ||
  x.home_corners !== m.home_corners ||
  x.away_corners !== m.away_corners ||
  Date.parse(x.kickoff_utc) !== Date.parse(m.kickoff_utc);

/**
 * Trạng thái, giờ đá, tỷ số, góc của cả nhóm trong 1 lượt schedule?matchId (tối đa 100 trận).
 * Ghi trận đổi vào database, đánh dấu từng trận "vừa cập nhật" theo giờ đá. Trả dòng mới của trận đang mở.
 */
export async function refreshStatusBatch(current: MatchListItem): Promise<MatchUpsert | null> {
  const c = await candidates(current);
  // Không chờ giới hạn gọi (60 giây): đang bị giới hạn thì báo lỗi để trang dùng dữ liệu đã lưu.
  const r = await fetchMatchesById(c.ids, { onLimit: "stale", maxWait: 2, force: true, store: false });
  const rows = parseSchedule(r.data).matches;
  if (!rows.length) return null;
  const stored = new Map((await getMatches(rows.map((x) => x.id))).map((m) => [m.id, m]));
  const changed = rows.filter((x) => {
    const m = stored.get(x.id);
    return !m || differs(x, m);
  });
  if (changed.length) await upsertMatches(changed);
  const now = Date.now();
  await setCacheMany(rows.map((x) => ({ key: freshKey(x.id), body: null, ttlSeconds: freshnessSeconds(x.kickoff_utc, now) })));
  return rows.find((x) => x.id === current.id) ?? null;
}

/** Bản đội hình đã lưu được dùng lại bao lâu (lịch hẹn kiểm tra mỗi 5 phút). */
const LINEUP_TTL = 300;

/**
 * Đội hình một trận. Trận trong khoảng 24 giờ qua tới 12 giờ tới: 1 lượt lấy mọi trận trong khoảng đó
 * (lineups không truyền matchId), lưu từng trận. Trận ngoài khoảng: gọi riêng trận đó, giữ 3 giờ.
 */
export async function lineupsFor(m: MatchRef, opts: { force?: boolean; limit: Limit }): Promise<{ data: unknown; fetchedAt: string }> {
  const left = Date.parse(m.kickoff_utc) - Date.now();
  const inWindow = left <= 12 * HOUR && left >= -24 * HOUR;
  if (!opts.force) {
    const [c, all] = await Promise.all([getCache<unknown>(lineupKey(m.id)), inWindow ? getCache<null>(LINEUP_ALL_KEY) : null]);
    if (isFresh(c)) return { data: c.body, fetchedAt: c.fetched_at };
    if (isFresh(all)) return { data: [], fetchedAt: all.fetched_at };
  }
  if (!inWindow) {
    const r = await fetchLineups(m.id, { ...opts.limit, force: opts.force, ttl: 3 * 3600 });
    return { data: r.data, fetchedAt: r.fetchedAt };
  }
  const r = await fetchLineupsAll({ ...opts.limit, force: true });
  const byMatch = new Map<number, unknown[]>();
  for (const x of Array.isArray(r.data) ? (r.data as { matchId?: unknown }[]) : []) {
    const id = Number(x?.matchId);
    if (!Number.isFinite(id)) continue;
    const list = byMatch.get(id) ?? [];
    list.push(x);
    byMatch.set(id, list);
  }
  await setCacheMany([
    ...[...byMatch].map(([id, body]) => ({ key: lineupKey(id), body, ttlSeconds: LINEUP_TTL })),
    // Trận không có trong phản hồi: chưa có đội hình, không gọi lại trong 5 phút.
    { key: LINEUP_ALL_KEY, body: null, ttlSeconds: LINEUP_TTL },
  ]);
  return { data: byMatch.get(m.id) ?? [], fetchedAt: r.fetchedAt };
}
