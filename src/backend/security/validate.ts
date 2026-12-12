import "server-only";
import type { z } from "zod";
import { HttpError, readJson } from "./auth";

export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const r = schema.safeParse(await readJson(req));
  if (!r.success) throw new HttpError(400, `Dữ liệu không hợp lệ: ${r.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  return r.data;
}

export function parseId(raw: string): number {
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0) throw new HttpError(400, "Mã trận không hợp lệ.");
  return n;
}
