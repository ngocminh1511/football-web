import "server-only";
import { db, must } from "./client";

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

export async function deleteExpiredCache(): Promise<number> {
  // Giữ dấu giới hạn gọi (rl:*) vì chúng tự hết hạn rất nhanh và nhỏ.
  const res = await db().from("api_cache").delete({ count: "exact" }).lt("expires_at", new Date().toISOString());
  must(res, "xóa cache");
  return res.count ?? 0;
}
