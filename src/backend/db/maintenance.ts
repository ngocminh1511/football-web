import "server-only";
import { db, must } from "./client";

export async function dbSizeBytes(): Promise<number> {
  const res = await db().rpc("db_size_bytes");
  return Number(must(res, "đo dung lượng"));
}

export async function cleanupOldMatches(cutoffIso: string): Promise<number> {
  const res = await db().rpc("cleanup_old_matches", { cutoff: cutoffIso });
  return Number(must(res, "dọn trận cũ"));
}
