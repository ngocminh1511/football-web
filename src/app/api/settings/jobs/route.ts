import { z } from "zod";
import { handle, markBackfillDone, parseBody, runNamedJob, startBackfill } from "@/backend/api";
import { JOBS } from "@/shared/constants";

export const maxDuration = 300;

/** Nút trong Cài đặt: bắt đầu nạp bù, hoặc chạy ngay một việc nền. */
export const POST = handle(async (req: Request) => {
  const body = await parseBody(
    req,
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("backfill"), days: z.number().int().min(1).max(30).optional() }),
      z.object({ action: z.literal("backfill-done"), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
      z.object({ action: z.literal("run"), job: z.enum(JOBS) }),
    ]),
  );
  if (body.action === "backfill") return startBackfill(body.days ?? 30);
  if (body.action === "backfill-done") return markBackfillDone(body.date);
  return runNamedJob(body.job, { manual: true });
});
