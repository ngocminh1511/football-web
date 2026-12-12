import "server-only";
import { db, must } from "./client";

export async function getSetting<T>(key: string): Promise<T | null> {
  const res = await db().from("settings").select("value").eq("key", key).maybeSingle();
  const row = must(res, "đọc cài đặt") as { value: T } | null;
  return row ? row.value : null;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  must(await db().from("settings").upsert({ key, value, updated_at: new Date().toISOString() }), "ghi cài đặt");
}
