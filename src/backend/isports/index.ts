import "server-only";
import { BATCH_MAX, COMPANY_IDS } from "@/shared/constants";
import { isportsGet, type FetchOptions } from "./client";

export { IsportsError, forgetApiKey, isQuotaExhausted, probeIsportsKey, type FetchResult } from "./client";
export * from "./parse";

type Opt = Partial<FetchOptions>;

/** Lịch một ngày (date = YYYY-MM-DD, iSports tính theo GMT+0). */
export const fetchSchedule = (date: string, o: Opt = {}) =>
  isportsGet("schedule", { date }, { ttl: 60, onLimit: "wait", ...o });

/** Một hoặc nhiều trận (trạng thái, tỷ số, góc) theo matchId, 1 lượt gọi cho cả danh sách. */
export const fetchMatchesById = (matchIds: number[], o: Opt = {}) =>
  isportsGet("schedule", { matchId: [...matchIds].sort((a, b) => a - b).join(",") }, { ttl: 30, ...o });

/** Mọi trận đang đá (trạng thái, tỷ số, góc), 1 lượt gọi. */
export const fetchLivescores = (o: Opt = {}) => isportsGet("livescores", {}, { ttl: 50, ...o });

/** Chỉ số trận theo ngày (lấy lại được tối đa một tháng). */
export const fetchStats = (date: string, o: Opt = {}) => isportsGet("stats", { date }, { ttl: 60, onLimit: "wait", ...o });

/**
 * Kèo bàn của nhiều trận trong một lượt (tài liệu: tối đa 100 mã), chỉ lấy các nhà cái app dùng
 * để phản hồi nhỏ. Không lưu theo request: nơi gọi lưu theo từng trận.
 */
export const fetchOddsAllMany = (matchIds: number[], o: Opt = {}) =>
  isportsGet(
    "odds/all",
    { matchId: matchIds.slice(0, BATCH_MAX).join(","), companyId: COMPANY_IDS.join(",") },
    { ttl: 60, store: false, ...o },
  );

/** Chấp góc mọi trận có kèo (không truyền matchId): 1 lượt, khoảng 130 trận. */
export const fetchCornerHandicapAll = (o: Opt = {}) => isportsGet("odds/cornershandicap/prematch", {}, { ttl: 60, ...o });

/** Tài xỉu góc mọi trận có kèo (không truyền matchId): 1 lượt. */
export const fetchCornerTotalAll = (o: Opt = {}) => isportsGet("odds/cornerstotal/prematch", {}, { ttl: 60, ...o });

export const fetchAnalysis = (matchId: number, o: Opt = {}) =>
  isportsGet("analysis", { matchId: String(matchId) }, { ttl: 12 * 3600, ...o });

export const fetchStanding = (leagueId: number, o: Opt = {}) =>
  isportsGet("standing/league", { leagueId: String(leagueId) }, { ttl: 12 * 3600, ...o });

/** isPreview=true: đội hình dự kiến, rồi đội hình chính thức khoảng 60 phút trước giờ đá. Một trận, trong khoảng ±3 ngày. */
export const fetchLineups = (matchId: number, o: Opt = {}) =>
  isportsGet("lineups", { matchId: String(matchId), isPreview: "true" }, { ttl: 600, ...o });

/** Đội hình mọi trận trong 24 giờ qua và 12 giờ tới (không truyền matchId): 1 lượt. Nơi gọi lưu theo từng trận. */
export const fetchLineupsAll = (o: Opt = {}) => isportsGet("lineups", { isPreview: "true" }, { ttl: 60, store: false, ...o });

/** Chấn thương, treo giò mọi trận sắp đá (8 giờ qua tới 3 ngày tới). iSports không lọc theo trận: 1 lượt cho tất cả. */
export const fetchInjury = (o: Opt = {}) => isportsGet("injury", {}, { ttl: 3600, ...o });
