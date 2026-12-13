import "server-only";
import type { FollowingResponse, PredictionsResponse, ScheduledItem } from "@/shared/types";
import type { AnalysisOutput } from "@/shared/schemas";
import { listSchedules, toScheduled } from "../db/schedules";
import { analysisOutputs } from "../db/analyses";
import { picksBody } from "../calc/schedule";
import { addDays, vnDate, vnDayRangeUtc } from "@/shared/time";
import { picksBetween } from "../db/picks";
import { getMatches, pinnedMatchesBetween } from "../db/matches";
import { starredLeagues } from "../db/leagues";
import { listMatches } from "./matches";
import { PAGE_REFRESH, catchUpResults } from "./catch-up";

/** Trang Dự đoán: trận đáng chú ý và mọi nhận định của một ngày (giờ Việt Nam). */
export async function getPredictions(date: string): Promise<PredictionsResponse> {
  await catchUpResults(PAGE_REFRESH);
  const { from, to } = vnDayRangeUtc(date);
  const [list, picks] = await Promise.all([listMatches({ date }), picksBetween(from, to)]);
  const byId = new Map(list.matches.map((m) => [m.id, m]));
  const missing = [...new Set(picks.map((p) => p.match_id))].filter((id) => !byId.has(id));
  if (missing.length) for (const m of await getMatches(missing)) byId.set(m.id, m);
  const ids = new Set([...list.notable.map((n) => n.id), ...picks.map((p) => p.match_id)]);
  return {
    date,
    totalMatches: list.matches.length,
    notable: list.notable,
    picks,
    matches: [...ids].map((id) => byId.get(id)).filter((m) => m !== undefined),
  };
}

/** Trang Theo dõi: trận đang theo dõi từ 7 ngày trước đến 7 ngày tới, và các giải gắn sao. */
export async function getFollowing(): Promise<FollowingResponse> {
  await catchUpResults(PAGE_REFRESH);
  const today = vnDate();
  const from = vnDayRangeUtc(addDays(today, -7)).from;
  const to = vnDayRangeUtc(addDays(today, 7)).to;
  const [matches, leagues, scheduled] = await Promise.all([pinnedMatchesBetween(from, to), starredLeagues(), scheduledItems()]);
  return { matches, leagues, scheduled };
}

/** Trận đã hẹn nhận định: đang chờ (theo giờ đá), rồi các lịch đã chạy/lỗi/lỡ trong 24 giờ qua. */
async function scheduledItems(): Promise<ScheduledItem[]> {
  const rows = await listSchedules(new Date(Date.now() - 86_400_000).toISOString()).catch(() => []);
  if (!rows.length) return [];
  const [matches, outputs] = await Promise.all([
    getMatches(rows.map((r) => r.match_id)),
    analysisOutputs(rows.map((r) => r.analysis_id).filter((x): x is string => !!x)),
  ]);
  const byId = new Map(matches.map((m) => [m.id, m]));
  return rows.flatMap((r) => {
    const match = byId.get(r.match_id);
    if (!match) return [];
    const out = r.analysis_id ? outputs.get(r.analysis_id) : undefined;
    return [{ schedule: toScheduled(r), match, result: out ? picksBody(out as AnalysisOutput) : null }];
  });
}
