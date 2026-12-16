import "server-only";
import { COMPANIES, COMPANY_IDS, type Market } from "@/shared/constants";
import type { FormMatch, GenericTable, InjuryItem, OddsLine } from "@/shared/types";
import type { MatchUpsert } from "../db/matches";
import type { MatchStatsRow } from "../db/stats";
import type { OddsSnapshotInsert } from "../db/odds";

type Obj = Record<string, unknown>;

function pick(o: Obj, ...keys: string[]): unknown {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  return undefined;
}
function num(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isFinite(n) ? n : null;
}
function int(v: unknown): number | null {
  const n = num(v);
  return n === null ? null : Math.trunc(n);
}
function str(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}
function bool(v: unknown): boolean {
  return v === true || v === 1 || v === "1" || v === "true" || v === "True";
}

/** Thời điểm iSports: số giây Unix (GMT+0), mili giây, hoặc chuỗi ngày giờ (coi là GMT+0). */
export function parseTime(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  const n = num(v);
  if (n !== null) {
    if (n <= 0) return null;
    return new Date(n > 1e12 ? n : n * 1000).toISOString();
  }
  const s = String(v).trim().replace(" ", "T");
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function asArray(data: unknown): Obj[] {
  if (Array.isArray(data)) return data as Obj[];
  if (data && typeof data === "object") {
    for (const v of Object.values(data as Obj)) if (Array.isArray(v)) return v as Obj[];
  }
  return [];
}

// ---------------------------------------------------------------- schedule

export interface ParsedLeague {
  id: number;
  name: string;
  short_name: string | null;
  color: string | null;
}

export function parseSchedule(data: unknown): { matches: MatchUpsert[]; leagues: ParsedLeague[] } {
  const matches: MatchUpsert[] = [];
  const leagues = new Map<number, ParsedLeague>();
  for (const o of asArray(data)) {
    const id = int(pick(o, "matchId", "id"));
    const kickoff = parseTime(pick(o, "matchTime", "startTime"));
    if (id === null || !kickoff) continue;
    const leagueId = int(pick(o, "leagueId"));
    if (leagueId !== null && !leagues.has(leagueId)) {
      leagues.set(leagueId, {
        id: leagueId,
        name: str(pick(o, "leagueName")) ?? `Giải ${leagueId}`,
        short_name: str(pick(o, "leagueShortName", "leagueShort")),
        color: str(pick(o, "leagueColor")),
      });
    }
    matches.push({
      id,
      league_id: leagueId,
      kickoff_utc: kickoff,
      status: int(pick(o, "status")) ?? 0,
      home_id: int(pick(o, "homeId", "homeTeamId")),
      home_name: str(pick(o, "homeName", "homeTeamName")) ?? "?",
      away_id: int(pick(o, "awayId", "awayTeamId")),
      away_name: str(pick(o, "awayName", "awayTeamName")) ?? "?",
      home_score: int(pick(o, "homeScore")),
      away_score: int(pick(o, "awayScore")),
      home_half_score: int(pick(o, "homeHalfScore")),
      away_half_score: int(pick(o, "awayHalfScore")),
      home_corners: int(pick(o, "homeCorner", "homeCorners")),
      away_corners: int(pick(o, "awayCorner", "awayCorners")),
      home_rank: str(pick(o, "homeRank")),
      away_rank: str(pick(o, "awayRank")),
      neutral: bool(pick(o, "neutral")),
      weather: str(pick(o, "weather")),
      temperature: str(pick(o, "temperature")),
      round: str(pick(o, "round")),
      location: str(pick(o, "location")),
      source_updated: str(pick(o, "updateTime", "oprTime", "updatedTime")),
    });
  }
  // Trận chưa đá thì tỷ số iSports thường là 0-0: không coi là kết quả.
  for (const m of matches) {
    if (m.status === 0) {
      m.home_score = null;
      m.away_score = null;
      m.home_half_score = null;
      m.away_half_score = null;
    }
  }
  return { matches, leagues: [...leagues.values()] };
}

// ---------------------------------------------------------------- stats

/** Mã type của chỉ số trận (tài liệu iSports id=16). */
const STAT_TYPES = { shots: 3, shotsOn: 4, corners: 6, possession: 14, bigChances: 47, boxShots: 49, xg: 52, xgot: 56 } as const;

export function parseStats(data: unknown): MatchStatsRow[] {
  const out: MatchStatsRow[] = [];
  for (const o of asArray(data)) {
    const id = int(pick(o, "matchId"));
    const stats = Array.isArray(o.stats) ? (o.stats as Obj[]) : [];
    if (id === null || !stats.length) continue;
    const get = (type: number) => {
      const s = stats.find((x) => int(x.type) === type);
      return s ? { home: num(s.home), away: num(s.away) } : { home: null, away: null };
    };
    const xg = get(STAT_TYPES.xg);
    const xgot = get(STAT_TYPES.xgot);
    const shots = get(STAT_TYPES.shots);
    const shotsOn = get(STAT_TYPES.shotsOn);
    const corners = get(STAT_TYPES.corners);
    const poss = get(STAT_TYPES.possession);
    const big = get(STAT_TYPES.bigChances);
    const box = get(STAT_TYPES.boxShots);
    out.push({
      match_id: id,
      home_xg: xg.home,
      away_xg: xg.away,
      home_xgot: xgot.home,
      away_xgot: xgot.away,
      home_shots: shots.home,
      away_shots: shots.away,
      home_shots_on: shotsOn.home,
      away_shots_on: shotsOn.away,
      home_corners: corners.home,
      away_corners: corners.away,
      home_possession: poss.home,
      away_possession: poss.away,
      home_big_chances: big.home,
      away_big_chances: big.away,
      home_box_shots: box.home,
      away_box_shots: box.away,
      raw: stats,
    });
  }
  return out;
}

// ---------------------------------------------------------------- odds

const KEEP = new Set<number>(COMPANY_IDS);

/**
 * Kèo bàn dạng chuỗi: mã trận, nhà cái, mốc mở, giá A mở, giá B mở, mốc, giá A, giá B, các cờ...
 * Thời điểm đổi là trường thứ ba tính từ cuối (số trường khác nhau giữa odds/all và odds/main).
 */
export function parseOddsString(s: string, market: Market): OddsLine | null {
  const p = s.split(",").map((x) => x.trim());
  if (p.length < 8) return null;
  const companyId = int(p[1]);
  if (companyId === null || !KEEP.has(companyId)) return null;
  // odds/all (15 trường) có thứ tự mốc ở trường 11: 1 là mốc chính, 2, 3… là mốc phụ (hay có khi đang đá).
  if (p.length >= 15 && (int(p[10]) ?? 1) > 1) return null;
  return {
    companyId,
    company: COMPANIES[companyId],
    market,
    openLine: num(p[2]),
    openPriceA: num(p[3]),
    openPriceB: num(p[4]),
    line: num(p[5]),
    priceA: num(p[6]),
    priceB: num(p[7]),
    changedAt: p.length >= 11 ? parseTime(p[p.length - 3]) : null,
  };
}

function stringsOf(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string") return v.split(/[;!]/).filter(Boolean);
  return [];
}

/**
 * odds/all: lấy handicap (chấp bàn) và overUnder (tài xỉu bàn) cả trận.
 * Mỗi nhà cái có thể có vài mốc (mốc chính trước, mốc phụ sau): chỉ giữ dòng đầu của mỗi nhà cái,
 * cùng quy tắc với mainLine.
 */
export function parseOddsAll(data: unknown, matchId?: number): OddsLine[] {
  const o = (data ?? {}) as Obj;
  const out: OddsLine[] = [];
  const seen = new Set<string>();
  const add = (list: unknown, market: Market) => {
    for (const s of stringsOf(list)) {
      if (matchId !== undefined && int(s.split(",")[0]) !== matchId) continue;
      const line = parseOddsString(s, market);
      if (!line || seen.has(`${line.companyId}:${market}`)) continue;
      seen.add(`${line.companyId}:${market}`);
      out.push(line);
    }
  };
  add(o.handicap, "ah_goals");
  add(o.overUnder, "ou_goals");
  return out;
}

/**
 * Kèo góc: đối tượng { matchId, companyId, odds, changeTime }, chỉ có giá hiện tại.
 * odds là đối tượng: chấp góc { handicapCorners, home, away }, tài xỉu góc { totalCorners, over, under }.
 * Mốc chấp góc cùng quy ước với chấp bàn ở odds/all (âm: đội chủ được chấp).
 * Vẫn đọc dạng chuỗi "mốc,giá A,giá B" phòng khi iSports trả kiểu cũ.
 */
export function parseCornerOdds(data: unknown, market: Market, matchId?: number): OddsLine[] {
  const out: OddsLine[] = [];
  for (const o of asArray(data)) {
    if (matchId !== undefined && int(o.matchId) !== matchId) continue;
    const companyId = int(o.companyId);
    if (companyId === null || !KEEP.has(companyId)) continue;
    let line: number | null, priceA: number | null, priceB: number | null;
    if (o.odds && typeof o.odds === "object") {
      const x = o.odds as Obj;
      line = num(pick(x, "handicapCorners", "totalCorners", "handicap", "total"));
      priceA = num(pick(x, "home", "over"));
      priceB = num(pick(x, "away", "under"));
    } else {
      [line = null, priceA = null, priceB = null] = String(o.odds ?? "")
        .split(",")
        .map((v) => num(v));
    }
    if (line === null || priceA === null || priceB === null) continue;
    out.push({
      companyId,
      company: COMPANIES[companyId],
      market,
      line,
      priceA,
      priceB,
      openLine: null,
      openPriceA: null,
      openPriceB: null,
      changedAt: parseTime(o.changeTime),
    });
  }
  return out;
}

export function oddsToSnapshots(matchId: number, lines: OddsLine[], fallbackTime: string): OddsSnapshotInsert[] {
  return lines.map((l) => ({
    match_id: matchId,
    company_id: l.companyId,
    market: l.market,
    line: l.line,
    price_a: l.priceA,
    price_b: l.priceB,
    open_line: l.openLine,
    open_price_a: l.openPriceA,
    open_price_b: l.openPriceB,
    changed_at: l.changedAt ?? fallbackTime,
  }));
}

// ---------------------------------------------------------------- analysis

/**
 * Chuỗi trận trong analysis: mã trận, giải viết tắt, mã giải, giờ, đội nhà, mã, đội khách, mã,
 * rồi các số không có nhãn. Hai số đầu được đọc tạm là tỷ số chủ – khách (cần xác nhận).
 */
export function parseFormString(s: string, leagueId: number | null, teamId: number | null): FormMatch | null {
  const p = s.split(",").map((x) => x.trim());
  if (p.length < 8) return null;
  const homeId = int(p[5]);
  const awayId = int(p[7]);
  const homeScore = int(p[8]);
  const awayScore = int(p[9]);
  let outcome: FormMatch["outcome"] = null;
  if (homeScore !== null && awayScore !== null && teamId !== null && (teamId === homeId || teamId === awayId)) {
    const diff = teamId === homeId ? homeScore - awayScore : awayScore - homeScore;
    outcome = diff > 0 ? "W" : diff < 0 ? "L" : "D";
  }
  const lid = int(p[2]);
  return {
    matchId: int(p[0]),
    league: p[1],
    leagueId: lid,
    time: parseTime(p[3]),
    homeName: p[4],
    homeId,
    awayName: p[6],
    awayId,
    homeScore,
    awayScore,
    outcome,
    sameLeague: lid !== null && lid === leagueId,
    extra: p.slice(10),
  };
}

export function parseAnalysis(
  data: unknown,
  leagueId: number | null,
  homeId: number | null,
  awayId: number | null,
): { h2h: FormMatch[]; home: FormMatch[]; away: FormMatch[] } {
  const o = (Array.isArray(data) ? data[0] : data ?? {}) as Obj;
  const list = (v: unknown, team: number | null) =>
    stringsOf(v)
      .map((s) => parseFormString(s, leagueId, team))
      .filter((x): x is FormMatch => x !== null);
  return {
    h2h: list(o.headToHead, homeId),
    home: list(o.homeLastMatches, homeId),
    away: list(o.awayLastMatches, awayId),
  };
}

// ---------------------------------------------------------------- bảng chung

/** Đổi mảng đối tượng bất kỳ thành bảng để hiển thị (dùng cho standing, injury chưa rõ cấu trúc). */
export function toTable(data: unknown, maxRows = 60): GenericTable | null {
  let rows = asArray(data);
  if (!rows.length && data && typeof data === "object") {
    // standing có thể lồng: { list: [ { table: [...] } ] }
    for (const v of Object.values(data as Obj)) {
      const inner = asArray(v);
      if (inner.length && typeof inner[0] === "object") {
        rows = inner;
        break;
      }
    }
  }
  rows = rows.filter((r) => r && typeof r === "object" && !Array.isArray(r));
  if (!rows.length) return null;
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r).filter((k) => typeof r[k] !== "object")))].slice(0, 14);
  return {
    columns,
    rows: rows.slice(0, maxRows).map((r) => columns.map((c) => (r[c] === undefined || r[c] === null ? null : (r[c] as string | number)))),
  };
}

/**
 * Chấn thương, treo giò của đúng một trận.
 * Endpoint injury trả danh sách của mọi trận sắp đá (bỏ qua matchId gửi lên), nên phải lọc theo
 * matchId và mã hai đội.
 */
export function parseInjuries(data: unknown, matchId: number, homeId: number | null, awayId: number | null): InjuryItem[] {
  if (!Array.isArray(data)) return [];
  const out: InjuryItem[] = [];
  for (const r of data as Record<string, unknown>[]) {
    if (!r || typeof r !== "object") continue;
    const hasMatch = r.matchId !== undefined && r.matchId !== null && r.matchId !== "";
    if (hasMatch && Number(r.matchId) !== matchId) continue;
    const team = Number(r.teamId);
    const side = team === homeId ? "home" : team === awayId ? "away" : null;
    if (!side) continue;
    const reason = String(r.reason ?? "").trim();
    const kind = /suspen|card|\bban\b/i.test(reason)
      ? "suspension"
      : /injur|surgery|rupture|fracture|strain|sprain|knock|ill|menisc|ligament|tendon/i.test(reason)
        ? "injury"
        : "other";
    out.push({ side, name: String(r.name ?? "?"), reason, kind });
  }
  return out;
}
