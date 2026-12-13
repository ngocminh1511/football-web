import "server-only";
import { SOURCES, type Market, type Source } from "@/shared/constants";
import type { PerformanceBucket, PerformanceResponse } from "@/shared/types";
import { vnDate, vnDayRangeUtc } from "@/shared/time";
import { listLeagues } from "../db/leagues";
import { settledPicks, type PerformancePickRow } from "../db/picks";
import { listPrompts } from "../db/prompts";
import { PAGE_REFRESH, catchUpResults } from "./catch-up";

export interface PerformanceFilter {
  market?: Market;
  leagueId?: number;
  promptId?: string;
  from?: string; // YYYY-MM-DD giờ Việt Nam
  to?: string;
}

function bucket(source: Source, rows: PerformancePickRow[]): PerformanceBucket {
  const count = (r: string) => rows.filter((x) => x.result === r).length;
  const wins = count("win");
  const halfWins = count("half_win");
  const pushes = count("push");
  const halfLosses = count("half_lose");
  const losses = count("lose");
  const profit = rows.reduce((s, r) => s + (r.profit ?? 0), 0);
  const decided = rows.length - pushes;
  return {
    source,
    n: rows.length,
    wins,
    halfWins,
    pushes,
    halfLosses,
    losses,
    hitRate: decided > 0 ? (wins + 0.5 * halfWins) / decided : null,
    profit: Math.round(profit * 100) / 100,
    roi: rows.length ? profit / rows.length : null,
  };
}

export async function getPerformance(f: PerformanceFilter): Promise<PerformanceResponse> {
  await catchUpResults(PAGE_REFRESH);
  const [rowsAll, leagues, prompts] = await Promise.all([
    settledPicks({
      market: f.market,
      leagueId: f.leagueId,
      promptId: f.promptId,
      fromIso: f.from ? vnDayRangeUtc(f.from).from : undefined,
      toIso: f.to ? vnDayRangeUtc(f.to).to : undefined,
    }),
    listLeagues(),
    listPrompts(),
  ]);
  // Chỉ nhận định tạo trước giờ bóng lăn.
  const rows = rowsAll.filter((r) => r.created_at < r.kickoff_utc);
  const buckets = SOURCES.map((s) => bucket(s, rows.filter((r) => r.source === s)));
  const markets = [...new Set(rows.map((r) => r.market))];
  const byMarket = SOURCES.flatMap((s) =>
    markets.map((m) => ({ ...bucket(s, rows.filter((r) => r.source === s && r.market === m)), market: m })),
  ).filter((b) => b.n > 0);
  const leagueIds = new Set(rows.map((r) => r.league_id));
  // Lãi lỗ theo ngày (giờ Việt Nam) cho biểu đồ cộng dồn: AI (Claude + Gemini) và của tôi.
  const days = new Map<string, { date: string; ai: number; me: number }>();
  for (const r of rows) {
    const d = vnDate(new Date(r.kickoff_utc));
    const e = days.get(d) ?? { date: d, ai: 0, me: 0 };
    if (r.source === "me") e.me += r.profit ?? 0;
    else e.ai += r.profit ?? 0;
    days.set(d, e);
  }
  return {
    buckets,
    byMarket,
    daily: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    recent: rows.slice(0, 50).map((r) => ({
      ...r,
      home_name: r.matches?.home_name ?? "?",
      away_name: r.matches?.away_name ?? "?",
    })),
    filters: {
      leagues: leagues.filter((l) => leagueIds.has(l.id) || l.is_starred).map((l) => ({ id: l.id, name: l.name })),
      prompts: prompts.map((p) => ({ id: p.id, name: p.name })),
    },
  };
}
