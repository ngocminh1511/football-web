import "server-only";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { analysisOutputSchema } from "@/shared/schemas";
import { AiError, type ModelCall, type ModelOption, type ModelReply } from "./types";

const jsonSchema = z.toJSONSchema(analysisOutputSchema);

export async function callGemini(apiKey: string, call: ModelCall): Promise<ModelReply> {
  if (!call.model) throw new AiError("Chưa điền tên model Gemini trong Cài đặt.");
  const ai = new GoogleGenAI({ apiKey });
  try {
    const res = await ai.models.generateContent({
      model: call.model,
      contents: call.prompt,
      config: {
        systemInstruction: call.system,
        responseMimeType: "application/json",
        responseJsonSchema: jsonSchema,
        abortSignal: AbortSignal.timeout(240_000),
      },
    });
    const text = res.text ?? "";
    if (!text) throw new AiError(`Gemini không trả nội dung (${res.candidates?.[0]?.finishReason ?? "không rõ"}).`);
    return { text, parsed: null, model: call.model };
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError(`Gemini lỗi: ${e instanceof Error ? e.message.slice(0, 300) : "không rõ"}`);
  }
}

export async function testGemini(apiKey: string): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  try {
    const pager = await ai.models.list({ config: { pageSize: 1 } });
    return `OK (${pager.page[0]?.name ?? "không có model"})`;
  } catch (e) {
    throw new AiError(`Khóa Gemini lỗi: ${e instanceof Error ? e.message.slice(0, 200) : "không rõ"}`);
  }
}

/** Danh sách model Gemini sinh được nội dung (generateContent) mà khóa này dùng được. */
export async function listGeminiModels(apiKey: string): Promise<ModelOption[]> {
  const ai = new GoogleGenAI({ apiKey });
  try {
    const out: ModelOption[] = [];
    for await (const m of await ai.models.list({ config: { pageSize: 100 } })) {
      if (!m.name || (m.supportedActions && !m.supportedActions.includes("generateContent"))) continue;
      const id = m.name.replace(/^models\//, "");
      out.push({ id, label: m.displayName ? `${m.displayName} (${id})` : id });
    }
    return out.sort((a, b) => b.id.localeCompare(a.id));
  } catch (e) {
    throw new AiError(`Không lấy được danh sách model Gemini: ${e instanceof Error ? e.message.slice(0, 200) : "lỗi không rõ"}`);
  }
}
