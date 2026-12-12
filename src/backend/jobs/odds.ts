import "server-only";
import { analyzedUpcomingMatchIds } from "../db/analyses";
import { starredLeagueIds } from "../db/leagues";
import { pinnedUpcomingIds, upcomingIdsInLeagues } from "../db/matches";
import { insertChangedOdds } from "../db/odds";
import { fetchCornerHandicap, fetchCornerTotal, fetchOddsAll, oddsToSnapshots, parseCornerOdds, parseOddsAll } from "../isports";
import { getAppSettings } from "../services/settings";

const BUDGET_MS = 230_000; // Vercel gói miễn phí: tối đa 300 giây mỗi lần chạy.

/** Ghi kèo bàn và góc khi đổi, cho trận ghim hoặc đã có nhận định mà chưa đá. */
export async function oddsJob() {
  const started = Date.now();
  const now = new Date().toISOString();
  const week = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const settings = await getAppSettings();
  const ids = new Set<number>([...(await pinnedUpcomingIds(now, week)), ...(await analyzedUpcomingMatchIds(now, week))]);
  if (settings.cornerOddsForStarred) {
    const day = new Date(Date.now() + 86_400_000).toISOString();
    for (const id of await upcomingIdsInLeagues(await starredLeagueIds(), now, day)) ids.add(id);
  }

  let done = 0;
  let snapshots = 0;
  const errors: string[] = [];
  for (const id of ids) {
    if (Date.now() - started > BUDGET_MS) break;
    const opt = { force: true, onLimit: "wait" as const, maxWait: 15, ttl: 60 };
    const parts = await Promise.allSettled([fetchOddsAll(id, opt), fetchCornerHandicap(id, opt), fetchCornerTotal(id, opt)]);
    const lines = [
      ...(parts[0].status === "fulfilled" ? parseOddsAll(parts[0].value.data, id) : []),
      ...(parts[1].status === "fulfilled" ? parseCornerOdds(parts[1].value.data, "ah_corners", id) : []),
      ...(parts[2].status === "fulfilled" ? parseCornerOdds(parts[2].value.data, "ou_corners", id) : []),
    ];
    for (const p of parts) if (p.status === "rejected") errors.push(`${id}: ${p.reason instanceof Error ? p.reason.message : p.reason}`);
    const rows = oddsToSnapshots(id, lines, new Date().toISOString());
    snapshots += await insertChangedOdds(id, rows);
    done++;
  }
  if (errors.length && done === 0 && ids.size > 0) throw new Error(errors.slice(0, 3).join("; "));
  return { matches: ids.size, done, snapshots, errors: errors.slice(0, 5) };
}
