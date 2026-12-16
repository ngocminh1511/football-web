import "server-only";
import type { MatchListItem, MatchRow } from "@/shared/types";
import type { HistoryRow } from "../calc/averages";
import { chunk, db, must } from "./client";

const LIST_COLUMNS =
  "id,league_id,kickoff_utc,status,home_id,home_name,away_id,away_name,home_score,away_score,home_half_score,away_half_score,home_corners,away_corners,home_rank,away_rank,neutral,weather,temperature,round,location,is_pinned,updated_at,leagues(name,short_name,color,is_starred,priority)";

type Joined = MatchRow & {
  leagues: { name: string; short_name: string | null; color: string | null; is_starred: boolean; priority: number } | null;
};

function flatten(r: Joined): MatchListItem {
  const { leagues, ...m } = r;
  return {
    ...m,
    league_name: leagues?.name ?? "Không rõ giải",
    league_short: leagues?.short_name ?? null,
    league_color: leagues?.color ?? null,
    league_starred: leagues?.is_starred ?? false,
    league_priority: leagues?.priority ?? 0,
  };
}

/** Trận có giờ đá trong [fromIso, toIso). Đọc theo trang vì một ngày có thể hơn 1.000 trận. */
export async function listMatchesBetween(fromIso: string, toIso: string): Promise<MatchListItem[]> {
  const out: MatchListItem[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await db()
      .from("matches")
      .select(LIST_COLUMNS)
      .gte("kickoff_utc", fromIso)
      .lt("kickoff_utc", toIso)
      .order("kickoff_utc")
      .order("id")
      .range(from, from + 999);
    const rows = must(res, "đọc trận") as unknown as Joined[];
    out.push(...rows.map(flatten));
    if (rows.length < 1000) break;
  }
  return out;
}

export async function getMatch(id: number): Promise<MatchListItem | null> {
  const res = await db().from("matches").select(LIST_COLUMNS).eq("id", id).maybeSingle();
  const row = must(res, "đọc trận") as unknown as Joined | null;
  return row ? flatten(row) : null;
}

export async function getMatches(ids: number[]): Promise<MatchListItem[]> {
  const out: MatchListItem[] = [];
  for (const part of chunk(ids, 300)) {
    const res = await db().from("matches").select(LIST_COLUMNS).in("id", part);
    out.push(...(must(res, "đọc trận") as unknown as Joined[]).map(flatten));
  }
  return out;
}

/** source_updated hiện có, để chỉ ghi các dòng đã đổi. */
export async function getSourceUpdated(ids: number[]): Promise<Map<number, string | null>> {
  const map = new Map<number, string | null>();
  for (const part of chunk(ids, 300)) {
    const res = await db().from("matches").select("id,source_updated").in("id", part);
    for (const r of must(res, "đọc trận") as { id: number; source_updated: string | null }[]) map.set(r.id, r.source_updated);
  }
  return map;
}

export type MatchUpsert = Omit<MatchRow, "is_pinned" | "updated_at"> & { source_updated: string | null };

export async function upsertMatches(rows: MatchUpsert[]): Promise<void> {
  const now = new Date().toISOString();
  for (const part of chunk(rows, 500)) {
    must(await db().from("matches").upsert(part.map((r) => ({ ...r, updated_at: now }))), "ghi trận");
  }
}

/** Chỉ ghi trạng thái, tỷ số, góc (từ livescores, có thể thiếu các cột khác). */
export async function updateMatchLive(
  rows: Pick<MatchUpsert, "id" | "status" | "home_score" | "away_score" | "home_half_score" | "away_half_score" | "home_corners" | "away_corners">[],
): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all(
    rows.map(async (r) =>
      must(
        await db()
          .from("matches")
          .update({
            status: r.status,
            home_score: r.home_score,
            away_score: r.away_score,
            home_half_score: r.home_half_score,
            away_half_score: r.away_half_score,
            home_corners: r.home_corners,
            away_corners: r.away_corners,
            updated_at: now,
          })
          .eq("id", r.id),
        "ghi tỷ số trực tiếp",
      ),
    ),
  );
}

export async function setPinned(id: number, pinned: boolean): Promise<void> {
  must(await db().from("matches").update({ is_pinned: pinned }).eq("id", id), "ghim trận");
}

/** Trận đang theo dõi (đã ghim) có giờ đá trong [fromIso, toIso). */
export async function pinnedMatchesBetween(fromIso: string, toIso: string): Promise<MatchListItem[]> {
  const res = await db()
    .from("matches")
    .select(LIST_COLUMNS)
    .eq("is_pinned", true)
    .gte("kickoff_utc", fromIso)
    .lt("kickoff_utc", toIso)
    .order("kickoff_utc")
    .limit(500);
  return (must(res, "đọc trận theo dõi") as unknown as Joined[]).map(flatten);
}

export async function pinnedUpcomingIds(fromIso: string, toIso: string): Promise<number[]> {
  const res = await db()
    .from("matches")
    .select("id")
    .eq("is_pinned", true)
    .eq("status", 0)
    .gte("kickoff_utc", fromIso)
    .lt("kickoff_utc", toIso);
  return (must(res, "đọc trận ghim") as { id: number }[]).map((r) => r.id);
}

export async function upcomingIdsInLeagues(leagueIds: number[], fromIso: string, toIso: string): Promise<number[]> {
  if (!leagueIds.length) return [];
  const res = await db()
    .from("matches")
    .select("id")
    .in("league_id", leagueIds)
    .eq("status", 0)
    .gte("kickoff_utc", fromIso)
    .lt("kickoff_utc", toIso)
    .limit(200);
  return (must(res, "đọc trận") as { id: number }[]).map((r) => r.id);
}

/**
 * Trận chưa đá có giờ đá trong [fromIso, toIso), sớm nhất trước (để bù vào request gom).
 * leagueIds = null: mọi giải.
 */
export async function upcomingRefs(
  fromIso: string,
  toIso: string,
  leagueIds: number[] | null,
  limit: number,
): Promise<{ id: number; kickoff_utc: string }[]> {
  if (leagueIds && !leagueIds.length) return [];
  let q = db().from("matches").select("id,kickoff_utc").eq("status", 0).gte("kickoff_utc", fromIso).lt("kickoff_utc", toIso);
  if (leagueIds) q = q.in("league_id", leagueIds);
  const res = await q.order("kickoff_utc").limit(limit);
  return must(res, "đọc trận sắp đá") as { id: number; kickoff_utc: string }[];
}

/** Trận đã xong của một giải, kèm chỉ số, dùng cho trung bình và phong độ. */
export async function leagueHistory(leagueId: number, sinceIso: string, beforeIso: string): Promise<HistoryRow[]> {
  const out: HistoryRow[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await db()
      .from("matches")
      .select(
        "id,league_id,kickoff_utc,home_id,away_id,home_score,away_score,home_corners,away_corners,match_stats(home_xg,away_xg,home_xgot,away_xgot,home_shots,away_shots,home_shots_on,away_shots_on,home_corners,away_corners)",
      )
      .eq("league_id", leagueId)
      .eq("status", -1)
      .gte("kickoff_utc", sinceIso)
      .lt("kickoff_utc", beforeIso)
      .order("kickoff_utc", { ascending: false })
      .range(from, from + 999);
    type R = Omit<HistoryRow, "home_xg" | "away_xg" | "home_xgot" | "away_xgot" | "home_shots" | "away_shots" | "home_shots_on" | "away_shots_on"> & {
      match_stats: Record<string, number | null> | Record<string, number | null>[] | null;
    };
    const rows = must(res, "đọc lịch sử giải") as unknown as R[];
    for (const r of rows) {
      const s = (Array.isArray(r.match_stats) ? r.match_stats[0] : r.match_stats) ?? {};
      const num = (k: string) => (s[k] === null || s[k] === undefined ? null : Number(s[k]));
      out.push({
        id: r.id,
        league_id: r.league_id,
        kickoff_utc: r.kickoff_utc,
        home_id: r.home_id,
        away_id: r.away_id,
        home_score: r.home_score,
        away_score: r.away_score,
        home_corners: r.home_corners ?? num("home_corners"),
        away_corners: r.away_corners ?? num("away_corners"),
        home_xg: num("home_xg"),
        away_xg: num("away_xg"),
        home_xgot: num("home_xgot"),
        away_xgot: num("away_xgot"),
        home_shots: num("home_shots"),
        away_shots: num("away_shots"),
        home_shots_on: num("home_shots_on"),
        away_shots_on: num("away_shots_on"),
      });
    }
    if (rows.length < 1000) break;
  }
  return out;
}
