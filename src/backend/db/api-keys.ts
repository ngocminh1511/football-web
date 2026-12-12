import "server-only";
import { db, must } from "./client";

export type KeyProvider = "isports" | "claude" | "gemini";
export interface ApiKeyRow {
  id: string;
  provider: KeyProvider;
  label: string;
  cipher: string;
  iv: string;
  tag: string;
  last4: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
export type ApiKeyMeta = Omit<ApiKeyRow, "cipher" | "iv" | "tag">;

const META = "id,provider,label,last4,is_active,created_at,updated_at";

export async function listKeyMeta(): Promise<ApiKeyMeta[]> {
  const res = await db().from("api_keys").select(META).order("created_at");
  return must(res, "đọc khóa") as ApiKeyMeta[];
}

export async function getKeyRow(id: string): Promise<ApiKeyRow | null> {
  const res = await db().from("api_keys").select("*").eq("id", id).maybeSingle();
  return must(res, "đọc khóa") as ApiKeyRow | null;
}

export async function getActiveKeyRow(provider: KeyProvider): Promise<ApiKeyRow | null> {
  const res = await db().from("api_keys").select("*").eq("provider", provider).eq("is_active", true).maybeSingle();
  return must(res, "đọc khóa") as ApiKeyRow | null;
}

export async function insertKeyRow(row: Pick<ApiKeyRow, "provider" | "label" | "cipher" | "iv" | "tag" | "last4">): Promise<ApiKeyMeta> {
  const res = await db().from("api_keys").insert(row).select(META).single();
  return must(res, "lưu khóa") as ApiKeyMeta;
}

export async function updateKeyRow(id: string, patch: Partial<Pick<ApiKeyRow, "label" | "cipher" | "iv" | "tag" | "last4">>): Promise<void> {
  must(await db().from("api_keys").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id), "sửa khóa");
}

export async function deleteKeyRow(id: string): Promise<void> {
  must(await db().from("api_keys").delete().eq("id", id), "xóa khóa");
}

/** Đặt một khóa làm khóa đang dùng của nhà cung cấp đó (bỏ chọn khóa cũ trước để không vướng chỉ mục duy nhất). */
export async function setActiveKey(provider: KeyProvider, id: string): Promise<void> {
  const now = new Date().toISOString();
  must(await db().from("api_keys").update({ is_active: false, updated_at: now }).eq("provider", provider).eq("is_active", true), "đổi khóa");
  must(await db().from("api_keys").update({ is_active: true, updated_at: now }).eq("id", id), "đổi khóa");
}
