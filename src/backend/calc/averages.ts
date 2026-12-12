import type { LeagueAverages, TeamStatsSummary } from "@/shared/types";

/** Một trận đã xong cùng chỉ số (nếu có), lấy từ database. */
export interface HistoryRow {
  id: number;
  league_id: number | null;
  kickoff_utc: string;
  home_id: number | null;
  away_id: number | null;
  home_score: number | null;
  away_score: number | null;
  home_corners: number | null;
  away_corners: number | null;
  home_xg: number | null;
  away_xg: number | null;
  home_xgot: number | null;
  away_xgot: number | null;
  home_shots: number | null;
  away_shots: number | null;
  home_shots_on: number | null;
  away_shots_on: number | null;
}

const MIN_SAMPLE = 3;
const LAST_N = 5;

function avg(xs: (number | null | undefined)[]): number | null {
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
}

function countDefined(xs: (number | null | undefined)[]): number {
  return xs.filter((x) => typeof x === "number" && Number.isFinite(x)).length;
}

/**
 * Trung bình 5 trận gần nhất cùng giải của một đội.
 * Dưới 3 trận có xG thì dùng bàn thắng (usedGoalsFallback); dưới 3 trận có kết quả thì trả null.
 */
export function teamSummary(teamId: number, leagueId: number | null, rows: HistoryRow[], beforeIso: string): TeamStatsSummary | null {
  const recent = rows
    .filter(
      (r) =>
        (r.home_id === teamId || r.away_id === teamId) &&
        r.league_id === leagueId &&
        r.kickoff_utc < beforeIso &&
        r.home_score !== null &&
        r.away_score !== null,
    )
    .sort((a, b) => (a.kickoff_utc < b.kickoff_utc ? 1 : -1))
    .slice(0, LAST_N);
  if (recent.length < MIN_SAMPLE) return null;

  const side = recent.map((r) => {
    const home = r.home_id === teamId;
    return {
      xg: home ? r.home_xg : r.away_xg,
      xga: home ? r.away_xg : r.home_xg,
      xgot: home ? r.home_xgot : r.away_xgot,
      shots: home ? r.home_shots : r.away_shots,
      shotsOn: home ? r.home_shots_on : r.away_shots_on,
      corners: home ? r.home_corners : r.away_corners,
      cornersAgainst: home ? r.away_corners : r.home_corners,
      goals: home ? r.home_score : r.away_score,
      goalsAgainst: home ? r.away_score : r.home_score,
    };
  });
  const xgCount = countDefined(side.map((s) => s.xg));
  return {
    matches: recent.length,
    xg: avg(side.map((s) => s.xg)),
    xga: avg(side.map((s) => s.xga)),
    xgot: avg(side.map((s) => s.xgot)),
    shots: avg(side.map((s) => s.shots)),
    shotsOn: avg(side.map((s) => s.shotsOn)),
    corners: countDefined(side.map((s) => s.corners)) >= MIN_SAMPLE ? avg(side.map((s) => s.corners)) : null,
    cornersAgainst: countDefined(side.map((s) => s.cornersAgainst)) >= MIN_SAMPLE ? avg(side.map((s) => s.cornersAgainst)) : null,
    goals: avg(side.map((s) => s.goals)),
    goalsAgainst: avg(side.map((s) => s.goalsAgainst)),
    usedGoalsFallback: xgCount < MIN_SAMPLE,
  };
}

/** μ của giải: số bàn trung bình của chủ, khách; xG và góc trung bình. */
export function leagueAverages(leagueId: number | null, rows: HistoryRow[], beforeIso: string): LeagueAverages {
  const done = rows.filter(
    (r) => r.league_id === leagueId && r.kickoff_utc < beforeIso && r.home_score !== null && r.away_score !== null,
  );
  const withXg = done.filter((r) => r.home_xg !== null && r.away_xg !== null);
  const withCorners = done.filter((r) => r.home_corners !== null && r.away_corners !== null);
  return {
    matches: done.length,
    goalsHome: avg(done.map((r) => r.home_score)),
    goalsAway: avg(done.map((r) => r.away_score)),
    xgPerTeam: withXg.length >= MIN_SAMPLE ? avg(withXg.flatMap((r) => [r.home_xg, r.away_xg])) : null,
    cornersHome: withCorners.length >= MIN_SAMPLE ? avg(withCorners.map((r) => r.home_corners)) : null,
    cornersAway: withCorners.length >= MIN_SAMPLE ? avg(withCorners.map((r) => r.away_corners)) : null,
  };
}
