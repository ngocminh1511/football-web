import "server-only";
import type { JobName } from "@/shared/constants";
import { backfillJob } from "./backfill";
import { cleanupJob } from "./cleanup";
import { oddsJob } from "./odds";
import { scheduleJob } from "./schedule";
import { statsJob } from "./stats";
import { runJob } from "./runner";
import { runScheduledAnalyses } from "../services/schedule";
import { settleWithResults } from "../services/catch-up";
import { pendingSchedules } from "../db/schedules";
import { SCHEDULE_LINEUP_FROM_MIN } from "@/shared/constants";

import { getBackfillState } from "./backfill";

export { getBackfillState, markBackfillDone, startBackfill } from "./backfill";

const JOB_FNS: Record<JobName, () => Promise<unknown>> = {
  schedule: scheduleJob,
  stats: statsJob,
  odds: oddsJob,
  settle: settleWithResults,
  cleanup: cleanupJob,
  backfill: backfillJob,
  analyze: runScheduledAnalyses,
};

export async function runNamedJob(name: JobName, opts: { manual?: boolean } = {}) {
  // Hàng đợi nạp bù rỗng thì không ghi log (lịch gọi mỗi 2 phút).
  if (name === "backfill" && !(await getBackfillState()).queue.length) return { idle: true };
  // Không có lịch hẹn nào sắp tới thì cũng không ghi log (lịch gọi mỗi 5 phút).
  if (name === "analyze" && !opts.manual) {
    const soon = new Date(Date.now() + (SCHEDULE_LINEUP_FROM_MIN + 1) * 60_000).toISOString();
    if (!(await pendingSchedules(soon)).length) return { idle: true };
  }
  return runJob(name, JOB_FNS[name], opts);
}
