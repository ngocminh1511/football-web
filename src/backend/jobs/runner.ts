import "server-only";
import type { JobName } from "@/shared/constants";
import { finishJobLog, startJobLog } from "../db/job-logs";
import { getAppSettings } from "../services/settings";

/** Chạy một việc nền: kiểm tra bật/tắt, ghi job_logs (giờ chạy, kết quả, lỗi). */
export async function runJob(name: JobName, fn: () => Promise<unknown>, opts: { manual?: boolean } = {}) {
  const settings = await getAppSettings();
  if (!opts.manual && settings.jobsEnabled[name] === false) return { skipped: true, reason: "đang tắt" };
  const id = await startJobLog(name);
  try {
    const result = await fn();
    await finishJobLog(id, true, result ?? null, null);
    return { ok: true, result };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await finishJobLog(id, false, null, msg.slice(0, 1000));
    throw e;
  }
}

/** Ngày theo GMT+0 (iSports tính ngày theo GMT+0). */
export function utcDate(offsetDays = 0): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}
