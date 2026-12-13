import "server-only";
import { COMPANY_IDS, COMPANIES, MARKETS, statusGroup } from "@/shared/constants";
import type {
  FormMatch,
  GenericTable,
  MatchDetail,
  MatchListItem,
  OddsLine,
  OddsPoint,
  Section,
  TeamForm,
} from "@/shared/types";
import { getMatch, upsertMatches } from "../db/matches";
import { leagueHistory } from "../db/matches";
import { getStats } from "../db/stats";
import { insertChangedOdds, oddsHistory } from "../db/odds";
import { listPicksForMatch } from "../db/picks";
import {
  fetchAnalysis,
  fetchCornerHandicap,
  fetchCornerTotal,
  fetchInjury,
  fetchLineups,
  fetchMatchesById,
  fetchOddsAll,
  fetchStanding,
  oddsToSnapshots,
  parseAnalysis,
  parseCornerOdds,
  parseInjuries,
  parseOddsAll,
  parseSchedule,
  toTable,
  type FetchResult,
} from "../isports";
import { leagueAverages, teamSummary } from "../calc/averages";
import { getSchedule, toScheduled } from "../db/schedules";
import { computeProbabilities } from "../calc/probabilities";
import { HttpError } from "../security/auth";
import { listAnalysisSummaries } from "./analysis-history";

/** Lấy dữ liệu khi người dùng mở trận: trả bản cache cũ nếu đang giới hạn gọi, chờ tối đa 12 giây. */
const USER = { onLimit: "stale" as const, maxWait: 12 };

function ok<T>(data: T, fetchedAt: string | null): Section<T> {
  return { data, missing: null, fetchedAt };
}
function missing<T>(reason: string): Section<T> {
  return { data: null, missing: reason, fetchedAt: null };
}
function reason(e: unknown): string {
  return e instanceof Error ? e.message : "Lỗi không rõ.";
}

async function settle<T>(p: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await p };
  } catch (e) {
    return { ok: false, error: reason(e) };
  }
}

/** Kèo mới nhất của từng nhà cái/loại từ các bản đã lưu. */
function latestFromHistory(history: OddsPoint[]): OddsLine[] {
  const map = new Map<string, OddsLine>();
  const opens = new Map<string, OddsPoint>();
  for (const p of history) {
    const k = `${p.companyId}:${p.market}`;
    if (!opens.has(k)) opens.set(k, p);
    map.set(k, {
      companyId: p.companyId,
      company: COMPANIES[p.companyId] ?? String(p.companyId),
      market: p.market,
      line: p.line,
      priceA: p.priceA,
      priceB: p.priceB,
      openLine: null,
      openPriceA: null,
      openPriceB: null,
      changedAt: p.changedAt,
    });
  }
  return sortOdds([...map.values()]);
}

function sortOdds(lines: OddsLine[]): OddsLine[] {
  const ci = (id: number) => COMPANY_IDS.indexOf(id as (typeof COMPANY_IDS)[number]);
  return lines.sort((a, b) => MARKETS.indexOf(a.market) - MARKETS.indexOf(b.market) || ci(a.companyId) - ci(b.companyId));
}

export interface OddsBundle {
  section: Section<OddsLine[]>;
  history: OddsPoint[];
}

/**
 * Kèo bàn (mở cửa + hiện tại) và kèo góc (hiện tại). Gọi iSports khi trận chưa đá hoặc đang đá
 * (lúc đang đá là kèo trong trận); trận đã xong thì dùng kèo đã lưu.
 * Kèo trong trận cũng được ghi vào lịch sử; kèo đóng cửa để chấm điểm chỉ lấy bản trước giờ bóng lăn.
 */
export async function loadOdds(match: MatchListItem, force: boolean): Promise<OddsBundle> {
  const g = statusGroup(match.status);
  const upcoming = g === "upcoming";
  let lines: OddsLine[] = [];
  const errors: string[] = [];
  let fetchedAt: string | null = null;
  if (upcoming || g === "live") {
    const [all, ch, ct] = await Promise.all([
      settle(fetchOddsAll(match.id, { ...USER, force })),
      settle(fetchCornerHandicap(match.id, { ...USER, force })),
      settle(fetchCornerTotal(match.id, { ...USER, force })),
    ]);
    const take = (r: typeof all, f: (x: FetchResult<unknown>) => OddsLine[], what: string) => {
      if (r.ok) {
        lines.push(...f(r.value));
        fetchedAt = fetchedAt ?? r.value.fetchedAt;
      } else errors.push(`${what}: ${r.error}`);
    };
    take(all, (x) => parseOddsAll(x.data, match.id), "kèo bàn");
    take(ch, (x) => parseCornerOdds(x.data, "ah_corners", match.id), "chấp góc");
    take(ct, (x) => parseCornerOdds(x.data, "ou_corners", match.id), "tài xỉu góc");
    if (lines.length) {
      await insertChangedOdds(match.id, oddsToSnapshots(match.id, lines, fetchedAt ?? new Date().toISOString())).catch(() => 0);
    }
  }
  const history = await oddsHistory(match.id);
  if (!lines.length) lines = latestFromHistory(history);
  lines = sortOdds(lines);
  const section: Section<OddsLine[]> = lines.length
    ? { data: lines, missing: errors.length ? errors.join(" · ") : null, fetchedAt }
    : missing(
        errors.length
          ? errors.join(" · ")
          : upcoming || g === "live"
            ? "iSports không có kèo cho trận này."
            : "Không có kèo đã lưu (trận đã xong, và chưa ghi kèo trước giờ bóng lăn).",
      );
  return { section, history };
}

function splitForm(name: string, list: FormMatch[]): TeamForm {
  return { teamName: name, league: list.filter((m) => m.sameLeague).slice(0, 5), other: list.filter((m) => !m.sameLeague).slice(0, 5) };
}

/** Tìm khoảng cách điểm giữa hai đội trong bảng xếp hạng (nếu đọc được). */
export function standingSummary(table: GenericTable | null, match: MatchListItem): string | null {
  if (!table) return null;
  const nameCol = table.columns.findIndex((c) => /name/i.test(c));
  const ptsCol = table.columns.findIndex((c) => /^(points?|pts|score)$/i.test(c));
  const rankCol = table.columns.findIndex((c) => /^(rank|position|pos)$/i.test(c));
  if (nameCol < 0 || ptsCol < 0) return null;
  const find = (team: string) => table.rows.find((r) => String(r[nameCol] ?? "").toLowerCase() === team.toLowerCase());
  const h = find(match.home_name);
  const a = find(match.away_name);
  if (!h || !a) return null;
  const hp = Number(h[ptsCol]);
  const ap = Number(a[ptsCol]);
  const total = table.rows.length;
  const rank = (r: (string | number | null)[]) => (rankCol >= 0 ? `hạng ${r[rankCol]}/${total}` : "");
  return `${match.home_name}: ${hp} điểm ${rank(h)}; ${match.away_name}: ${ap} điểm ${rank(a)}; chênh ${Math.abs(hp - ap)} điểm.`;
}

/**
 * Lấy trạng thái, tỷ số, góc mới nhất của đúng trận đang mở (1 lượt iSports, cache 30 giây),
 * không chờ việc nền cập nhật lịch. Chỉ gọi khi trận sắp đá (từ 15 phút trước giờ bóng lăn)
 * hoặc đang đá, hay khi bấm Làm mới; trận đã xong, hoãn, hủy thì giữ dữ liệu trong database.
 * Lỗi (hết lượt, đang giới hạn gọi) thì dùng dữ liệu cũ.
 */
async function refreshMatchRow(match: MatchListItem, force: boolean): Promise<MatchListItem> {
  const g = statusGroup(match.status);
  const sinceKickoff = Date.now() - Date.parse(match.kickoff_utc);
  const due = g === "live" || (g === "upcoming" && sinceKickoff > -15 * 60_000 && sinceKickoff < 8 * 3_600_000);
  if (!due && !force) return match;
  try {
    const r = await fetchMatchesById([match.id], { onLimit: "stale", maxWait: 8, force });
    const row = parseSchedule(r.data).matches.find((x) => x.id === match.id);
    if (!row) return match;
    const changed =
      row.status !== match.status ||
      row.home_score !== match.home_score ||
      row.away_score !== match.away_score ||
      row.home_half_score !== match.home_half_score ||
      row.away_half_score !== match.away_half_score ||
      row.home_corners !== match.home_corners ||
      row.away_corners !== match.away_corners ||
      Date.parse(row.kickoff_utc) !== Date.parse(match.kickoff_utc);
    if (changed) await upsertMatches([row]);
    return { ...match, ...row, updated_at: changed ? new Date().toISOString() : match.updated_at };
  } catch {
    return match;
  }
}

export async function getMatchDetail(id: number, opts: { refresh?: boolean } = {}): Promise<MatchDetail> {
  const stored = await getMatch(id);
  if (!stored) throw new HttpError(404, "Không tìm thấy trận.");
  const force = !!opts.refresh;
  const match = await refreshMatchRow(stored, force);
  const since = new Date(Date.parse(match.kickoff_utc) - 365 * 86_400_000).toISOString();

  const [odds, analysis, standing, lineups, injuries, history, thisStats, analyses, picks, schedule] = await Promise.all([
    loadOdds(match, force),
    settle(fetchAnalysis(id, { ...USER, force })),
    match.league_id !== null ? settle(fetchStanding(match.league_id, { ...USER, force })) : Promise.resolve(null),
    settle(fetchLineups(id, { ...USER, force })),
    settle(fetchInjury(id, { ...USER, force })),
    match.league_id !== null ? leagueHistory(match.league_id, since, match.kickoff_utc) : Promise.resolve([]),
    getStats(id),
    listAnalysisSummaries(id),
    listPicksForMatch(id),
    getSchedule(id).catch(() => null),
  ]);

  // Phong độ và đối đầu
  let form: MatchDetail["form"];
  let h2h: MatchDetail["h2h"];
  if (analysis.ok) {
    const a = parseAnalysis(analysis.value.data, match.league_id, match.home_id, match.away_id);
    form =
      a.home.length || a.away.length
        ? ok({ home: splitForm(match.home_name, a.home), away: splitForm(match.away_name, a.away) }, analysis.value.fetchedAt)
        : missing("iSports không có phong độ.");
    h2h = a.h2h.length ? ok(a.h2h.slice(0, 10), analysis.value.fetchedAt) : missing("Không có đối đầu.");
  } else {
    form = missing(analysis.error);
    h2h = missing(analysis.error);
  }

  // Chỉ số
  const homeS = match.home_id !== null ? teamSummary(match.home_id, match.league_id, history, match.kickoff_utc) : null;
  const awayS = match.away_id !== null ? teamSummary(match.away_id, match.league_id, history, match.kickoff_utc) : null;
  const league = leagueAverages(match.league_id, history, match.kickoff_utc);
  const stats: MatchDetail["stats"] =
    homeS || awayS || thisStats
      ? ok(
          {
            home: homeS ?? emptySummary(),
            away: awayS ?? emptySummary(),
            league,
            thisMatch: thisStats ? (({ raw: _raw, ...rest }) => rest)(thisStats) : null,
          },
          null,
        )
      : missing("Dưới 3 trận cùng giải đã lưu cho mỗi đội. Bấm Nạp bù trong Cài đặt để có thêm dữ liệu.");

  const standings: MatchDetail["standings"] =
    standing === null
      ? missing("Trận không có mã giải.")
      : standing.ok
        ? (() => {
            const t = toTable(standing.value.data);
            return t ? ok(t, standing.value.fetchedAt) : missing("Không có bảng xếp hạng.");
          })()
        : missing(standing.error);

  const isEmpty = (v: unknown) => v === null || v === undefined || (Array.isArray(v) && v.length === 0);
  return {
    match,
    odds: odds.section,
    oddsHistory: match.is_pinned ? odds.history : [],
    form,
    h2h,
    stats,
    lineups: lineups.ok ? (isEmpty(lineups.value.data) ? missing("Chưa có đội hình.") : ok(lineups.value.data, lineups.value.fetchedAt)) : missing(lineups.error),
    injuries: injuries.ok
      ? isEmpty(injuries.value.data)
        ? missing("iSports không có dữ liệu chấn thương, treo giò.")
        : ok(parseInjuries(injuries.value.data, match.id, match.home_id, match.away_id), injuries.value.fetchedAt)
      : missing(injuries.error),
    standings,
    probabilities: computeProbabilities({ odds: odds.section.data ?? [], home: homeS, away: awayS, league }),
    analyses,
    myPicks: picks.filter((p) => p.source === "me"),
    locked: Date.now() >= Date.parse(match.kickoff_utc),
    schedule: schedule ? toScheduled(schedule) : null,
  };
}

function emptySummary() {
  return {
    matches: 0,
    xg: null,
    xga: null,
    xgot: null,
    shots: null,
    shotsOn: null,
    corners: null,
    cornersAgainst: null,
    goals: null,
    goalsAgainst: null,
    usedGoalsFallback: false,
  };
}
