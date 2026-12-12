import "server-only";
import { getSetting, setSetting } from "../db/settings";
import { ingestScheduleDay } from "./schedule";
import { ingestStatsDay } from "./stats";
import { utcDate } from "./runner";

export interface BackfillState {
  queue: string[];
  done: string[];
}

/** iSports chỉ cho lấy lại khoảng 30 ngày; ngày cũ hơn ("Date out of range") bị bỏ khỏi hàng đợi. */
const OLDEST_DAYS = 30;

export async function getBackfillState(): Promise<BackfillState> {
  const state = (await getSetting<BackfillState>("backfill")) ?? { queue: [], done: [] };
  const oldest = utcDate(-OLDEST_DAYS);
  return { queue: state.queue.filter((d) => d >= oldest), done: state.done.filter((d) => d >= oldest) };
}

/** Nút "Nạp bù": xếp hàng 30 ngày cũ (từ hôm qua lùi về). */
export async function startBackfill(days = 30): Promise<BackfillState> {
  const state: BackfillState = { queue: Array.from({ length: days }, (_, i) => utcDate(-(i + 1))), done: [] };
  await setSetting("backfill", state);
  return state;
}

/** Nạp từ trình duyệt: đánh dấu một ngày đã xong để lần sau (hoặc việc nền) không nạp lại. */
export async function markBackfillDone(date: string): Promise<BackfillState> {
  const state = await getBackfillState();
  if (!state.queue.includes(date)) return state;
  const next: BackfillState = { queue: state.queue.filter((d) => d !== date), done: [...state.done, date] };
  await setSetting("backfill", next);
  return next;
}

/** Mỗi lần chạy nạp một ngày: lịch (kèm tỷ số, góc) rồi chỉ số. */
export async function backfillJob() {
  const state = await getBackfillState();
  const date = state.queue[0];
  if (!date) return { idle: true };
  const schedule = await ingestScheduleDay(date);
  const stats = await ingestStatsDay(date).catch((e) => ({ date, error: e instanceof Error ? e.message : String(e) }));
  const next: BackfillState = { queue: state.queue.slice(1), done: [...state.done, date] };
  await setSetting("backfill", next);
  return { schedule, stats, remaining: next.queue.length };
}
