import "server-only";
import { COMPANIES, MARKET_LABELS, MARKETS, NA, isHandicap } from "@/shared/constants";
import type { FormMatch, InjuryItem, LeagueAverages, OddsLine, Probabilities, TeamStatsSummary } from "@/shared/types";
import { vnDateTime } from "@/shared/time";
import { displayHandicap } from "../calc/odds";

/** Dữ liệu đã "đóng băng" cho một lần phân tích; lưu nguyên vào analyses.input. */
export interface AnalysisInput {
  match: {
    id: number;
    league: string;
    kickoffUtc: string;
    home: string;
    away: string;
    neutral: boolean;
    round: string | null;
    location: string | null;
  };
  odds: OddsLine[];
  league: LeagueAverages;
  homeStats: TeamStatsSummary | null;
  awayStats: TeamStatsSummary | null;
  form: { home: FormMatch[]; away: FormMatch[] } | null;
  h2h: FormMatch[] | null;
  lineups: unknown;
  injuries: InjuryItem[] | null;
  motivation: { homeRank: string | null; awayRank: string | null; standing: string | null };
  weather: { weather: string | null; temperature: string | null };
  probabilities: Probabilities;
  missing: string[];
}

export const SYSTEM_PROMPT = `Bạn là trợ lý phân tích kèo bóng đá trước trận. Chỉ dùng dữ liệu người dùng gửi. Trả lời DUY NHẤT một đối tượng JSON theo mẫu:
{"summary": "string", "markets": [{"market": "ah_goals | ou_goals | ah_corners | ou_corners", "pick": "home | away | over | under | skip", "line": 0.75, "price": 0.9, "confidence": 3, "reasons": ["string"], "risks": ["string"]}], "missing_data": ["string"]}
Quy tắc: markets có đúng bốn phần tử, mỗi loại kèo một lần. Kèo chấp chỉ chọn home/away/skip, tài xỉu chỉ chọn over/under/skip. Khi skip thì line và price là null. Khi chọn, line và price phải là một cặp có thật trong phần Kèo, line kèo chấp ghi theo góc nhìn đội chủ như hiển thị. confidence là số nguyên 1-5. Viết bằng tiếng Việt.`;

const f = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? NA : x.toFixed(d));
const pct = (x: number | null | undefined) => (x === null || x === undefined ? NA : `${(x * 100).toFixed(1)}%`);
const signed = (x: number | null) => (x === null ? NA : x > 0 ? `+${x}` : String(x));

function oddsText(odds: OddsLine[]): string {
  const blocks = MARKETS.map((m) => {
    const rows = odds.filter((o) => o.market === m);
    if (!rows.length) return `${MARKET_LABELS[m]}: ${NA}`;
    const lines = rows.map((o) => {
      const name = COMPANIES[o.companyId] ?? o.companyId;
      if (isHandicap(m)) {
        const cur = `mốc (chủ) ${signed(displayHandicap(o.line))} | giá chủ ${f(o.priceA)} | giá khách ${f(o.priceB)}`;
        const open = o.openLine !== null ? `; mở cửa: mốc ${signed(displayHandicap(o.openLine))}, chủ ${f(o.openPriceA)}, khách ${f(o.openPriceB)}` : "";
        return `- ${name}: ${cur}${open}`;
      }
      const cur = `mốc ${o.line ?? NA} | tài ${f(o.priceA)} | xỉu ${f(o.priceB)}`;
      const open = o.openLine !== null ? `; mở cửa: mốc ${o.openLine}, tài ${f(o.openPriceA)}, xỉu ${f(o.openPriceB)}` : "";
      return `- ${name}: ${cur}${open}`;
    });
    return `${MARKET_LABELS[m]} (${m}):\n${lines.join("\n")}`;
  });
  return blocks.join("\n\n") + "\n(Giá kiểu Hồng Kông. Mốc chấp âm nghĩa là đội chủ chấp.)";
}

function teamStatsText(name: string, s: TeamStatsSummary | null): string {
  if (!s) return `${name}: ${NA} (dưới 3 trận cùng giải đã có kết quả)`;
  const warn = s.usedGoalsFallback ? " [CẢNH BÁO: thiếu xG, số liệu dựa trên bàn thắng]" : "";
  return `${name} (${s.matches} trận gần nhất cùng giải)${warn}: xG ${f(s.xg)}, xGA ${f(s.xga)}, xGOT ${f(s.xgot)}, sút ${f(s.shots, 1)}, sút trúng ${f(s.shotsOn, 1)}, góc ${f(s.corners, 1)}, góc bị đá ${f(s.cornersAgainst, 1)}, bàn thắng ${f(s.goals)}, bàn thua ${f(s.goalsAgainst)}`;
}

function formText(list: FormMatch[]): string {
  if (!list.length) return NA;
  return list
    .map((m) => {
      const score = m.homeScore !== null && m.awayScore !== null ? `${m.homeScore}-${m.awayScore}` : "?";
      const when = m.time ? vnDateTime(m.time).slice(0, 5) : "";
      return `  ${when} [${m.league}${m.sameLeague ? "" : ", cúp/khác"}] ${m.homeName} ${score} ${m.awayName}${m.outcome ? ` (${m.outcome})` : ""}`;
    })
    .join("\n");
}

function jsonBrief(v: unknown, max = 3000): string {
  if (v === null || v === undefined) return NA;
  const s = JSON.stringify(v);
  return s.length > max ? s.slice(0, max) + "…" : s;
}

const KIND_VI = { injury: "chấn thương", suspension: "treo giò", other: "vắng" } as const;

function injuryText(list: InjuryItem[] | null, home: string, away: string): string {
  if (list === null) return NA;
  if (list.length === 0) return "không có ai được ghi nhận vắng mặt";
  const side = (s: "home" | "away") => {
    const xs = list.filter((x) => x.side === s);
    return xs.length ? xs.map((x) => `${x.name} (${KIND_VI[x.kind]}: ${x.reason})`).join("; ") : "không có";
  };
  return `${home}: ${side("home")}. ${away}: ${side("away")}.`;
}

function lineupText(lineups: unknown): string {
  if (!lineups || typeof lineups !== "object") return NA;
  const l = (Array.isArray(lineups) ? lineups[0] : lineups) as Record<string, unknown> | undefined;
  if (!l) return NA;
  const names = (v: unknown) =>
    Array.isArray(v) ? v.map((p) => (p as { name?: string; number?: number }).name ?? "?").join(", ") : NA;
  return `Chủ (${l.homeFormation ?? "?"}): ${names(l.homeLineup)}\nKhách (${l.awayFormation ?? "?"}): ${names(l.awayLineup)}`;
}

function probText(p: Probabilities): string {
  const lines: string[] = [];
  lines.push(`Bàn kỳ vọng: chủ ${f(p.lambdaHome)}, khách ${f(p.lambdaAway)}. Góc kỳ vọng: chủ ${f(p.cornersHome, 1)}, khách ${f(p.cornersAway, 1)}.`);
  for (const m of p.markets) {
    const ah = isHandicap(m.market);
    const lineShown = ah ? signed(displayHandicap(m.line)) : m.line ?? NA;
    const [a, b] = ah ? ["chủ", "khách"] : ["tài", "xỉu"];
    if (m.line === null) {
      lines.push(`${MARKET_LABELS[m.market]}: ${NA}`);
      continue;
    }
    lines.push(
      `${MARKET_LABELS[m.market]} mốc ${lineShown} (${COMPANIES[m.companyId ?? 0] ?? "?"}): thị trường ${a} ${pct(m.impliedA)} / ${b} ${pct(m.impliedB)}` +
        (m.modelA && m.modelB
          ? `; mô hình ${a} thắng ${pct(m.modelA.win)}, hòa tiền ${pct(m.modelA.push)}, EV ${f(m.evA, 3)} / ${b} thắng ${pct(m.modelB.win)}, EV ${f(m.evB, 3)}`
          : `; mô hình: ${m.warning ?? NA}`),
    );
  }
  for (const w of p.warnings) lines.push(`Cảnh báo: ${w}`);
  return lines.join("\n");
}

/** Nội dung cho từng chỗ trống của prompt. */
export function placeholderValues(i: AnalysisInput): Record<string, string> {
  const m = i.match;
  return {
    tran: `${m.league}${m.round ? `, vòng ${m.round}` : ""}. ${vnDateTime(m.kickoffUtc)} (giờ Việt Nam). ${m.home} (chủ) gặp ${m.away} (khách).${m.neutral ? " Sân trung lập." : ""}${m.location ? ` Sân: ${m.location}.` : ""}`,
    keo: oddsText(i.odds),
    trung_binh_giai:
      i.league.matches > 0
        ? `${i.league.matches} trận đã lưu. Bàn/trận: chủ ${f(i.league.goalsHome)}, khách ${f(i.league.goalsAway)}. xG mỗi đội/trận ${f(i.league.xgPerTeam)}. Góc: chủ ${f(i.league.cornersHome, 1)}, khách ${f(i.league.cornersAway, 1)}.`
        : NA,
    so_lieu: `${teamStatsText(m.home, i.homeStats)}\n${teamStatsText(m.away, i.awayStats)}`,
    phong_do: i.form ? `${m.home}:\n${formText(i.form.home)}\n${m.away}:\n${formText(i.form.away)}` : NA,
    doi_hinh: `${lineupText(i.lineups)}\nVắng mặt: ${injuryText(i.injuries, m.home, m.away)}`,
    dong_luc: `Thứ hạng: ${m.home} ${i.motivation.homeRank ?? NA}, ${m.away} ${i.motivation.awayRank ?? NA}.${i.motivation.standing ? `\n${i.motivation.standing}` : ""}`,
    doi_dau: i.h2h ? formText(i.h2h.slice(0, 8)) : NA,
    thoi_tiet: i.weather.weather || i.weather.temperature ? `${i.weather.weather ?? ""} ${i.weather.temperature ?? ""}`.trim() : NA,
    xac_suat: probText(i.probabilities),
  };
}

/** Thay {{chỗ_trống}} trong prompt; chỗ trống lạ giữ nguyên. */
export function fillPrompt(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (all, k: string) => (k in values ? values[k] : all));
}
