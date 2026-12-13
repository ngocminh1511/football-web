import "server-only";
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

export const fetchOddsAll = (matchId: number, o: Opt = {}) =>
  isportsGet("odds/all", { matchId: String(matchId) }, { ttl: 60, ...o });

export const fetchCornerHandicap = (matchId: number, o: Opt = {}) =>
  isportsGet("odds/cornershandicap/prematch", { matchId: String(matchId) }, { ttl: 60, ...o });

export const fetchCornerTotal = (matchId: number, o: Opt = {}) =>
  isportsGet("odds/cornerstotal/prematch", { matchId: String(matchId) }, { ttl: 60, ...o });

export const fetchAnalysis = (matchId: number, o: Opt = {}) =>
  isportsGet("analysis", { matchId: String(matchId) }, { ttl: 12 * 3600, ...o });

export const fetchStanding = (leagueId: number, o: Opt = {}) =>
  isportsGet("standing/league", { leagueId: String(leagueId) }, { ttl: 12 * 3600, ...o });

/** isPreview=true: đội hình dự kiến, rồi đội hình chính thức khoảng 60 phút trước giờ đá. */
export const fetchLineups = (matchId: number, o: Opt = {}) =>
  isportsGet("lineups", { matchId: String(matchId), isPreview: "true" }, { ttl: 600, ...o });

export const fetchInjury = (matchId: number, o: Opt = {}) =>
  isportsGet("injury", { matchId: String(matchId) }, { ttl: 6 * 3600, ...o });
