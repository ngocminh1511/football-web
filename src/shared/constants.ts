export const MARKETS = ["ah_goals", "ou_goals", "ah_corners", "ou_corners"] as const;
export type Market = (typeof MARKETS)[number];

export const MARKET_LABELS: Record<Market, string> = {
  ah_goals: "Chấp bàn",
  ou_goals: "Tài xỉu bàn",
  ah_corners: "Chấp góc",
  ou_corners: "Tài xỉu góc",
};

export function isHandicap(market: Market): boolean {
  return market === "ah_goals" || market === "ah_corners";
}

export const SELECTIONS = ["home", "away", "over", "under"] as const;
export type Selection = (typeof SELECTIONS)[number];

export const SELECTION_LABELS: Record<Selection | "skip", string> = {
  home: "Chủ",
  away: "Khách",
  over: "Tài",
  under: "Xỉu",
  skip: "Bỏ qua",
};

/** Chỉ giữ ba nhà cái này. Thứ tự = ưu tiên khi chọn "kèo chính". */
export const COMPANIES: Record<number, string> = {
  8: "Bet365",
  47: "Pinnacle",
  3: "Crown",
};
export const COMPANY_IDS = [8, 47, 3] as const;

export const PROVIDERS = ["claude", "gemini"] as const;
export type Provider = (typeof PROVIDERS)[number];
export const SOURCES = ["me", "claude", "gemini"] as const;
export type Source = (typeof SOURCES)[number];
export const SOURCE_LABELS: Record<Source, string> = { me: "Tôi", claude: "Claude", gemini: "Gemini" };

export const DEFAULT_CLAUDE_MODEL = "claude-sonnet-5-5";

/**
 * Mã trạng thái trận của iSports (cần xác nhận lại theo mục 11 của đặc tả).
 * 0 chưa đá; 1 hiệp 1; 2 nghỉ giữa hiệp; 3 hiệp 2; 4 hiệp phụ; 5 luân lưu; -1 kết thúc;
 * -10 hủy; -11 chưa định; -12 dừng hẳn; -13 tạm dừng; -14 hoãn.
 */
export const STATUS_LABELS: Record<number, string> = {
  0: "Chưa đá",
  1: "Hiệp 1",
  2: "Nghỉ giữa hiệp",
  3: "Hiệp 2",
  4: "Hiệp phụ",
  5: "Luân lưu",
  [-1]: "Kết thúc",
  [-10]: "Hủy",
  [-11]: "Chưa định",
  [-12]: "Dừng hẳn",
  [-13]: "Tạm dừng",
  [-14]: "Hoãn",
};
export const LIVE_STATUSES = [1, 2, 3, 4, 5];
export const FINISHED_STATUS = -1;
export const VOID_STATUSES = [-10, -12, -14];

export type StatusGroup = "upcoming" | "live" | "finished" | "other";
export function statusGroup(status: number): StatusGroup {
  if (status === 0) return "upcoming";
  if (LIVE_STATUSES.includes(status)) return "live";
  if (status === FINISHED_STATUS) return "finished";
  return "other";
}

export const JOBS = ["schedule", "stats", "odds", "settle", "cleanup", "backfill", "analyze"] as const;
export type JobName = (typeof JOBS)[number];
export const JOB_LABELS: Record<JobName, string> = {
  schedule: "Lịch trận (mỗi ngày lấy 1 lần)",
  stats: "Chỉ số hôm qua, hôm kia (mỗi ngày)",
  odds: "Kèo trận theo dõi/đã phân tích, 2 giờ trước trận (30 phút)",
  settle: "Kết quả trận của mình + chấm nhận định (15 phút)",
  cleanup: "Dọn dữ liệu (mỗi ngày)",
  backfill: "Nạp bù 30 ngày",
  analyze: "Phân tích đã hẹn + thông báo (5 phút)",
};

/** Hẹn phân tích: khi có đội hình (muộn nhất 30 phút trước trận) hoặc đúng 30 phút trước trận. */
export const SCHEDULE_MODES = ["lineup", "before30"] as const;
export type ScheduleMode = (typeof SCHEDULE_MODES)[number];
export const SCHEDULE_MODE_LABELS: Record<ScheduleMode, string> = {
  lineup: "Khi có đội hình",
  before30: "30 phút trước trận",
};
/** Chạy muộn nhất bao nhiêu phút trước giờ bóng lăn. */
export const SCHEDULE_DEADLINE_MIN = 30;
/** Bắt đầu kiểm tra đội hình từ bao nhiêu phút trước giờ bóng lăn (đội hình chính thức thường có trước ~60 phút). */
export const SCHEDULE_LINEUP_FROM_MIN = 65;

/** iSports nhận tối đa 100 mã trận mỗi request (schedule, odds/all). */
export const BATCH_MAX = 100;
/** Trận bù vào request gom: sắp đá trong bao nhiêu giờ tới. */
export const BATCH_FILL_HOURS = 12;

export const NA = "KHÔNG CÓ";

/** Ngày xem được trên trang chủ: từ hôm qua (-1) đến 6 ngày tới. */
export const DAY_RANGE = { from: -1, to: 6 } as const;

export const PROMPT_PLACEHOLDERS = [
  ["{{tran}}", "giải, giờ, hai đội, sân trung lập"],
  ["{{keo}}", "kèo bàn và góc, đã đổi dấu"],
  ["{{trung_binh_giai}}", "bàn, xG, góc trung bình"],
  ["{{so_lieu}}", "xG, xGA, sút, góc của hai đội"],
  ["{{phong_do}}", "5 trận gần nhất"],
  ["{{doi_hinh}}", "đội hình, vắng mặt"],
  ["{{dong_luc}}", "thứ hạng, khoảng cách điểm"],
  ["{{doi_dau}}", "đối đầu"],
  ["{{thoi_tiet}}", "thời tiết, nhiệt độ"],
  ["{{xac_suat}}", "xác suất do code tính"],
] as const;
