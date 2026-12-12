import "server-only";
import type { Market } from "@/shared/constants";
import type { OddsPoint } from "@/shared/types";
import { db, must } from "./client";

export interface OddsSnapshotInsert {
  match_id: number;
  company_id: number;
  market: Market;
  line: number | null;
  price_a: number | null;
  price_b: number | null;
  open_line: number | null;
  open_price_a: number | null;
  open_price_b: number | null;
  changed_at: string;
}

/** Ghi kèo; trùng (trận, nhà cái, loại, thời điểm đổi) thì bỏ qua. */
export async function insertOddsSnapshots(rows: OddsSnapshotInsert[]): Promise<void> {
  if (!rows.length) return;
  must(
    await db().from("odds_snapshots").upsert(rows, { onConflict: "match_id,company_id,market,changed_at", ignoreDuplicates: true }),
    "ghi kèo",
  );
}

export async function oddsHistory(matchId: number): Promise<OddsPoint[]> {
  const res = await db()
    .from("odds_snapshots")
    .select("company_id,market,line,price_a,price_b,changed_at")
    .eq("match_id", matchId)
    .order("changed_at")
    .limit(2000);
  type R = { company_id: number; market: Market; line: number | null; price_a: number | null; price_b: number | null; changed_at: string };
  return (must(res, "đọc kèo") as R[]).map((r) => ({
    companyId: r.company_id,
    market: r.market,
    line: r.line === null ? null : Number(r.line),
    priceA: r.price_a === null ? null : Number(r.price_a),
    priceB: r.price_b === null ? null : Number(r.price_b),
    changedAt: r.changed_at,
  }));
}

/** Kèo cuối cùng trước giờ bóng lăn của một loại (dùng làm kèo đóng cửa). */
export async function closingOdds(matchId: number, market: Market, beforeIso: string): Promise<OddsPoint[]> {
  const res = await db()
    .from("odds_snapshots")
    .select("company_id,market,line,price_a,price_b,changed_at")
    .eq("match_id", matchId)
    .eq("market", market)
    .lte("changed_at", beforeIso)
    .order("changed_at", { ascending: false })
    .limit(30);
  type R = { company_id: number; market: Market; line: number | null; price_a: number | null; price_b: number | null; changed_at: string };
  return (must(res, "đọc kèo") as R[]).map((r) => ({
    companyId: r.company_id,
    market: r.market,
    line: r.line === null ? null : Number(r.line),
    priceA: r.price_a === null ? null : Number(r.price_a),
    priceB: r.price_b === null ? null : Number(r.price_b),
    changedAt: r.changed_at,
  }));
}

/** Chỉ ghi dòng có mốc hoặc giá khác bản đã lưu gần nhất (cùng nhà cái và loại kèo). */
export async function insertChangedOdds(matchId: number, rows: OddsSnapshotInsert[]): Promise<number> {
  if (!rows.length) return 0;
  const history = await oddsHistory(matchId);
  const last = new Map<string, OddsPoint>();
  for (const p of history) last.set(`${p.companyId}:${p.market}`, p);
  const same = (a: number | null, b: number | null) => (a === null ? b === null : b !== null && Math.abs(a - b) < 1e-9);
  const changed = rows.filter((r) => {
    const p = last.get(`${r.company_id}:${r.market}`);
    return !p || !same(p.line, r.line) || !same(p.priceA, r.price_a) || !same(p.priceB, r.price_b);
  });
  await insertOddsSnapshots(changed);
  return changed.length;
}
