import { BATCH_MAX } from "@/shared/constants";

const HOUR = 3_600_000;

/**
 * Dữ liệu một trận (kèo, trạng thái) lấy trong request gom được dùng lại bao lâu, theo khoảng cách tới giờ đá:
 * còn hơn 24 giờ thì 30 phút, 2–24 giờ thì 10 phút, dưới 2 giờ hoặc đang đá thì 1 phút.
 */
export function freshnessSeconds(kickoffUtc: string, now: number): number {
  const left = Date.parse(kickoffUtc) - now;
  if (!Number.isFinite(left) || left < 2 * HOUR) return 60;
  if (left < 24 * HOUR) return 600;
  return 1800;
}

/**
 * Mã trận cho một request gom, theo thứ tự ưu tiên: trận đang mở, trận của mình,
 * trận giải gắn sao sắp đá, rồi trận khác sắp đá. Bỏ trùng, tối đa `max`.
 */
export function pickBatchIds(
  groups: { current?: number | null; mine?: number[]; starred?: number[]; others?: number[] },
  max = BATCH_MAX,
): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  const add = (id: number | null | undefined) => {
    if (id === null || id === undefined || seen.has(id) || out.length >= max) return;
    seen.add(id);
    out.push(id);
  };
  add(groups.current);
  for (const list of [groups.mine, groups.starred, groups.others]) for (const id of list ?? []) add(id);
  return out;
}
