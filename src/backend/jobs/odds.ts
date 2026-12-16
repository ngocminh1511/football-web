import "server-only";
import { analyzedUpcomingMatchIds } from "../db/analyses";
import { starredLeagueIds } from "../db/leagues";
import { pinnedUpcomingIds, upcomingIdsInLeagues } from "../db/matches";
import { JOB_LIMIT, refreshOddsBatch } from "../services/batch-refresh";
import { getAppSettings } from "../services/settings";

/** Chỉ ghi kèo cho trận đá trong 2 giờ tới (lịch 30 phút/lần): đủ có kèo đóng cửa mà không tốn lượt. */
const WINDOW_MS = 2 * 3_600_000;

/**
 * Ghi kèo bàn và góc khi đổi, khi có trận ghim hoặc đã có nhận định sắp đá trong 2 giờ tới
 * (thêm trận giải gắn sao nếu bật cài đặt). Mở chi tiết trận cũng lấy kèo mới và ghi vào lịch sử.
 */
export async function oddsJob() {
  const now = new Date().toISOString();
  const soon = new Date(Date.now() + WINDOW_MS).toISOString();
  const settings = await getAppSettings();
  const ids = new Set<number>([...(await pinnedUpcomingIds(now, soon)), ...(await analyzedUpcomingMatchIds(now, soon))]);
  if (settings.cornerOddsForStarred) {
    for (const id of await upcomingIdsInLeagues(await starredLeagueIds(), now, soon)) ids.add(id);
  }

  // Không có trận nào cần ghi kèo thì không gọi iSports.
  if (!ids.size) return { matches: 0, idle: true };
  // Một request gom: kèo các trận này cùng các trận khác (tối đa 100) trong 3 lượt, thay vì 3 lượt mỗi trận.
  const r = await refreshOddsBatch({ force: true, limit: JOB_LIMIT });
  if (r.errors.length && r.fetchedAt === null) throw new Error(r.errors.join("; "));
  return { matches: ids.size, batch: r.ids.length, snapshots: r.snapshots, errors: r.errors };
}
