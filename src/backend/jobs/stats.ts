import "server-only";
import { getSetting, setSetting } from "../db/settings";
import { upsertStats } from "../db/stats";
import { fetchStats, parseStats } from "../isports";
import { utcDate } from "./runner";

export async function ingestStatsDay(date: string) {
  const res = await fetchStats(date, { force: true, onLimit: "wait", maxWait: 15 });
  const rows = parseStats(res.data);
  const written = await upsertStats(rows);
  return { date, received: rows.length, written };
}

/**
 * Chỉ số (xG, sút, góc) cho lịch sử của mô hình: mỗi ngày một lần lấy hôm qua và hôm kia (GMT+0),
 * lúc các trận đã đá xong. 2 lượt iSports mỗi ngày.
 */
export async function statsJob() {
  const today = utcDate();
  const last = await getSetting<string>("stats_refetch_date");
  if (last === today) return { idle: true, reason: "đã lấy hôm nay" };
  const out = [await ingestStatsDay(utcDate(-1)), await ingestStatsDay(utcDate(-2))];
  await setSetting("stats_refetch_date", today);
  return out;
}
