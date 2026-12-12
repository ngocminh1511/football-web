import "server-only";
import type { AnalysisOutput } from "@/shared/schemas";
import type { AnalysisSummary, Probabilities } from "@/shared/types";
import { listAnalyses, type AnalysisRow } from "../db/analyses";

export function toSummary(r: AnalysisRow): AnalysisSummary {
  const input = r.input as { probabilities?: Probabilities } | null;
  return {
    id: r.id,
    provider: r.provider,
    model: r.model,
    promptName: r.prompt_versions?.prompts?.name ?? null,
    promptVersion: r.prompt_versions?.version ?? null,
    output: (r.output as AnalysisOutput | null) ?? null,
    probabilities: input?.probabilities ?? null,
    error: r.error,
    createdAt: r.created_at,
  };
}

export async function listAnalysisSummaries(matchId: number): Promise<AnalysisSummary[]> {
  return (await listAnalyses(matchId)).map(toSummary);
}
