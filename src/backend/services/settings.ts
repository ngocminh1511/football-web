import "server-only";
import { DEFAULT_CLAUDE_MODEL, JOBS } from "@/shared/constants";
import { appSettingsSchema, type AppSettings } from "@/shared/schemas";
import { getSetting, setSetting } from "../db/settings";

export const DEFAULT_SETTINGS: AppSettings = {
  defaultProvider: "claude",
  claudeModel: DEFAULT_CLAUDE_MODEL,
  geminiModel: "",
  jobsEnabled: Object.fromEntries(JOBS.map((j) => [j, true])),
  cornerOddsForStarred: false,
};

export async function getAppSettings(): Promise<AppSettings> {
  const stored = await getSetting<Partial<AppSettings>>("app");
  const merged = { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
  merged.jobsEnabled = { ...DEFAULT_SETTINGS.jobsEnabled, ...(stored?.jobsEnabled ?? {}) };
  const parsed = appSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export async function saveAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getAppSettings();
  const next = appSettingsSchema.parse({
    ...current,
    ...patch,
    jobsEnabled: { ...current.jobsEnabled, ...(patch.jobsEnabled ?? {}) },
  });
  await setSetting("app", next);
  return next;
}
