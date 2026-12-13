import "server-only";
import type { Provider } from "@/shared/constants";
import { db, must } from "./client";

export interface AnalysisRow {
  id: string;
  match_id: number;
  provider: Provider;
  model: string;
  prompt_version_id: string | null;
  input: unknown;
  input_hash: string;
  prompt_text: string;
  output: unknown;
  error: string | null;
  created_at: string;
  prompt_versions?: { version: number; prompts: { id: string; name: string } | null } | null;
}

const COLUMNS = "*,prompt_versions(version,prompts(id,name))";

export async function findAnalysisByHash(hash: string): Promise<AnalysisRow | null> {
  const res = await db()
    .from("analyses")
    .select(COLUMNS)
    .eq("input_hash", hash)
    .is("error", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return must(res, "đọc phân tích") as AnalysisRow | null;
}

export async function listAnalyses(matchId: number): Promise<AnalysisRow[]> {
  const res = await db().from("analyses").select(COLUMNS).eq("match_id", matchId).order("created_at", { ascending: false }).limit(50);
  return must(res, "đọc phân tích") as AnalysisRow[];
}

export async function insertAnalysis(row: Omit<AnalysisRow, "id" | "created_at" | "prompt_versions">): Promise<AnalysisRow> {
  const res = await db().from("analyses").insert(row).select(COLUMNS).single();
  return must(res, "ghi phân tích") as AnalysisRow;
}

/** Trận chưa đá đã có nhận định (của bạn hoặc AI). */
export async function analyzedUpcomingMatchIds(fromIso: string, toIso: string): Promise<number[]> {
  const res = await db()
    .from("picks")
    .select("match_id")
    .gte("kickoff_utc", fromIso)
    .lt("kickoff_utc", toIso)
    .limit(1000);
  return [...new Set((must(res, "đọc nhận định") as { match_id: number }[]).map((r) => r.match_id))];
}

/** Kết quả (output) của nhiều nhận định theo mã. */
export async function analysisOutputs(ids: string[]): Promise<Map<string, unknown>> {
  if (!ids.length) return new Map();
  const res = await db().from("analyses").select("id,output").in("id", ids);
  return new Map((must(res, "đọc nhận định") as { id: string; output: unknown }[]).map((r) => [r.id, r.output]));
}
