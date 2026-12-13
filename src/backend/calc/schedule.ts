import {
  MARKET_LABELS,
  SCHEDULE_DEADLINE_MIN,
  SCHEDULE_LINEUP_FROM_MIN,
  SELECTION_LABELS,
  isHandicap,
  type ScheduleMode,
} from "@/shared/constants";
import { formatLine, formatPrice, formatTotal } from "@/shared/odds-format";
import type { AnalysisOutput } from "@/shared/schemas";

/** Lịch chạy mỗi 5 phút: lượt cuối trước hạn chót là lượt rơi vào 5 phút trước hạn. */
export const TICK_MIN = 5;

export type ScheduleStep = "wait" | "check_lineups" | "run" | "missed";

/**
 * Việc cần làm với một lịch hẹn ở thời điểm `now`:
 * - qua giờ bóng lăn hoặc trận không còn "sắp đá": lỡ hẹn;
 * - tới lượt cuối trước hạn chót (30 phút trước trận): chạy;
 * - hẹn "khi có đội hình" và đã vào khung kiểm tra (65 phút trước trận): xem đội hình;
 * - còn lại: chờ.
 */
export function scheduleStep(mode: ScheduleMode, kickoffUtc: string, upcoming: boolean, now: number): ScheduleStep {
  const kickoff = Date.parse(kickoffUtc);
  if (!upcoming || now >= kickoff) return "missed";
  const left = (kickoff - now) / 60_000;
  if (left <= SCHEDULE_DEADLINE_MIN + TICK_MIN) return "run";
  if (mode === "lineup" && left <= SCHEDULE_LINEUP_FROM_MIN) return "check_lineups";
  return "wait";
}

/** Đội hình đủ 11 người mỗi bên trong dữ liệu lineups của iSports. */
export function hasLineups(data: unknown): boolean {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") return false;
  const r = row as { homeLineup?: unknown; awayLineup?: unknown };
  return Array.isArray(r.homeLineup) && Array.isArray(r.awayLineup) && r.homeLineup.length >= 11 && r.awayLineup.length >= 11;
}

/** Nội dung thông báo: các kèo AI chọn, hoặc "bỏ qua cả N kèo". */
export function picksBody(output: AnalysisOutput | null): string {
  if (!output) return "Không có kết quả.";
  const picked = output.markets.filter((m) => m.pick !== "skip");
  if (!picked.length) return `AI bỏ qua cả ${output.markets.length} kèo.`;
  return picked
    .map((m) => {
      const line = m.line === null ? "" : ` ${isHandicap(m.market) ? formatLine(m.line) : formatTotal(m.line)}`;
      const price = m.price === null ? "" : ` @${formatPrice(m.price)}`;
      return `${MARKET_LABELS[m.market]}: ${SELECTION_LABELS[m.pick]}${line}${price} ${"★".repeat(m.confidence)}`;
    })
    .join("\n");
}
