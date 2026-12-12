import "server-only";
import { JOBS } from "@/shared/constants";
import type { JobStatus, SettingsResponse } from "@/shared/types";
import { recentJobLogs } from "../db/job-logs";
import { listLeagues, updateLeague } from "../db/leagues";
import { getSetting } from "../db/settings";
import { getBackfillState } from "../jobs";
import { getAppSettings } from "./settings";
import { listApiKeys } from "./api-keys";

export async function jobStatuses(): Promise<JobStatus[]> {
  const settings = await getAppSettings();
  return Promise.all(
    JOBS.map(async (job) => {
      const logs = await recentJobLogs(job, 5);
      let consecutiveFailures = 0;
      for (const l of logs) {
        if (l.ok === false) consecutiveFailures++;
        else break;
      }
      const last = logs[0];
      return {
        job,
        enabled: settings.jobsEnabled[job] !== false,
        lastRun: last?.started_at ?? null,
        lastOk: last?.ok ?? null,
        lastError: last?.error ?? null,
        lastResult: last?.result ?? null,
        consecutiveFailures,
      };
    }),
  );
}

export async function getSettingsPage(): Promise<SettingsResponse> {
  const [settings, keys, jobs, backfill, size, leagues] = await Promise.all([
    getAppSettings(),
    listApiKeys(),
    jobStatuses(),
    getBackfillState(),
    getSetting<{ mb: number }>("db_size"),
    listLeagues(),
  ]);
  leagues.sort((a, b) => Number(b.is_starred) - Number(a.is_starred) || b.priority - a.priority || a.name.localeCompare(b.name));
  return { settings, keys, jobs, backfill, dbSizeMb: size?.mb ?? null, leagues };
}

export { updateLeague };
