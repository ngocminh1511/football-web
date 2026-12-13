import "server-only";
import { pendingScheduleIds } from "../db/schedules";
import { JOBS, statusGroup, type StatusGroup } from "@/shared/constants";
import type { MatchListItem, MatchListResponse, NotableMatch, SystemAlert } from "@/shared/types";
import { vnDayRangeUtc } from "@/shared/time";
import { getMatch, listMatchesBetween, setPinned } from "../db/matches";
import { recentJobLogs } from "../db/job-logs";
import { getSetting } from "../db/settings";
import { listKeyMeta } from "../db/api-keys";
import { isQuotaExhausted } from "../isports";
import { HttpError } from "../security/auth";

export interface ListFilter {
  date: string;
  leagueId?: number;
  status?: StatusGroup;
  q?: string;
}

function rankNum(r: string | null): number | null {
  const n = r ? parseInt(r.replace(/\D+/g, ""), 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * "Trận đáng chú ý": chấm điểm bằng code, không gọi AI.
 * Chỉ xét trận đã ghim hoặc thuộc giải gắn sao (giải hạng thấp nào cũng có đội "top 6",
 * nên thứ hạng và giờ đá chỉ là điểm cộng, không tự đưa trận vào danh sách).
 */
export function scoreNotable(matches: MatchListItem[], now = Date.now()): NotableMatch[] {
  const out: NotableMatch[] = [];
  for (const m of matches) {
    if (statusGroup(m.status) !== "upcoming") continue;
    if (!m.is_pinned && !m.league_starred) continue;
    let score = 0;
    const reasons: string[] = [];
    if (m.is_pinned) {
      score += 50;
      reasons.push("đang theo dõi");
    }
    if (m.league_starred) {
      score += 30 + Math.max(0, Math.min(20, m.league_priority));
      reasons.push("giải gắn sao");
    }
    const hr = rankNum(m.home_rank);
    const ar = rankNum(m.away_rank);
    if (hr !== null && ar !== null) {
      if (hr <= 6 && ar <= 6) {
        score += 20;
        reasons.push("hai đội top 6");
      } else if (Math.min(hr, ar) <= 4) {
        score += 8;
        reasons.push("có đội top 4");
      }
      if (Math.abs(hr - ar) <= 2) {
        score += 6;
        reasons.push("thứ hạng sát nhau");
      }
    }
    const hours = (Date.parse(m.kickoff_utc) - now) / 3_600_000;
    if (hours >= 0 && hours <= 3) {
      score += 15;
      reasons.push("sắp đá");
    } else if (hours > 3 && hours <= 12) {
      score += 8;
    }
    out.push({ id: m.id, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

export async function systemAlerts(): Promise<SystemAlert[]> {
  const alerts: SystemAlert[] = [];
  const [logs, size, secrets] = await Promise.all([
    Promise.all(JOBS.map(async (j) => [j, await recentJobLogs(j, 3)] as const)),
    getSetting<{ mb: number }>("db_size"),
    listKeyMeta(),
  ]);
  // Lỗi hết lượt iSports chỉ còn đúng khi khóa ĐANG DÙNG hết lượt (đổi khóa thì bỏ cảnh báo cũ).
  const activeIsports = secrets.find((s) => s.provider === "isports" && s.is_active);
  const activeOut = activeIsports ? await isQuotaExhausted(activeIsports.id).catch(() => false) : false;
  const quotaErr = (e: string | null) => !!e && e.includes("hết lượt");
  for (const [job, l] of logs) {
    if (l.length === 3 && l.every((x) => x.ok === false)) {
      if (quotaErr(l[0].error) && !activeOut) continue;
      alerts.push({ level: "error", message: `Việc nền "${job}" lỗi 3 lần liền: ${l[0].error ?? ""}` });
    }
  }
  if (activeOut) {
    alerts.push({
      level: "warn",
      message: `Khóa iSports đang dùng ("${activeIsports!.label || "không tên"}") đã hết lượt hôm nay. Đổi sang khóa khác trong Cài đặt, hoặc chờ sau 7h sáng.`,
    });
  }
  if (size && size.mb > 400) alerts.push({ level: "warn", message: `Database đã dùng ${size.mb.toFixed(0)} MB / 500 MB.` });
  if (!secrets.some((s) => s.provider === "isports" && s.is_active)) alerts.push({ level: "warn", message: "Chưa có khóa iSports đang dùng: vào Cài đặt để thêm khóa." });
  return alerts;
}

export async function listMatches(f: ListFilter): Promise<MatchListResponse> {
  const { from, to } = vnDayRangeUtc(f.date);
  const [rows, alerts, scheduled] = await Promise.all([
    listMatchesBetween(from, to),
    systemAlerts(),
    pendingScheduleIds().catch(() => [] as number[]),
  ]);
  const waiting = new Set(scheduled);
  const all = waiting.size ? rows.map((m) => (waiting.has(m.id) ? { ...m, analysis_scheduled: true } : m)) : rows;
  const notable = scoreNotable(all);
  const q = f.q?.trim().toLowerCase();
  const matches = all.filter(
    (m) =>
      (f.leagueId === undefined || m.league_id === f.leagueId) &&
      (f.status === undefined || statusGroup(m.status) === f.status) &&
      (!q ||
        m.home_name.toLowerCase().includes(q) ||
        m.away_name.toLowerCase().includes(q) ||
        m.league_name.toLowerCase().includes(q) ||
        (m.league_short ?? "").toLowerCase().includes(q)),
  );
  return { date: f.date, matches, notable, alerts, hasStarred: all.some((m) => m.league_starred) };
}

export async function pinMatch(id: number, pinned: boolean): Promise<{ pinned: boolean }> {
  const m = await getMatch(id);
  if (!m) throw new HttpError(404, "Không tìm thấy trận.");
  await setPinned(id, pinned);
  return { pinned };
}
