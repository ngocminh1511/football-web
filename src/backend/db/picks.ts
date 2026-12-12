import "server-only";
import type { Market, Selection, Source } from "@/shared/constants";
import type { PickRow } from "@/shared/types";
import { db, must } from "./client";

export interface PickInsert {
  match_id: number;
  analysis_id: string | null;
  prompt_id: string | null;
  source: Source;
  market: Market;
  selection: Selection;
  line: number;
  price: number;
  confidence: number | null;
  note: string | null;
  kickoff_utc: string;
  league_id: number | null;
}

const COLS = "id,match_id,source,market,selection,line,price,confidence,note,result,profit,created_at";

function norm(r: PickRow): PickRow {
  return { ...r, line: Number(r.line), price: Number(r.price), profit: r.profit === null ? null : Number(r.profit) };
}

export async function listPicksForMatch(matchId: number): Promise<PickRow[]> {
  const res = await db().from("picks").select(COLS).eq("match_id", matchId).order("created_at");
  return (must(res, "đọc nhận định") as PickRow[]).map(norm);
}

/** Thay nhận định AI cũ (chưa chấm) của cùng trận, nguồn, loại kèo và prompt bằng bộ mới. */
export async function replaceAiPicks(rows: PickInsert[], matchId: number, source: Source, promptId: string | null): Promise<void> {
  let q = db().from("picks").delete().eq("match_id", matchId).eq("source", source).is("result", null);
  q = promptId ? q.eq("prompt_id", promptId) : q.is("prompt_id", null);
  must(await q, "xóa nhận định cũ");
  if (rows.length) must(await db().from("picks").insert(rows), "ghi nhận định");
}

export async function upsertMyPick(row: PickInsert): Promise<void> {
  must(await db().from("picks").delete().eq("match_id", row.match_id).eq("market", row.market).eq("source", "me"), "xóa nhận định");
  must(await db().from("picks").insert(row), "ghi nhận định");
}

export async function deleteMyPick(matchId: number, market: Market): Promise<void> {
  must(await db().from("picks").delete().eq("match_id", matchId).eq("market", market).eq("source", "me"), "xóa nhận định");
}

export interface UnsettledPick {
  id: string;
  match_id: number;
  market: Market;
  selection: Selection;
  line: number;
  price: number;
  kickoff_utc: string;
}

export async function unsettledPicksBefore(iso: string, limit = 500): Promise<UnsettledPick[]> {
  const res = await db()
    .from("picks")
    .select("id,match_id,market,selection,line,price,kickoff_utc")
    .is("result", null)
    .lt("kickoff_utc", iso)
    .order("kickoff_utc")
    .limit(limit);
  return (must(res, "đọc nhận định") as UnsettledPick[]).map((p) => ({ ...p, line: Number(p.line), price: Number(p.price) }));
}

export async function settlePickRow(
  id: string,
  patch: { result: string; profit: number; closing_line: number | null; closing_price: number | null },
): Promise<void> {
  must(await db().from("picks").update({ ...patch, settled_at: new Date().toISOString() }).eq("id", id), "chấm nhận định");
}

export interface PerformancePickRow extends PickRow {
  prompt_id: string | null;
  league_id: number | null;
  kickoff_utc: string;
  matches: { home_name: string; away_name: string } | null;
}

export async function settledPicks(filter: {
  market?: Market;
  leagueId?: number;
  promptId?: string;
  fromIso?: string;
  toIso?: string;
}): Promise<PerformancePickRow[]> {
  const out: PerformancePickRow[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db()
      .from("picks")
      .select(`${COLS},prompt_id,league_id,kickoff_utc,matches(home_name,away_name)`)
      .not("result", "is", null)
      .neq("result", "void");
    if (filter.market) q = q.eq("market", filter.market);
    if (filter.leagueId) q = q.eq("league_id", filter.leagueId);
    if (filter.promptId) q = q.eq("prompt_id", filter.promptId);
    if (filter.fromIso) q = q.gte("kickoff_utc", filter.fromIso);
    if (filter.toIso) q = q.lt("kickoff_utc", filter.toIso);
    const res = await q.order("kickoff_utc", { ascending: false }).range(from, from + 999);
    const rows = must(res, "đọc hiệu quả") as unknown as PerformancePickRow[];
    out.push(...rows.map((r) => ({ ...r, ...norm(r) })));
    if (rows.length < 1000) break;
  }
  return out;
}

/** Mọi nhận định (AI và của tôi) cho các trận bóng lăn trong khoảng [fromIso, toIso). */
export async function picksBetween(fromIso: string, toIso: string): Promise<PickRow[]> {
  const res = await db()
    .from("picks")
    .select(COLS)
    .gte("kickoff_utc", fromIso)
    .lt("kickoff_utc", toIso)
    .order("created_at", { ascending: false })
    .limit(2000);
  return (must(res, "đọc nhận định") as PickRow[]).map(norm);
}
