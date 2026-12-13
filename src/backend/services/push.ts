import "server-only";
import webpush from "web-push";
import type { PushSubscriptionInput } from "@/shared/schemas";
import { deletePushSubscription, listPushSubscriptions, markPushOk, savePushSubscription } from "../db/push";
import { getSetting, setSetting } from "../db/settings";
import { decrypt, encrypt, type Encrypted } from "../security/crypto";

interface StoredVapid {
  publicKey: string;
  privateKey: Encrypted;
}

let vapid: { publicKey: string; privateKey: string } | null = null;

/**
 * Cặp khóa VAPID để ký thông báo đẩy. Lần đầu tự tạo và lưu vào bảng settings
 * (khóa riêng mã hóa bằng APP_SECRET), nên không cần đặt thêm biến môi trường.
 */
async function getVapid(): Promise<{ publicKey: string; privateKey: string }> {
  if (vapid) return vapid;
  const stored = await getSetting<StoredVapid>("vapid");
  if (stored?.publicKey && stored.privateKey) {
    vapid = { publicKey: stored.publicKey, privateKey: decrypt(stored.privateKey) };
  } else {
    const k = webpush.generateVAPIDKeys();
    await setSetting("vapid", { publicKey: k.publicKey, privateKey: encrypt(k.privateKey) } satisfies StoredVapid);
    vapid = k;
  }
  return vapid;
}

export async function getPushPublicKey(): Promise<{ publicKey: string; devices: number }> {
  const [k, subs] = await Promise.all([getVapid(), listPushSubscriptions()]);
  return { publicKey: k.publicKey, devices: subs.length };
}

export async function subscribePush(sub: PushSubscriptionInput, userAgent: string | null): Promise<{ ok: true }> {
  await savePushSubscription({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, user_agent: userAgent?.slice(0, 300) ?? null });
  return { ok: true };
}

export async function unsubscribePush(endpoint: string): Promise<{ ok: true }> {
  await deletePushSubscription(endpoint);
  return { ok: true };
}

export interface PushPayload {
  title: string;
  body: string;
  /** Trang mở khi bấm vào thông báo. */
  url: string;
  /** Cùng tag thì thông báo mới thay thông báo cũ. */
  tag?: string;
}

/** Gửi tới mọi thiết bị đã bật thông báo. Thiết bị đã gỡ (404/410) thì xóa khỏi danh sách. */
export async function sendPush(payload: PushPayload): Promise<{ sent: number; failed: number }> {
  const subs = await listPushSubscriptions();
  if (!subs.length) return { sent: 0, failed: 0 };
  const k = await getVapid();
  const opts = {
    vapidDetails: { subject: process.env.VAPID_SUBJECT || "mailto:noreply@example.com", publicKey: k.publicKey, privateKey: k.privateKey },
    TTL: 3600,
    urgency: "high" as const,
  };
  let sent = 0;
  let failed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), opts);
        sent++;
        await markPushOk(s.endpoint);
      } catch (e) {
        failed++;
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await deletePushSubscription(s.endpoint);
        else console.error("[push]", status, e instanceof Error ? e.message : e);
      }
    }),
  );
  return { sent, failed };
}

export function sendTestPush(): Promise<{ sent: number; failed: number }> {
  return sendPush({ title: "Phân tích trận", body: "Thông báo đã hoạt động trên thiết bị này.", url: "/", tag: "test" });
}
