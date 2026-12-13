import type { PromptItem } from "./types";

/**
 * Prompt dùng cho trận khi không chọn tay: prompt riêng của giải nếu có, không thì prompt mặc định.
 * Dùng chung cho máy chủ (khi phân tích) và giao diện (để báo trước prompt nào sẽ được dùng).
 */
export function choosePrompt(prompts: PromptItem[], leagueId: number | null): PromptItem | null {
  return prompts.find((p) => leagueId !== null && p.league_id === leagueId) ?? prompts.find((p) => p.is_default) ?? prompts[0] ?? null;
}
