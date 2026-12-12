import "server-only";
import { existingLeagueIds, upsertLeagueNames } from "../db/leagues";
import { getSourceUpdated, upsertMatches } from "../db/matches";
import { getSetting, setSetting } from "../db/settings";
import { fetchSchedule, parseSchedule } from "../isports";
import { utcDate } from "./runner";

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
 * Mỗi 5 phút lấy lịch một ngày: hôm nay nếu đã cũ hơn 10 phút,
 * nếu chưa thì ngày lâu nhất chưa cập nhật trong khoảng hôm qua … 6 ngày tới.
 * (Thêm hôm kia vì ngày Việt Nam trải qua hai ngày GMT+0.)
 */
export async function scheduleJob() {
  const state = (await getSetting<State>("schedule_state")) ?? {};
  const today = utcDate();
  const window = [-2, -1, 0, 1, 2, 3, 4, 5, 6].map((d) => utcDate(d));
  const age = (d: string) => (state[d] ? Date.now() - Date.parse(state[d]) : Infinity);

  let date = today;
  if (age(today) < 10 * 60_000) {
    date = window.reduce((best, d) => (age(d) > age(best) ? d : best), window[0]);
  }
  const result = await ingestScheduleDay(date);

  const next: State = {};
  for (const d of window) if (state[d]) next[d] = state[d];
  next[date] = new Date().toISOString();
  await setSetting("schedule_state", next);
  return result;
}
