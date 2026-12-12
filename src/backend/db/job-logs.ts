import "server-only";
import { db, must } from "./client";

export interface JobLogRow {
  id: number;
  job: string;
  started_at: string;
  finished_at: string | null;
  ok: boolean | null;
  result: unknown;
  error: string | null;
}

export async function startJobLog(job: string): Promise<number> {
  const res = await db().from("job_logs").insert({ job }).select("id").single();
  return (must(res, "ghi log") as { id: number }).id;
}

export async function finishJobLog(id: number, ok: boolean, result: unknown, error: string | null): Promise<void> {
  must(
    await db().from("job_logs").update({ ok, result, error, finished_at: new Date().toISOString() }).eq("id", id),
    "ghi log",
  );
}

/** Các lần chạy gần nhất của một việc, mới nhất trước. */
export async function recentJobLogs(job: string, limit = 5): Promise<JobLogRow[]> {
  const res = await db().from("job_logs").select("*").eq("job", job).order("started_at", { ascending: false }).limit(limit);
  return must(res, "đọc log") as JobLogRow[];
}

export async function deleteOldJobLogs(beforeIso: string): Promise<number> {
  const res = await db().from("job_logs").delete({ count: "exact" }).lt("started_at", beforeIso);
  must(res, "xóa log");
  return res.count ?? 0;
}
