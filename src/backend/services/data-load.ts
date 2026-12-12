import "server-only";
import { ingestScheduleDay } from "../jobs/schedule";
import { ingestStatsDay } from "../jobs/stats";
import { HttpError } from "../security/auth";

export type LoadKind = "schedule" | "stats";

function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}
function daysFromToday(date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${utcToday()}T00:00:00Z`)) / 86_400_000);
}

/**
 * Tải tay một loại dữ liệu cho một ngày (date theo GMT+0 như iSports).
 * Tự chờ nếu chưa đủ khoảng cách gọi (lịch 60 giây, chỉ số 10 giây).
 */
export async function loadDay(kind: LoadKind, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Ngày không hợp lệ.");
  const d = daysFromToday(date);
  if (kind === "stats") {
    if (d > 0) return { kind, date, skipped: "Ngày chưa tới, chưa có chỉ số." };
    if (d < -31) throw new HttpError(400, "iSports chỉ cho lấy lại chỉ số tối đa một tháng.");
    return { kind, ...(await ingestStatsDay(date)) };
  }
  if (d < -400 || d > 14) throw new HttpError(400, "Ngày quá xa.");
  return { kind, ...(await ingestScheduleDay(date)) };
}
