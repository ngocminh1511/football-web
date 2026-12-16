import "server-only";
import { getCache, setCache } from "../db/cache";
import { getActiveKeyRow } from "../db/api-keys";
import { decrypt } from "../security/crypto";

const BASE = "https://api.isportsapi.com/sport/football/";

/**
 * Khoảng cách tối thiểu giữa hai lần gọi một endpoint (giây), theo tài liệu iSports.
 * Endpoint không ghi trong tài liệu dùng mặc định 3 giây.
 */
const MIN_INTERVAL: Record<string, number> = {
  schedule: 65, // tài liệu ghi 60 giây; iSports tính chặt hơn nên chừa thêm 5 giây
  stats: 10,
  "odds/all": 10,
  "odds/cornershandicap/prematch": 10,
  "odds/cornerstotal/prematch": 10,
  lineups: 60,
  injury: 60,
  livescores: 10,
};
const DEFAULT_INTERVAL = 3;

export class IsportsError extends Error {}

export interface FetchResult<T> {
  data: T;
  fetchedAt: string;
  fromCache: boolean;
  stale: boolean;
}

export interface FetchOptions {
  /** Thời gian giữ trong cache (giây). */
  ttl: number;
  /** Bỏ qua cache còn hạn (nút Làm mới). Vẫn tôn trọng giới hạn gọi. */
  force?: boolean;
  /**
   * Khi chưa đủ khoảng cách gọi:
   * - "stale": trả bản cache cũ nếu có, không có thì chờ;
   * - "wait": luôn chờ (việc nền).
   */
  onLimit?: "stale" | "wait";
  /** Chờ tối đa bao nhiêu giây trước khi bỏ cuộc. */
  maxWait?: number;
  /**
   * false: không ghi phản hồi vào api_cache. Dùng cho request gom nhiều trận: danh sách mã đổi
   * mỗi lần nên bản lưu theo request không dùng lại được; nơi gọi tự lưu theo từng trận.
   */
  store?: boolean;
}

let cachedKey: { id: string; value: string; at: number } | null = null;

/** Cờ "hết lượt hôm nay" gắn với từng khóa: đổi sang khóa khác thì gọi lại được ngay. */
const quotaKey = (keyId: string) => `quota:isports:${keyId}`;
/** Khóa này đã bị đánh dấu hết lượt hôm nay chưa (để cảnh báo đúng khóa đang dùng). */
export async function isQuotaExhausted(keyId: string): Promise<boolean> {
  const q = await getCache<null>(quotaKey(keyId));
  return !!q && Date.parse(q.expires_at) > Date.now();
}

const QUOTA_MSG = "Đã hết lượt gọi iSports hôm nay (gói dùng thử 200 lần/ngày). Lượt mới có lại sau 7h sáng giờ Việt Nam; phần đã lưu vẫn xem được.";

/** Giây còn lại tới 0h GMT+0 (lúc iSports cấp lại lượt gọi). */
function secondsToUtcMidnight(): number {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5);
  return Math.max(60, Math.ceil((next - now.getTime()) / 1000));
}

function isFrequencyMessage(msg: string): boolean {
  return /frequency exceeds|slow down/i.test(msg);
}

function isQuotaMessage(msg: string): boolean {
  return /trials today|try again tomorrow/i.test(msg);
}

async function apiKey(): Promise<{ id: string; value: string }> {
  if (cachedKey && Date.now() - cachedKey.at < 60_000) return cachedKey;
  const row = await getActiveKeyRow("isports");
  if (!row) throw new IsportsError("Chưa có khóa iSports đang dùng. Thêm khóa ở trang Cài đặt.");
  cachedKey = { id: row.id, value: decrypt(row), at: Date.now() };
  return cachedKey;
}

export function forgetApiKey(): void {
  cachedKey = null;
}

function cacheKey(path: string, params: Record<string, string>): string {
  const qs = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return `is:${path}?${qs}`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Gọi iSports, có cache trong api_cache và giới hạn khoảng cách gọi cho từng endpoint. */
export async function isportsGet<T = unknown>(
  path: string,
  params: Record<string, string>,
  opts: FetchOptions,
  retried = false,
): Promise<FetchResult<T>> {
  const key = cacheKey(path, params);
  const cached = await getCache<T>(key);
  const now = Date.now();
  if (cached && !opts.force && Date.parse(cached.expires_at) > now) {
    return { data: cached.body, fetchedAt: cached.fetched_at, fromCache: true, stale: false };
  }

  // Đã hết lượt hôm nay: không gọi nữa (lần gọi lỗi cũng bị tính lượt), trả bản cũ nếu có.
  const k = await apiKey();
  const quota = await getCache<null>(quotaKey(k.id));
  if (quota && Date.parse(quota.expires_at) > now) {
    if (cached) return { data: cached.body, fetchedAt: cached.fetched_at, fromCache: true, stale: true };
    throw new IsportsError(QUOTA_MSG);
  }

  const interval = (MIN_INTERVAL[path] ?? DEFAULT_INTERVAL) * 1000;
  const rl = await getCache<null>(`rl:${path}`);
  const waitMs = rl ? interval - (now - Date.parse(rl.fetched_at)) : 0;
  if (waitMs > 0) {
    if (cached && (opts.onLimit ?? "stale") === "stale") {
      return { data: cached.body, fetchedAt: cached.fetched_at, fromCache: true, stale: true };
    }
    if (waitMs > (opts.maxWait ?? 65) * 1000) {
      throw new IsportsError(`iSports chỉ cho gọi ${path} mỗi ${Math.round(interval / 1000)} giây; bấm Làm mới sau khoảng ${Math.ceil(waitMs / 1000)} giây.`);
    }
    await sleep(waitMs + 200);
  }
  await setCache(`rl:${path}`, null, Math.ceil(interval / 1000) + 5);

  const url = new URL(path, BASE);
  url.searchParams.set("api_key", k.value);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
  } catch (e) {
    // Không đưa URL (có api_key) vào thông báo lỗi.
    throw new IsportsError(`Không gọi được iSports ${path}: ${e instanceof Error ? e.name : "lỗi mạng"}`);
  }
  // Tính khoảng cách gọi từ lúc iSports trả lời xong (phản hồi lớn có thể mất vài giây).
  await setCache(`rl:${path}`, null, Math.ceil(interval / 1000) + 5);
  if (!res.ok) throw new IsportsError(`iSports ${path} trả HTTP ${res.status}`);
  const body = (await res.json()) as { code?: number; message?: string; data?: unknown };
  if (typeof body.code === "number" && body.code !== 0) {
    const msg = body.message ?? "mã lỗi " + body.code;
    // Gọi quá dày: chờ đủ khoảng cách rồi thử lại một lần (việc nền, tải tay).
    if (isFrequencyMessage(msg) && !retried && (opts.onLimit ?? "stale") === "wait") {
      await sleep(interval + 1000);
      return isportsGet<T>(path, params, opts, true);
    }
    if (isQuotaMessage(msg)) {
      await setCache(quotaKey(k.id), null, secondsToUtcMidnight());
      if (cached) return { data: cached.body, fetchedAt: cached.fetched_at, fromCache: true, stale: true };
      throw new IsportsError(QUOTA_MSG);
    }
    throw new IsportsError(`iSports ${path}: ${msg}`);
  }
  const data = (body.data ?? null) as T;
  if (opts.store !== false) await setCache(key, data, opts.ttl);
  return { data, fetchedAt: new Date().toISOString(), fromCache: false, stale: false };
}

/** Thử một khóa iSports bất kỳ (kể cả khóa chưa dùng): gọi lịch hôm nay, không ghi cache. Tốn 1 lượt của khóa đó. */
export async function probeIsportsKey(value: string, date: string): Promise<number> {
  const url = new URL("schedule", BASE);
  url.searchParams.set("api_key", value);
  url.searchParams.set("date", date);
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
  } catch (e) {
    throw new IsportsError(`Không gọi được iSports: ${e instanceof Error ? e.name : "lỗi mạng"}`);
  }
  if (!res.ok) throw new IsportsError(`iSports trả HTTP ${res.status}`);
  const body = (await res.json()) as { code?: number; message?: string; data?: unknown };
  if (typeof body.code === "number" && body.code !== 0) {
    const msg = body.message ?? "mã lỗi " + body.code;
    throw new IsportsError(isQuotaMessage(msg) ? "Khóa hợp lệ nhưng đã hết lượt hôm nay." : `iSports: ${msg}`);
  }
  return Array.isArray(body.data) ? body.data.length : 0;
}
