import "server-only";
import { existingLeagueIds, upsertLeagueNames } from "../db/leagues";
import { getSourceUpdated, upsertMatches } from "../db/matches";
import { getSetting, setSetting } from "../db/settings";
import { fetchSchedule, parseSchedule } from "../isports";
import { utcDate } from "./runner";
import { vnDate, vnDayRangeUtc } from "@/shared/time";

type State = Record<string, string>; // ngày → lần lấy cuối (ISO)

/**
 * Lưu lịch một ngày vào database. Chỉ ghi dòng có updateTime mới.
 * Dùng chung cho việc schedule và backfill.
 */
export async function ingestScheduleDay(date: string) {
  const res = await fetchSchedule(date, { force: true, onLimit: "wait", maxWait: 80 });
  const { matches, leagues } = parseSchedule(res.data);

  const known = await existingLeagueIds(leagues.map((l) => l.id));
  const newLeagues = leagues.filter((l) => !known.has(l.id));
  if (newLeagues.length) await upsertLeagueNames(newLeagues);

  const current = await getSourceUpdated(matches.map((m) => m.id));
  const changed = matches.filter((m) => !current.has(m.id) || m.source_updated === null || current.get(m.id) !== m.source_updated);
  if (changed.length) await upsertMatches(changed);
  return { date, total: matches.length, written: changed.length, newLeagues: newLeagues.length };
}

/**
 * Lịch trận: mỗi ngày trong khoảng hôm kia … 6 ngày tới chỉ lấy MỘT lần mỗi ngày (giờ Việt Nam),
 * mỗi lượt chạy lấy một ngày (ưu tiên hôm nay, rồi ngày gần nhất). Lịch gọi mỗi giờ nên khoảng
 * 9 giờ sáng là đủ cả 9 ngày; các lượt sau không gọi iSports.
 * (Thêm hôm kia vì ngày Việt Nam trải qua hai ngày GMT+0.)
 * Tỷ số trận mình theo dõi / có nhận định do việc "settle" cập nhật; xem chi tiết trận thì lấy mới riêng trận đó.
 */
export async function scheduleJob() {
  const state = (await getSetting<State>("schedule_state")) ?? {};
  const todayStart = vnDayRangeUtc(vnDate()).from;
  const order = [0, 1, -1, 2, 3, 4, 5, 6, -2].map((d) => utcDate(d));
  const date = order.find((d) => !state[d] || state[d] < todayStart);
  if (!date) return { idle: true, reason: "đã lấy đủ lịch hôm nay" };
  const result = await ingestScheduleDay(date);

  const next: State = {};
  for (const d of order) if (state[d]) next[d] = state[d];
  next[date] = new Date().toISOString();
  await setSetting("schedule_state", next);
  return result;
}
