import "server-only";
import { chunk, db, must } from "./client";

export interface MatchStatsRow {
  match_id: number;
  home_xg: number | null;
  away_xg: number | null;
  home_xgot: number | null;
  away_xgot: number | null;
  home_shots: number | null;
  away_shots: number | null;
  home_shots_on: number | null;
  away_shots_on: number | null;
  home_corners: number | null;
  away_corners: number | null;
  home_possession: number | null;
  away_possession: number | null;
  home_big_chances: number | null;
  away_big_chances: number | null;
  home_box_shots: number | null;
  away_box_shots: number | null;
  raw: unknown;
}

/** Chỉ ghi chỉ số cho trận đã có trong bảng matches (khóa ngoại). */
export async function upsertStats(rows: MatchStatsRow[]): Promise<number> {
  if (!rows.length) return 0;
  const known = new Set<number>();
  for (const part of chunk(rows.map((r) => r.match_id), 300)) {
    const res = await db().from("matches").select("id").in("id", part);
    for (const r of must(res, "đọc trận") as { id: number }[]) known.add(r.id);
  }
  const keep = rows.filter((r) => known.has(r.match_id));
  const now = new Date().toISOString();
  for (const part of chunk(keep, 500)) {
    must(await db().from("match_stats").upsert(part.map((r) => ({ ...r, updated_at: now }))), "ghi chỉ số");
  }
  return keep.length;
}

export async function getStats(matchId: number): Promise<MatchStatsRow | null> {
  const res = await db().from("match_stats").select("*").eq("match_id", matchId).maybeSingle();
  return must(res, "đọc chỉ số") as MatchStatsRow | null;
}
