import type { JobName, Market, Provider, ScheduleMode, Selection, Source } from "./constants";
import type { AnalysisOutput } from "./schemas";

export interface League {
  id: number;
  name: string;
  short_name: string | null;
  color: string | null;
  is_starred: boolean;
  priority: number;
}

export interface MatchRow {
  id: number;
  league_id: number | null;
  kickoff_utc: string;
  status: number;
  home_id: number | null;
  home_name: string;
  away_id: number | null;
  away_name: string;
  home_score: number | null;
  away_score: number | null;
  home_half_score: number | null;
  away_half_score: number | null;
  home_corners: number | null;
  away_corners: number | null;
  home_rank: string | null;
  away_rank: string | null;
  neutral: boolean;
  weather: string | null;
  temperature: string | null;
  round: string | null;
  location: string | null;
  is_pinned: boolean;
  updated_at: string;
}

export interface MatchListItem extends MatchRow {
  /** Đang hẹn nhận định (chỉ có ở danh sách trận). */
  analysis_scheduled?: boolean;
  league_name: string;
  league_short: string | null;
  league_color: string | null;
  league_starred: boolean;
  league_priority: number;
}

export interface NotableMatch {
  id: number;
  score: number;
  reasons: string[];
}

export interface SystemAlert {
  level: "warn" | "error";
  message: string;
}

export interface MatchListResponse {
  date: string;
  matches: MatchListItem[];
  notable: NotableMatch[];
  alerts: SystemAlert[];
  /** Ngày này có trận thuộc giải gắn sao không (để gợi ý gắn sao). */
  hasStarred: boolean;
}

/** Một dòng kèo của một nhà cái. line theo iSports (dương = chủ nhà chấp). */
export interface OddsLine {
  companyId: number;
  company: string;
  market: Market;
  line: number | null;
  priceA: number | null; // chủ / tài
  priceB: number | null; // khách / xỉu
  openLine: number | null;
  openPriceA: number | null;
  openPriceB: number | null;
  changedAt: string | null;
}

export interface OddsPoint {
  companyId: number;
  market: Market;
  line: number | null;
  priceA: number | null;
  priceB: number | null;
  changedAt: string;
}

export interface Section<T> {
  data: T | null;
  /** Lý do thiếu (null = có dữ liệu). */
  missing: string | null;
  fetchedAt: string | null;
}

export interface FormMatch {
  matchId: number | null;
  league: string;
  leagueId: number | null;
  time: string | null;
  homeName: string;
  homeId: number | null;
  awayName: string;
  awayId: number | null;
  homeScore: number | null;
  awayScore: number | null;
  /** W/D/L theo góc nhìn đội đang xét. */
  outcome: "W" | "D" | "L" | null;
  sameLeague: boolean;
  extra: string[];
}

export interface TeamForm {
  teamName: string;
  league: FormMatch[];
  other: FormMatch[];
}

export interface TeamStatsSummary {
  matches: number;
  xg: number | null;
  xga: number | null;
  xgot: number | null;
  shots: number | null;
  shotsOn: number | null;
  corners: number | null;
  cornersAgainst: number | null;
  goals: number | null;
  goalsAgainst: number | null;
  /** Có dùng bàn thắng thay xG do thiếu mẫu không. */
  usedGoalsFallback: boolean;
}

export interface LeagueAverages {
  matches: number;
  goalsHome: number | null;
  goalsAway: number | null;
  xgPerTeam: number | null;
  cornersHome: number | null;
  cornersAway: number | null;
}

export interface MarketProbability {
  market: Market;
  companyId: number | null;
  line: number | null; // iSports
  /** Xác suất đã bỏ lãi nhà cái, phía A (chủ/tài) và B (khách/xỉu). */
  impliedA: number | null;
  impliedB: number | null;
  /** Theo mô hình Poisson: thắng / hòa tiền / thua cho phía A (tính cả nửa thắng nửa thua). */
  modelA: { win: number; push: number; lose: number } | null;
  modelB: { win: number; push: number; lose: number } | null;
  /** Lợi nhuận kỳ vọng trên 1 đơn vị. */
  evA: number | null;
  evB: number | null;
  warning: string | null;
}

export interface Probabilities {
  lambdaHome: number | null;
  lambdaAway: number | null;
  cornersHome: number | null;
  cornersAway: number | null;
  markets: MarketProbability[];
  /** Kết quả trận theo mô hình (chỉ có khi tính được số bàn kỳ vọng). */
  outcomes: MatchOutcomes | null;
  warnings: string[];
}

export interface MatchOutcomes {
  home: number;
  draw: number;
  away: number;
  /** Cả hai đội ghi bàn. */
  btts: number;
  /** Xác suất tổng bàn (0, 1, 2, ... và "≥ n" ở phần tử cuối). */
  totalGoals: number[];
  topScores: { home: number; away: number; p: number }[];
  /** Tổng góc kỳ vọng (nếu có). */
  cornersTotal: number | null;
}

export type GenericTable = { columns: string[]; rows: (string | number | null)[][] };

/** Một cầu thủ vắng mặt (chấn thương hoặc treo giò) của trận. */
export interface InjuryItem {
  side: "home" | "away";
  name: string;
  /** Lý do gốc từ iSports (tiếng Anh). */
  reason: string;
  kind: "injury" | "suspension" | "other";
}

export interface MatchDetail {
  match: MatchListItem;
  odds: Section<OddsLine[]>;
  oddsHistory: OddsPoint[];
  form: Section<{ home: TeamForm; away: TeamForm }>;
  h2h: Section<FormMatch[]>;
  stats: Section<{ home: TeamStatsSummary; away: TeamStatsSummary; league: LeagueAverages; thisMatch: Record<string, unknown> | null }>;
  lineups: Section<unknown>;
  injuries: Section<InjuryItem[]>;
  standings: Section<GenericTable>;
  /** Xác suất do code tính ngay khi mở trận (không gọi AI). */
  probabilities: Probabilities;
  analyses: AnalysisSummary[];
  myPicks: PickRow[];
  locked: boolean;
  /** Lịch hẹn phân tích của trận (nếu có). */
  schedule: ScheduledAnalysis | null;
}

export type ScheduleStatus = "pending" | "running" | "done" | "failed" | "cancelled" | "missed";

export interface ScheduledAnalysis {
  matchId: number;
  mode: ScheduleMode;
  status: ScheduleStatus;
  provider: Provider | null;
  model: string | null;
  kickoffUtc: string;
  /** Giờ chạy muộn nhất (30 phút trước trận). */
  deadlineUtc: string;
  analysisId: string | null;
  error: string | null;
  ranAt: string | null;
  notifiedAt: string | null;
  createdAt: string;
}

export interface AnalysisSummary {
  id: string;
  provider: Provider;
  model: string;
  promptName: string | null;
  promptVersion: number | null;
  output: AnalysisOutput | null;
  probabilities: Probabilities | null;
  error: string | null;
  createdAt: string;
}

export interface PickRow {
  id: string;
  match_id: number;
  source: Source;
  market: Market;
  selection: Selection;
  line: number;
  price: number;
  confidence: number | null;
  note: string | null;
  result: string | null;
  profit: number | null;
  created_at: string;
}

export interface AnalyzeResponse {
  preview?: { prompt: string; missing: string[]; promptVersionId: string; provider: Provider; model: string };
  analysis?: AnalysisSummary;
  cached?: boolean;
}

export interface PerformanceBucket {
  source: Source;
  n: number;
  wins: number;
  halfWins: number;
  pushes: number;
  halfLosses: number;
  losses: number;
  hitRate: number | null;
  profit: number;
  roi: number | null;
}

export interface PerformanceResponse {
  buckets: PerformanceBucket[];
  byMarket: (PerformanceBucket & { market: Market })[];
  /** Lãi lỗ theo ngày (giờ Việt Nam), tăng dần. */
  daily: { date: string; ai: number; me: number }[];
  recent: (PickRow & { home_name: string; away_name: string; kickoff_utc: string })[];
  filters: { leagues: { id: number; name: string }[]; prompts: { id: string; name: string }[] };
}

export interface JobStatus {
  job: JobName;
  enabled: boolean;
  lastRun: string | null;
  lastOk: boolean | null;
  lastError: string | null;
  lastResult: unknown;
  consecutiveFailures: number;
}

export interface ApiKeyItem {
  id: string;
  provider: "isports" | "claude" | "gemini";
  label: string;
  last4: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SettingsResponse {
  settings: import("./schemas").AppSettings;
  keys: ApiKeyItem[];
  jobs: JobStatus[];
  backfill: { queue: string[]; done: string[] };
  dbSizeMb: number | null;
  leagues: League[];
}

export interface PromptVersion {
  id: string;
  version: number;
  content: string;
  created_at: string;
}

export interface PromptItem {
  id: string;
  name: string;
  league_id: number | null;
  is_default: boolean;
  latest: PromptVersion;
  versions: { id: string; version: number; created_at: string }[];
}

export interface ModelListResponse {
  hasKey: boolean;
  models: { id: string; label: string }[];
}

export interface PredictionsResponse {
  date: string;
  /** Số trận trong ngày. */
  totalMatches: number;
  notable: NotableMatch[];
  /** Nhận định của AI và của tôi cho các trận trong ngày, mới nhất trước. */
  picks: PickRow[];
  /** Trận được nhắc tới trong notable hoặc picks. */
  matches: MatchListItem[];
}

export interface FollowingResponse {
  matches: MatchListItem[];
  leagues: League[];
  /** Trận đã hẹn nhận định: đang chờ, và kết quả trong 24 giờ qua. */
  scheduled: ScheduledItem[];
}

export interface ScheduledItem {
  schedule: ScheduledAnalysis;
  match: MatchListItem;
  /** Tóm tắt kèo AI chọn khi đã chạy xong ("Tài xỉu bàn: Xỉu 2.5 @0.88 ★★"…). */
  result: string | null;
}
