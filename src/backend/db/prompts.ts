import "server-only";
import type { PromptItem, PromptVersion } from "@/shared/types";
import { db, must } from "./client";

interface Row {
  id: string;
  name: string;
  league_id: number | null;
  is_default: boolean;
  prompt_versions: PromptVersion[];
}

export async function listPrompts(): Promise<PromptItem[]> {
  const res = await db().from("prompts").select("id,name,league_id,is_default,prompt_versions(id,version,content,created_at)").order("created_at");
  return (must(res, "đọc prompt") as Row[]).map((p) => {
    const versions = [...p.prompt_versions].sort((a, b) => b.version - a.version);
    return {
      id: p.id,
      name: p.name,
      league_id: p.league_id,
      is_default: p.is_default,
      latest: versions[0],
      versions: versions.map((v) => ({ id: v.id, version: v.version, created_at: v.created_at })),
    };
  });
}

export async function getPromptVersion(id: string): Promise<(PromptVersion & { prompt_id: string; prompts: { name: string } | null }) | null> {
  const res = await db().from("prompt_versions").select("id,version,content,created_at,prompt_id,prompts(name)").eq("id", id).maybeSingle();
  return must(res, "đọc prompt") as unknown as (PromptVersion & { prompt_id: string; prompts: { name: string } | null }) | null;
}

export async function createPrompt(name: string, leagueId: number | null): Promise<string> {
  const res = await db().from("prompts").insert({ name, league_id: leagueId }).select("id").single();
  return (must(res, "tạo prompt") as { id: string }).id;
}

export async function updatePromptMeta(id: string, patch: { name?: string; league_id?: number | null }): Promise<void> {
  must(await db().from("prompts").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id), "sửa prompt");
}

export async function setDefaultPrompt(id: string): Promise<void> {
  must(await db().from("prompts").update({ is_default: false }).eq("is_default", true), "đặt mặc định");
  must(await db().from("prompts").update({ is_default: true }).eq("id", id), "đặt mặc định");
}

export async function addPromptVersion(promptId: string, content: string): Promise<PromptVersion> {
  const last = await db().from("prompt_versions").select("version").eq("prompt_id", promptId).order("version", { ascending: false }).limit(1).maybeSingle();
  const next = ((must(last, "đọc prompt") as { version: number } | null)?.version ?? 0) + 1;
  const res = await db().from("prompt_versions").insert({ prompt_id: promptId, version: next, content }).select("id,version,content,created_at").single();
  return must(res, "ghi prompt") as PromptVersion;
}

export async function deletePrompt(id: string): Promise<void> {
  must(await db().from("prompts").delete().eq("id", id), "xóa prompt");
}
