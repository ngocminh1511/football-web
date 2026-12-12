import "server-only";
import type { League } from "@/shared/types";
import { chunk, db, must } from "./client";

export async function listLeagues(): Promise<League[]> {
  const out: League[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await db().from("leagues").select("id,name,short_name,color,is_starred,priority").order("id").range(from, from + 999);
    const rows = must(res, "đọc giải") as League[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export async function existingLeagueIds(ids: number[]): Promise<Set<number>> {
  const found = new Set<number>();
  for (const part of chunk(ids, 300)) {
    const res = await db().from("leagues").select("id").in("id", part);
    for (const r of must(res, "đọc giải") as { id: number }[]) found.add(r.id);
  }
  return found;
}

/** Thêm giải mới hoặc cập nhật tên; không đụng tới is_starred, priority. */
export async function upsertLeagueNames(rows: { id: number; name: string; short_name: string | null; color: string | null }[]): Promise<void> {
  for (const part of chunk(rows, 500)) {
    must(await db().from("leagues").upsert(part.map((r) => ({ ...r, updated_at: new Date().toISOString() }))), "ghi giải");
  }
}

export async function updateLeague(id: number, patch: { is_starred?: boolean; priority?: number }): Promise<void> {
  must(await db().from("leagues").update(patch).eq("id", id), "sửa giải");
}

export async function starredLeagueIds(): Promise<number[]> {
  const res = await db().from("leagues").select("id").eq("is_starred", true);
  return (must(res, "đọc giải") as { id: number }[]).map((r) => r.id);
}

export async function starredLeagues(): Promise<League[]> {
  const res = await db().from("leagues").select("id,name,short_name,color,is_starred,priority").eq("is_starred", true).order("priority", { ascending: false }).order("name");
  return must(res, "đọc giải gắn sao") as League[];
}
