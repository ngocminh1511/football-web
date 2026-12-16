import "server-only";
import { BATCH_MAX, FINISHED_STATUS, VOID_STATUSES, statusGroup } from "@/shared/constants";
import type { MatchListItem } from "@/shared/types";
import { getMatches, listMatchesBetween, pinnedMatchesBetween, updateMatchLive, upsertMatches } from "../db/matches";
import { unsettledPicksBefore } from "../db/picks";
import { getSetting, setSetting } from "../db/settings";
import { fetchLivescores, fetchMatchesById, parseSchedule } from "../isports";
import { settleJob } from "../jobs/settle";

/** iSports nhận tối đa 100 mã trận mỗi request. */
const CHUNK = BATCH_MAX;
/** Trận đá quá 3 ngày mà vẫn chưa có kết quả thì thôi hỏi (bước chấm sẽ hủy nhận định). */
const MAX_AGE_MS = 3 * 86_400_000;

const isFinal = (status: number) => status === FINISHED_STATUS || VOID_STATUSES.includes(status);

/**
 * Lấy trạng thái, tỷ số, góc mới nhất của các trận theo mã (gộp tối đa 100 trận một lượt iSports).
 * Trả số trận nhận được.
 */
export async function refreshMatchesById(ids: number[], maxWait: number): Promise<number> {
  let got = 0;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const r = await fetchMatchesById(ids.slice(i, i + CHUNK), { onLimit: "stale", maxWait });
    const rows = parseSchedule(r.data).matches;
    if (rows.length) await upsertMatches(rows);
    got += rows.length;
  }
  return got;
}

/**
 * Cập nhật kết quả các trận "của mình" rồi chấm nhận định:
 * trận có nhận định chưa chấm và trận đang theo dõi, đã bóng lăn (ít nhất `minAgeMin` phút),
 * chưa có kết quả cuối, trong vòng 3 ngày.
 *
 * - Trang Dự đoán, Hiệu quả, Theo dõi gọi với minAgeMin = 0 (thấy cả tỷ số đang đá), tối đa 1 lần/phút.
 * - Việc nền "settle" (15 phút) gọi với minAgeMin = 105: chỉ hỏi khi trận có thể đã xong.
 * Lỗi (hết lượt, đang giới hạn gọi) thì bỏ qua, trang vẫn hiện dữ liệu đã lưu.
 */
export async function catchUpResults(opts: { gateMs: number; minAgeMin: number; maxWait?: number }) {
  const out = { candidates: 0, fetched: 0, settle: null as unknown, skipped: false, error: null as string | null };
  try {
    const last = await getSetting<{ at: string; ok: boolean } | string>("catchup_at");
    if (opts.gateMs > 0 && last && typeof last === "object" && Date.now() - Date.parse(last.at) < (last.ok ? opts.gateMs : 60_000)) {
      out.skipped = true;
      return out;
    }
    // Đánh dấu trước để hai lần mở trang cùng lúc không gọi trùng.
    await setSetting("catchup_at", { at: new Date().toISOString(), ok: false });

    const now = Date.now();
    const startedBefore = new Date(now - opts.minAgeMin * 60_000).toISOString();
    const since = new Date(now - MAX_AGE_MS).toISOString();
    const [picks, pinned] = await Promise.all([unsettledPicksBefore(startedBefore), pinnedMatchesBetween(since, startedBefore)]);
    const pickMatches = await getMatches([...new Set(picks.map((p) => p.match_id))]);
    const ids = [...pickMatches, ...pinned]
      .filter((m) => !isFinal(m.status) && Date.parse(m.kickoff_utc) > now - MAX_AGE_MS)
      .map((m) => m.id);
    const unique = [...new Set(ids)];
    out.candidates = unique.length;
    if (unique.length) out.fetched = await refreshMatchesById(unique, opts.maxWait ?? 10);
    out.settle = await settleJob();
    await setSetting("catchup_at", { at: new Date().toISOString(), ok: true });
  } catch (e) {
    out.error = e instanceof Error ? e.message : String(e);
  }
  return out;
}

/** Mở trang Dự đoán, Hiệu quả, Theo dõi: tối đa 1 lần/phút, chờ iSports tối đa 8 giây. */
export const PAGE_REFRESH = { gateMs: 60_000, minAgeMin: 0, maxWait: 8 } as const;

/** Việc nền "settle": cập nhật kết quả trận của mình rồi chấm. Hết lượt iSports thì vẫn chấm phần đã có. */
export async function settleWithResults() {
  const r = await catchUpResults({ gateMs: 0, minAgeMin: 105, maxWait: 70 });
  if (r.error && r.settle === null) return { ...r, settle: await settleJob() };
  return r;
}

/**
 * Trang "Đang đá": tỷ số trực tiếp bằng livescores (một lượt iSports cho mọi trận đang đá, cache 50 giây).
 * Trận đang ghi "đang đá" trong database mà không còn trong livescores (vừa xong) thì hỏi lại theo mã.
 */
export async function refreshLive(): Promise<void> {
  try {
    const r = await fetchLivescores({ onLimit: "stale", maxWait: 8 });
    if (r.fromCache) return; // đã cập nhật trong lượt trước
    const now = Date.now();
    const stored = await listMatchesBetween(new Date(now - 6 * 3_600_000).toISOString(), new Date(now + 3_600_000).toISOString());
    const byId = new Map<number, MatchListItem>(stored.map((m) => [m.id, m]));
    const live = parseSchedule(r.data).matches.filter((x) => byId.has(x.id));
    const changed = live.filter((x) => {
      const m = byId.get(x.id)!;
      return (
        x.status !== m.status ||
        x.home_score !== m.home_score ||
        x.away_score !== m.away_score ||
        x.home_half_score !== m.home_half_score ||
        x.away_half_score !== m.away_half_score ||
        x.home_corners !== m.home_corners ||
        x.away_corners !== m.away_corners
      );
    });
    await updateMatchLive(changed);

    const liveIds = new Set(live.map((x) => x.id));
    const ended = stored.filter((m) => statusGroup(m.status) === "live" && !liveIds.has(m.id)).map((m) => m.id);
    if (ended.length) await refreshMatchesById(ended.slice(0, CHUNK), 5).catch(() => 0);
  } catch {
    /* hết lượt, đang giới hạn gọi…: hiện dữ liệu đã lưu */
  }
}
