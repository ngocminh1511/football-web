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

/** Mỗi 30 phút lấy chỉ số hôm nay; mỗi ngày một lần lấy lại hôm qua và hôm kia. */
export async function statsJob() {
  const out = [await ingestStatsDay(utcDate())];
  const today = utcDate();
  const last = await getSetting<string>("stats_refetch_date");
  if (last !== today) {
    out.push(await ingestStatsDay(utcDate(-1)));
    out.push(await ingestStatsDay(utcDate(-2)));
    await setSetting("stats_refetch_date", today);
  }
  return out;
}
