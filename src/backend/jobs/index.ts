import "server-only";
import type { JobName } from "@/shared/constants";
import { backfillJob } from "./backfill";
import { cleanupJob } from "./cleanup";
import { oddsJob } from "./odds";
import { scheduleJob } from "./schedule";
import { settleJob } from "./settle";
import { statsJob } from "./stats";
import { runJob } from "./runner";

import { getBackfillState } from "./backfill";

export { getBackfillState, markBackfillDone, startBackfill } from "./backfill";

const JOB_FNS: Record<JobName, () => Promise<unknown>> = {
  schedule: scheduleJob,
  stats: statsJob,
  odds: oddsJob,
  settle: settleJob,
  cleanup: cleanupJob,
  backfill: backfillJob,
};

export async function runNamedJob(name: JobName, opts: { manual?: boolean } = {}) {
  // Hàng đợi nạp bù rỗng thì không ghi log (lịch gọi mỗi 2 phút).
  if (name === "backfill" && !(await getBackfillState()).queue.length) return { idle: true };
  return runJob(name, JOB_FNS[name], opts);
}
