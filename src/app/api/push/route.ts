import { z } from "zod";
import { getPushPublicKey, handle, parseBody, subscribePush, unsubscribePush } from "@/backend/api";
import { pushSubscriptionSchema } from "@/shared/schemas";

export const dynamic = "force-dynamic";

/** Khóa công khai VAPID để trình duyệt đăng ký nhận thông báo. */
export const GET = handle(async () => getPushPublicKey());

export const POST = handle(async (req: Request) =>
  subscribePush(await parseBody(req, pushSubscriptionSchema), req.headers.get("user-agent")),
);

export const DELETE = handle(async (req: Request) => {
  const { endpoint } = await parseBody(req, z.object({ endpoint: z.string().url().max(2000) }));
  return unsubscribePush(endpoint);
});
