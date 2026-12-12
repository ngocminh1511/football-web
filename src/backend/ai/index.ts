import "server-only";
import type { Provider } from "@/shared/constants";
import type { AnalysisOutput } from "@/shared/schemas";
import type { OddsLine } from "@/shared/types";
import { callClaude, listClaudeModels, testClaude } from "./claude";
import { callGemini, listGeminiModels, testGemini } from "./gemini";
import { AiError, type ModelOption, type ModelReply } from "./types";
import { SYSTEM_PROMPT } from "./prompt";
import { extractJson, validateOutput } from "./validate";

export { AiError, type ModelOption } from "./types";
export { SYSTEM_PROMPT, fillPrompt, placeholderValues, type AnalysisInput } from "./prompt";

async function call(provider: Provider, apiKey: string, model: string, prompt: string): Promise<ModelReply> {
  const c = { model, system: SYSTEM_PROMPT, prompt };
  return provider === "claude" ? callClaude(apiKey, c) : callGemini(apiKey, c);
}

function check(reply: ModelReply, odds: OddsLine[]) {
  let raw: unknown = reply.parsed;
  if (raw === null) {
    try {
      raw = extractJson(reply.text);
    } catch (e) {
      return { output: null, errors: [`JSON không đọc được: ${e instanceof Error ? e.message : ""}`] };
    }
  }
  return validateOutput(raw, odds);
}

/** Gọi model; sai mẫu hoặc mốc/giá không khớp thì gọi lại một lần, vẫn sai thì báo lỗi. */
export async function runAnalysis(args: {
  provider: Provider;
  apiKey: string;
  model: string;
  prompt: string;
  odds: OddsLine[];
}): Promise<{ output: AnalysisOutput; text: string; model: string; attempts: number }> {
  const first = await call(args.provider, args.apiKey, args.model, args.prompt);
  const r1 = check(first, args.odds);
  if (r1.output) return { output: r1.output, text: first.text, model: first.model, attempts: 1 };

  const retryPrompt = `${args.prompt}\n\n---\nLần trả lời trước không hợp lệ:\n- ${r1.errors.join("\n- ")}\nHãy trả lại JSON đúng mẫu, mốc và giá lấy đúng từ phần Kèo.`;
  const second = await call(args.provider, args.apiKey, args.model, retryPrompt);
  const r2 = check(second, args.odds);
  if (r2.output) return { output: r2.output, text: second.text, model: second.model, attempts: 2 };
  throw new AiError(`Model trả kết quả không hợp lệ sau 2 lần: ${r2.errors.join("; ")}`);
}

export async function testProviderKey(provider: Provider, apiKey: string): Promise<string> {
  return provider === "claude" ? testClaude(apiKey) : testGemini(apiKey);
}

export async function listProviderModelsWithKey(provider: Provider, apiKey: string): Promise<ModelOption[]> {
  return provider === "claude" ? listClaudeModels(apiKey) : listGeminiModels(apiKey);
}
