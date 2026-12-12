import "server-only";
import { NextResponse } from "next/server";
import { safeEqual } from "./crypto";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Chỉ lịch hẹn giờ (biết CRON_SECRET) mới gọi được việc nền. */
export function requireCron(req: Request): void {
  const expected = process.env.CRON_SECRET;
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!expected || !token || !safeEqual(token, expected)) throw new HttpError(401, "Sai CRON_SECRET.");
}

/**
 * Bọc route handler: đổi lỗi thành JSON. Hiện KHÔNG kiểm tra đăng nhập (giai đoạn thử nghiệm);
 * chỉ nhóm /api/cron kiểm tra CRON_SECRET.
 */
export function handle<A extends unknown[]>(
  fn: (req: Request, ...rest: A) => Promise<unknown>,
  opts: { auth?: "none" | "cron" } = { auth: "none" },
) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    try {
      if (opts.auth === "cron") requireCron(req);
      const result = await fn(req, ...rest);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error("[api]", e instanceof Error ? e.message : e);
      const msg = e instanceof Error ? e.message : "Lỗi không rõ.";
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Body không phải JSON.");
  }
}
