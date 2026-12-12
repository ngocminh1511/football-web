import { COMPANY_IDS, type Market, MARKETS, isHandicap } from "@/shared/constants";
import type { LeagueAverages, MarketProbability, OddsLine, Probabilities, TeamStatsSummary } from "@/shared/types";
import { noVig } from "./odds";
import { expectedGoals, matchOutcomes, scoreMatrix, sideProbability } from "./poisson";

const MIN_LEAGUE_MATCHES = 10;

/** Kèo chính của một loại: nhà cái ưu tiên đầu tiên có đủ mốc và giá. */
export function mainLine(odds: OddsLine[], market: Market): OddsLine | null {
  for (const id of COMPANY_IDS) {
    const o = odds.find((x) => x.companyId === id && x.market === market);
    if (o && o.line !== null && o.priceA !== null && o.priceB !== null) return o;
  }
  return null;
}

export function computeProbabilities(input: {
  odds: OddsLine[];
  home: TeamStatsSummary | null;
  away: TeamStatsSummary | null;
  league: LeagueAverages;
}): Probabilities {
  const { odds, home, away, league } = input;
  const warnings: string[] = [];
  let goals: { home: number; away: number } | null = null;
  let corners: { home: number; away: number } | null = null;

  if (!home || !away) {
    warnings.push("Một trong hai đội có dưới 3 trận cùng giải đã có kết quả: không tính số bàn kỳ vọng.");
  } else if (league.matches < MIN_LEAGUE_MATCHES || league.goalsHome === null || league.goalsAway === null) {
    warnings.push(`Giải mới có ${league.matches} trận đã lưu (cần ${MIN_LEAGUE_MATCHES}): không tính số bàn kỳ vọng.`);
  } else {
    const useGoals = home.usedGoalsFallback || away.usedGoalsFallback || league.xgPerTeam === null;
    if (useGoals) warnings.push("Thiếu xG (dưới 3 trận có xG): dùng bàn thắng thay cho xG.");
    const mu = useGoals ? (league.goalsHome + league.goalsAway) / 2 : league.xgPerTeam!;
    goals = expectedGoals({
      mu,
      muHome: league.goalsHome,
      muAway: league.goalsAway,
      homeAttack: (useGoals ? home.goals : home.xg) ?? NaN,
      homeDefence: (useGoals ? home.goalsAgainst : home.xga) ?? NaN,
      awayAttack: (useGoals ? away.goals : away.xg) ?? NaN,
      awayDefence: (useGoals ? away.goalsAgainst : away.xga) ?? NaN,
    });

    if (
      league.cornersHome !== null &&
      league.cornersAway !== null &&
      home.corners !== null &&
      home.cornersAgainst !== null &&
      away.corners !== null &&
      away.cornersAgainst !== null
    ) {
      corners = expectedGoals({
        mu: (league.cornersHome + league.cornersAway) / 2,
        muHome: league.cornersHome,
        muAway: league.cornersAway,
        homeAttack: home.corners,
        homeDefence: home.cornersAgainst,
        awayAttack: away.corners,
        awayDefence: away.cornersAgainst,
      });
    } else {
      warnings.push("Thiếu số phạt góc (dưới 3 trận): không tính góc kỳ vọng.");
    }
  }

  const goalMatrix = goals ? scoreMatrix(goals.home, goals.away) : null;
  const cornerMatrix = corners ? scoreMatrix(corners.home, corners.away, 30) : null;

  const markets: MarketProbability[] = MARKETS.map((market) => {
    const o = mainLine(odds, market);
    const matrix = market.endsWith("corners") ? cornerMatrix : goalMatrix;
    const base: MarketProbability = {
      market,
      companyId: o?.companyId ?? null,
      line: o?.line ?? null,
      impliedA: null,
      impliedB: null,
      modelA: null,
      modelB: null,
      evA: null,
      evB: null,
      warning: null,
    };
    if (!o) return { ...base, warning: "Không có kèo." };
    const nv = noVig(o.priceA!, o.priceB!);
    base.impliedA = nv?.a ?? null;
    base.impliedB = nv?.b ?? null;
    if (!matrix) return { ...base, warning: "Chưa đủ số liệu cho mô hình." };
    const [selA, selB] = isHandicap(market) ? (["home", "away"] as const) : (["over", "under"] as const);
    const a = sideProbability(matrix, selA, o.line!, o.priceA!);
    const b = sideProbability(matrix, selB, o.line!, o.priceB!);
    return {
      ...base,
      modelA: { win: a.win, push: a.push, lose: a.lose },
      modelB: { win: b.win, push: b.push, lose: b.lose },
      evA: a.ev,
      evB: b.ev,
    };
  });

  return {
    lambdaHome: goals?.home ?? null,
    lambdaAway: goals?.away ?? null,
    cornersHome: corners?.home ?? null,
    cornersAway: corners?.away ?? null,
    markets,
    outcomes: goalMatrix
      ? { ...matchOutcomes(goalMatrix), cornersTotal: corners ? corners.home + corners.away : null }
      : null,
    warnings,
  };
}
