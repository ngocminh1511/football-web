import "server-only";
import type { Provider } from "@/shared/constants";
import type { ApiKeyItem } from "@/shared/types";
import type { ApiKeyCreate, ApiKeyUpdate } from "@/shared/schemas";
import {
  deleteKeyRow,
  getActiveKeyRow,
  getKeyRow,
  insertKeyRow,
  listKeyMeta,
  setActiveKey,
  updateKeyRow,
  type ApiKeyMeta,
  type KeyProvider,
} from "../db/api-keys";
import { decrypt, encrypt } from "../security/crypto";
import { HttpError } from "../security/auth";
import { forgetApiKey, probeIsportsKey } from "../isports";
import { listProviderModelsWithKey, testProviderKey, type ModelOption } from "../ai";

const toItem = (m: ApiKeyMeta): ApiKeyItem => ({
  id: m.id,
  provider: m.provider,
  label: m.label,
  last4: m.last4,
  isActive: m.is_active,
  createdAt: m.created_at,
  updatedAt: m.updated_at,
});

/** Danh sách khóa (chỉ 4 ký tự cuối, không bao giờ trả giá trị khóa). */
export async function listApiKeys(): Promise<ApiKeyItem[]> {
  return (await listKeyMeta()).map(toItem);
}

async function mustGet(id: string) {
  const row = await getKeyRow(id);
  if (!row) throw new HttpError(404, "Không tìm thấy khóa.");
  return row;
}

function afterChange(provider: KeyProvider) {
  if (provider === "isports") forgetApiKey();
}

/** Thêm khóa. Khóa đầu tiên của nhà cung cấp (hoặc khi chọn "dùng ngay") thành khóa đang dùng. */
export async function addApiKey(input: ApiKeyCreate): Promise<ApiKeyItem> {
  const value = input.value.trim();
  const existing = (await listKeyMeta()).filter((k) => k.provider === input.provider);
  const label = input.label.trim() || `Khóa ${existing.length + 1}`;
  const meta = await insertKeyRow({ provider: input.provider, label, ...encrypt(value), last4: value.slice(-4) });
  if (input.activate || !existing.some((k) => k.is_active)) {
    await setActiveKey(input.provider, meta.id);
    meta.is_active = true;
  }
  afterChange(input.provider);
  return toItem(meta);
}

/** Đổi tên, thay giá trị khóa, hoặc chọn làm khóa đang dùng. */
export async function updateApiKey(id: string, patch: ApiKeyUpdate): Promise<void> {
  const row = await mustGet(id);
  const change: Parameters<typeof updateKeyRow>[1] = {};
  if (patch.label !== undefined) change.label = patch.label.trim() || row.label;
  if (patch.value) {
    const v = patch.value.trim();
    Object.assign(change, encrypt(v), { last4: v.slice(-4) });
  }
  if (Object.keys(change).length) await updateKeyRow(id, change);
  if (patch.activate) await setActiveKey(row.provider, id);
  afterChange(row.provider);
}

/** Xóa khóa. Nếu là khóa đang dùng thì chuyển sang khóa thêm gần nhất còn lại. */
export async function removeApiKey(id: string): Promise<void> {
  const row = await mustGet(id);
  await deleteKeyRow(id);
  if (row.is_active) {
    const rest = (await listKeyMeta()).filter((k) => k.provider === row.provider);
    const next = rest[rest.length - 1];
    if (next) await setActiveKey(row.provider, next.id);
  }
  afterChange(row.provider);
}

/** Nút Kiểm tra: thử đúng khóa được bấm, kể cả khi chưa phải khóa đang dùng. */
export async function testApiKey(id: string): Promise<string> {
  const row = await mustGet(id);
  const value = decrypt(row);
  if (row.provider === "isports") {
    const n = await probeIsportsKey(value, new Date().toISOString().slice(0, 10));
    return `OK (${n} trận hôm nay, tốn 1 lượt)`;
  }
  return testProviderKey(row.provider, value);
}

/** Giá trị khóa đang dùng. Chỉ dùng ở máy chủ, không trả về trình duyệt, không ghi log. */
export async function getActiveKeyValue(provider: KeyProvider): Promise<string | null> {
  const row = await getActiveKeyRow(provider);
  return row ? decrypt(row) : null;
}

export async function requireProviderKey(provider: Provider): Promise<string> {
  const key = await getActiveKeyValue(provider);
  if (!key) throw new HttpError(400, `Chưa có khóa ${provider === "claude" ? "Claude" : "Gemini"} đang dùng. Thêm khóa ở trang Cài đặt.`);
  return key;
}

/** Model của một nhà cung cấp, lấy bằng khóa đang dùng. Chưa có khóa thì trả hasKey = false. */
export async function listProviderModels(provider: Provider): Promise<{ hasKey: boolean; models: ModelOption[] }> {
  const key = await getActiveKeyValue(provider);
  if (!key) return { hasKey: false, models: [] };
  return { hasKey: true, models: await listProviderModelsWithKey(provider, key) };
}
