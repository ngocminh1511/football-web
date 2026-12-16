import "server-only";
import { chunk, db, must } from "./client";

export interface CacheEntry<T = unknown> {
  key: string;
  body: T;
  fetched_at: string;
  expires_at: string;
}

export async function getCache<T>(key: string): Promise<CacheEntry<T> | null> {
  const res = await db().from("api_cache").select("*").eq("key", key).maybeSingle();
  return must(res, "đọc cache") as CacheEntry<T> | null;
}

export async function setCache(key: string, body: unknown, ttlSeconds: number): Promise<void> {
  const now = new Date();
  const res = await db()
    .from("api_cache")
    .upsert({ key, body, fetched_at: now.toISOString(), expires_at: new Date(now.getTime() + ttlSeconds * 1000).toISOString() });
  must(res, "ghi cache");
}

/** Ghi nhiều khóa một lần (mỗi khóa có thời hạn riêng). */
export async function setCacheMany(entries: { key: string; body: unknown; ttlSeconds: number }[]): Promise<void> {
  if (!entries.length) return;
  const now = new Date();
  const rows = entries.map((e) => ({
    key: e.key,
    body: e.body,
    fetched_at: now.toISOString(),
    expires_at: new Date(now.getTime() + e.ttlSeconds * 1000).toISOString(),
  }));
  for (const part of chunk(rows, 200)) must(await db().from("api_cache").upsert(part), "ghi cache");
}

/** Hạn của một bản cache còn hiệu lực không. */
export function isFresh<T>(e: CacheEntry<T> | null): e is CacheEntry<T> {
  return !!e && Date.parse(e.expires_at) > Date.now();
}

export async function deleteExpiredCache(): Promise<number> {
  // Giữ dấu giới hạn gọi (rl:*) vì chúng tự hết hạn rất nhanh và nhỏ.
  const res = await db().from("api_cache").delete({ count: "exact" }).lt("expires_at", new Date().toISOString());
  must(res, "xóa cache");
  return res.count ?? 0;
}
