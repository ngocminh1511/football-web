import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { analysisOutputSchema } from "@/shared/schemas";
import { AiError, type ModelCall, type ModelOption, type ModelReply } from "./types";

export async function callClaude(apiKey: string, call: ModelCall): Promise<ModelReply> {
  const client = new Anthropic({ apiKey, timeout: 240_000, maxRetries: 1 });
  try {
    const res = await client.beta.messages.parse({
      model: call.model,
      max_tokens: 16000,
      // Nếu model chính từ chối vì bộ lọc an toàn, API tự chạy lại trên model dự phòng.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: call.system,
      messages: [{ role: "user", content: call.prompt }],
      output_config: { format: zodOutputFormat(analysisOutputSchema) },
    });
    if (res.stop_reason === "refusal") throw new AiError("Claude từ chối trả lời yêu cầu này.");
    if (res.stop_reason === "max_tokens") throw new AiError("Claude trả lời quá dài, bị cắt.");
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return { text, parsed: res.parsed_output ?? null, model: res.model };
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("Khóa Claude không hợp lệ.");
    if (e instanceof Anthropic.RateLimitError) throw new AiError("Claude đang giới hạn tốc độ, thử lại sau.");
    if (e instanceof Anthropic.BadRequestError) throw new AiError(`Claude báo lỗi yêu cầu: ${e.message}`);
    if (e instanceof Anthropic.APIError) throw new AiError(`Claude lỗi ${e.status ?? ""}: ${e.message}`);
    throw new AiError(`Không gọi được Claude: ${e instanceof Error ? e.message : "lỗi không rõ"}`);
  }
}

/** Kiểm tra khóa: liệt kê model (không tốn token). */
export async function testClaude(apiKey: string): Promise<string> {
  const client = new Anthropic({ apiKey, timeout: 20_000, maxRetries: 0 });
  try {
    const page = await client.models.list({ limit: 1 });
    return `OK (${page.data[0]?.id ?? "không có model"})`;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("Khóa Claude không hợp lệ.");
    if (e instanceof Anthropic.APIError) throw new AiError(`Claude lỗi ${e.status ?? ""}: ${e.message}`);
    throw new AiError("Không gọi được Claude.");
  }
}

/** Danh sách model Claude mà khóa này dùng được (mới nhất trước). */
export async function listClaudeModels(apiKey: string): Promise<ModelOption[]> {
  const client = new Anthropic({ apiKey, timeout: 20_000, maxRetries: 1 });
  try {
    const out: ModelOption[] = [];
    for await (const m of client.models.list({ limit: 100 })) out.push({ id: m.id, label: m.display_name || m.id });
    return out;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("Khóa Claude không hợp lệ.");
    if (e instanceof Anthropic.APIError) throw new AiError(`Claude lỗi ${e.status ?? ""}: ${e.message}`);
    throw new AiError("Không lấy được danh sách model Claude.");
  }
}
