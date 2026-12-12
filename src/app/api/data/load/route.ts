import { z } from "zod";
import { handle, loadDay, parseBody } from "@/backend/api";

export const maxDuration = 300;

/** POST /api/data/load { kind: "schedule" | "stats", date: "YYYY-MM-DD" (GMT+0) } — tải tay một ngày. */
export const POST = handle(async (req: Request) => {
  const { kind, date } = await parseBody(req, z.object({ kind: z.enum(["schedule", "stats"]), date: z.string() }));
  return loadDay(kind, date);
});
