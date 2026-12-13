import "server-only";
import { db, must } from "./client";

export interface PushRow {
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
  last_ok_at: string | null;
}

export async function savePushSubscription(row: { endpoint: string; p256dh: string; auth: string; user_agent: string | null }): Promise<void> {
  must(await db().from("push_subscriptions").upsert(row), "lưu thiết bị nhận thông báo");
}

export async function deletePushSubscription(endpoint: string): Promise<void> {
  must(await db().from("push_subscriptions").delete().eq("endpoint", endpoint), "xóa thiết bị nhận thông báo");
}

export async function listPushSubscriptions(): Promise<PushRow[]> {
  return must(await db().from("push_subscriptions").select("*").order("created_at"), "đọc thiết bị nhận thông báo") as PushRow[];
}

export async function markPushOk(endpoint: string): Promise<void> {
  await db().from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).eq("endpoint", endpoint);
}
