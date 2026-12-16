import "server-only";
import { SCHEDULE_DEADLINE_MIN, SCHEDULE_LINEUP_FROM_MIN, SCHEDULE_MODE_LABELS, statusGroup } from "@/shared/constants";
import type { ScheduleRequest } from "@/shared/schemas";
import { vnDateTime } from "@/shared/time";
import type { ScheduledAnalysis } from "@/shared/types";
import { getMatch, setPinned } from "../db/matches";
import {
  cancelSchedule,
  claimSchedule,
  finishSchedule,
  getSchedule,
  pendingSchedules,
  releaseStuck,
  toScheduled,
  updateScheduleKickoff,
  upsertSchedule,
  type ScheduleRow,
} from "../db/schedules";
import { hasLineups, picksBody, scheduleStep } from "../calc/schedule";
import { HttpError } from "../security/auth";
import { analyzeMatch } from "./analysis";
import { sendPush } from "./push";
import { lineupsFor } from "./batch-refresh";

/** Hẹn phân tích một trận. Trận được theo dõi luôn để kèo tự cập nhật. */
export async function scheduleAnalysis(matchId: number, req: ScheduleRequest): Promise<ScheduledAnalysis> {
  const m = await getMatch(matchId);
  if (!m) throw new HttpError(404, "Không tìm thấy trận.");
  if (statusGroup(m.status) !== "upcoming") throw new HttpError(400, "Trận không còn ở trạng thái sắp đá.");
  const left = (Date.parse(m.kickoff_utc) - Date.now()) / 60_000;
  if (left <= SCHEDULE_DEADLINE_MIN) {
    throw new HttpError(400, `Còn dưới ${SCHEDULE_DEADLINE_MIN} phút tới giờ bóng lăn: chọn "Ngay bây giờ".`);
  }
  const row = await upsertSchedule({
    match_id: matchId,
    mode: req.mode,
    provider: req.provider ?? null,
    model: req.model ?? null,
    prompt_version_id: req.promptVersionId ?? null,
    kickoff_utc: m.kickoff_utc,
  });
  if (!m.is_pinned) await setPinned(matchId, true);
  return toScheduled(row);
}

export async function cancelScheduledAnalysis(matchId: number): Promise<{ ok: true }> {
  await cancelSchedule(matchId);
  return { ok: true };
}

export async function getScheduled(matchId: number): Promise<ScheduledAnalysis | null> {
  const r = await getSchedule(matchId);
  return r ? toScheduled(r) : null;
}

/** Thời gian tối đa cho một lượt (route cron cho 300 giây; chừa chỗ cho lượt phân tích đang chạy). */
const BUDGET_MS = 150_000;

/**
 * Việc nền "analyze" (mỗi 5 phút): với mỗi lịch đang chờ của trận sắp đá trong 65 phút tới,
 * xem đội hình (nếu hẹn "khi có đội hình"), tới lúc thì chạy phân tích rồi gửi thông báo.
 */
export async function runScheduledAnalyses() {
  const started = Date.now();
  await releaseStuck(new Date(started - 10 * 60_000).toISOString());
  const rows = await pendingSchedules(new Date(started + (SCHEDULE_LINEUP_FROM_MIN + 1) * 60_000).toISOString());
  const result = { pending: rows.length, ran: 0, failed: 0, missed: 0, waiting: 0, deferred: 0 };

  for (const row of rows) {
    if (Date.now() - started > BUDGET_MS) {
      result.deferred++;
      continue;
    }
    const outcome = await handleOne(row);
    result[outcome]++;
  }
  return result;
}

async function handleOne(row: ScheduleRow): Promise<"ran" | "failed" | "missed" | "waiting"> {
  const m = await getMatch(row.match_id);
  if (!m) {
    await finishSchedule(row.match_id, { status: "missed", error: "Không còn trận trong database." });
    return "missed";
  }
  // Trận dời giờ: theo giờ mới.
  if (Date.parse(m.kickoff_utc) !== Date.parse(row.kickoff_utc)) await updateScheduleKickoff(m.id, m.kickoff_utc);

  const title = `${m.home_name} – ${m.away_name} · ${vnDateTime(m.kickoff_utc)}`;
  const url = `/matches/${m.id}#analysis`;
  let step = scheduleStep(row.mode, m.kickoff_utc, statusGroup(m.status) === "upcoming", Date.now());

  if (step === "missed") {
    await finishSchedule(m.id, { status: "missed", error: "Trận đã bắt đầu hoặc không còn sắp đá trước khi tới lượt chạy." });
    await sendPush({ title, body: "Lỡ hẹn phân tích: trận đã bắt đầu hoặc bị hoãn.", url, tag: `sched-${m.id}` }).catch(() => null);
    return "missed";
  }
  let lineupNote = "";
  if (step === "check_lineups") {
    try {
      // Một lượt lineups có mọi trận trong 12 giờ tới, lưu 5 phút: nhiều trận hẹn cùng giờ dùng chung.
      const r = await lineupsFor(m, { limit: { onLimit: "wait", maxWait: 70 } });
      if (hasLineups(r.data)) {
        step = "run";
        lineupNote = "Đã có đội hình. ";
      }
    } catch {
      // Lỗi iSports: đợi lượt sau (muộn nhất vẫn chạy ở hạn chót).
    }
  }
  if (step !== "run") return "waiting";
  if (!(await claimSchedule(m.id))) return "waiting";

  try {
    const r = await analyzeMatch(m.id, {
      provider: row.provider ?? undefined,
      model: row.model ?? undefined,
      promptVersionId: row.prompt_version_id ?? undefined,
    });
    const a = r.analysis;
    if (!a || a.error) throw new Error(a?.error ?? "Không có kết quả phân tích.");
    if (!lineupNote && row.mode === "lineup") lineupNote = "Chưa có đội hình tới hạn chót. ";
    const push = await sendPush({ title, body: `${lineupNote}${picksBody(a.output)}`, url, tag: `sched-${m.id}` });
    await finishSchedule(m.id, { status: "done", analysis_id: a.id, notified: push.sent > 0 });
    return "ran";
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const push = await sendPush({ title, body: `Phân tích hẹn (${SCHEDULE_MODE_LABELS[row.mode].toLowerCase()}) bị lỗi: ${msg}`.slice(0, 300), url, tag: `sched-${m.id}` }).catch(
      () => ({ sent: 0 }),
    );
    await finishSchedule(m.id, { status: "failed", error: msg.slice(0, 1000), notified: push.sent > 0 });
    return "failed";
  }
}
