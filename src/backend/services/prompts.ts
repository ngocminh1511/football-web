import "server-only";
import type { PromptSaveInput } from "@/shared/schemas";
import type { PromptItem } from "@/shared/types";
import { addPromptVersion, createPrompt, deletePrompt, getPromptVersion, listPrompts, setDefaultPrompt, updatePromptMeta } from "../db/prompts";
import { HttpError } from "../security/auth";

export { listPrompts };

/** Lưu prompt: nội dung đổi thì tạo phiên bản mới (bản cũ vẫn xem được). */
export async function savePrompt(input: PromptSaveInput): Promise<PromptItem[]> {
  let id = input.id;
  if (!id) {
    id = await createPrompt(input.name, input.leagueId ?? null);
    await addPromptVersion(id, input.content);
  } else {
    const all = await listPrompts();
    const cur = all.find((p) => p.id === id);
    if (!cur) throw new HttpError(404, "Không tìm thấy prompt.");
    await updatePromptMeta(id, { name: input.name, league_id: input.leagueId ?? null });
    if (cur.latest?.content !== input.content) await addPromptVersion(id, input.content);
  }
  if (input.isDefault) await setDefaultPrompt(id);
  return listPrompts();
}

export async function removePrompt(id: string): Promise<PromptItem[]> {
  const all = await listPrompts();
  const p = all.find((x) => x.id === id);
  if (!p) throw new HttpError(404, "Không tìm thấy prompt.");
  if (p.is_default) throw new HttpError(400, "Không xóa được prompt mặc định. Đặt prompt khác làm mặc định trước.");
  await deletePrompt(id);
  return listPrompts();
}

export async function promptVersion(id: string) {
  const v = await getPromptVersion(id);
  if (!v) throw new HttpError(404, "Không tìm thấy phiên bản.");
  return { id: v.id, version: v.version, content: v.content, created_at: v.created_at };
}
