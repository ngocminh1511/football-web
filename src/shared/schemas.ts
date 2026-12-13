import { z } from "zod";
import { MARKETS, PROVIDERS, SCHEDULE_MODES, SELECTIONS } from "./constants";

/** Mẫu JSON model phải trả về (mục 6 của đặc tả). */
export const analysisMarketSchema = z.object({
  market: z.enum(MARKETS),
  pick: z.enum(["home", "away", "over", "under", "skip"]),
  line: z.number().nullable(),
  price: z.number().nullable(),
  confidence: z.number().int().min(1).max(5),
  reasons: z.array(z.string()),
  risks: z.array(z.string()),
});

export const analysisOutputSchema = z.object({
  summary: z.string(),
  markets: z.array(analysisMarketSchema),
  missing_data: z.array(z.string()),
});
export type AnalysisOutput = z.infer<typeof analysisOutputSchema>;
export type AnalysisMarket = z.infer<typeof analysisMarketSchema>;

export const analyzeRequestSchema = z.object({
  provider: z.enum(PROVIDERS).optional(),
  model: z.string().min(1).max(100).optional(),
  promptVersionId: z.string().uuid().optional(),
  preview: z.boolean().optional(),
  force: z.boolean().optional(),
});
export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>;

/** "Nhận định của tôi". line theo góc nhìn hiển thị (chủ nhà chấp là số âm). */
export const myPickSchema = z.object({
  market: z.enum(MARKETS),
  selection: z.enum(SELECTIONS).nullable(), // null = xóa nhận định
  line: z.number().optional(),
  price: z.number().positive().optional(),
  note: z.string().max(1000).optional(),
});
export type MyPickInput = z.infer<typeof myPickSchema>;

export const KEY_PROVIDERS = ["isports", "claude", "gemini"] as const;
export const apiKeyCreateSchema = z.object({
  provider: z.enum(KEY_PROVIDERS),
  label: z.string().max(60).default(""),
  value: z.string().trim().min(8).max(500),
  activate: z.boolean().default(false),
});
export type ApiKeyCreate = z.infer<typeof apiKeyCreateSchema>;
export const apiKeyUpdateSchema = z.object({
  label: z.string().max(60).optional(),
  value: z.string().trim().min(8).max(500).optional(),
  activate: z.boolean().optional(),
});
export type ApiKeyUpdate = z.infer<typeof apiKeyUpdateSchema>;

export const appSettingsSchema = z.object({
  defaultProvider: z.enum(PROVIDERS),
  claudeModel: z.string().min(1).max(100),
  geminiModel: z.string().max(100),
  jobsEnabled: z.record(z.string(), z.boolean()),
  cornerOddsForStarred: z.boolean(),
});
export type AppSettings = z.infer<typeof appSettingsSchema>;

export const leagueUpdateSchema = z.object({
  id: z.number().int(),
  is_starred: z.boolean().optional(),
  priority: z.number().int().min(-1000).max(1000).optional(),
});

export const promptSaveSchema = z.object({
  id: z.string().uuid().optional(), // không có = tạo mới
  name: z.string().min(1).max(100),
  content: z.string().min(1).max(50_000),
  leagueId: z.number().int().nullable().optional(),
  isDefault: z.boolean().optional(),
});
export type PromptSaveInput = z.infer<typeof promptSaveSchema>;

export const scheduleRequestSchema = z.object({
  mode: z.enum(SCHEDULE_MODES),
  provider: z.enum(PROVIDERS).optional(),
  model: z.string().min(1).max(100).optional(),
  promptVersionId: z.string().uuid().optional(),
});
export type ScheduleRequest = z.infer<typeof scheduleRequestSchema>;

/** PushSubscription.toJSON() của trình duyệt. */
export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(500), auth: z.string().min(1).max(200) }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
