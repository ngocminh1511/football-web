import "server-only";
import { SCHEDULE_DEADLINE_MIN, type Provider, type ScheduleMode } from "@/shared/constants";
import type { ScheduledAnalysis, ScheduleStatus } from "@/shared/types";
import { db, must } from "./client";

export interface ScheduleRow {
  match_id: number;
  mode: ScheduleMode;
  provider: Provider | null;
  model: string | null;
  prompt_version_id: string | null;
  status: ScheduleStatus;
  kickoff_utc: string;
  analysis_id: string | null;
  error: string | null;
  ran_at: string | null;
  notified_at: string | null;
  created_at: string;
  updated_at: string;
}

export function toScheduled(r: ScheduleRow): ScheduledAnalysis {
  return {
    matchId: r.match_id,
    mode: r.mode,
    status: r.status,
    provider: r.provider,
    model: r.model,
    kickoffUtc: r.kickoff_utc,
    deadlineUtc: new Date(Date.parse(r.kickoff_utc) - SCHEDULE_DEADLINE_MIN * 60_000).toISOString(),
    analysisId: r.analysis_id,
    error: r.error,
    ranAt: r.ran_at,
    notifiedAt: r.notified_at,
    createdAt: r.created_at,
  };
}

export async function getSchedule(matchId: number): Promise<ScheduleRow | null> {
  const res = await db().from("scheduled_analyses").select("*").eq("match_id", matchId).maybeSingle();
  return must(res, "đọc lịch hẹn") as ScheduleRow | null;
}

export async function upsertSchedule(row: {
  match_id: number;
  mode: ScheduleMode;
  provider: Provider | null;
  model: string | null;
  prompt_version_id: string | null;
  kickoff_utc: string;
}): Promise<ScheduleRow> {
  const now = new Date().toISOString();
  const res = await db()
    .from("scheduled_analyses")
    .upsert({
      ...row,
      status: "pending",
      analysis_id: null,
      error: null,
      ran_at: null,
      notified_at: null,
      created_at: now,
      updated_at: now,
    })
    .select("*")
    .single();
  return must(res, "lưu lịch hẹn") as ScheduleRow;
}

export async function cancelSchedule(matchId: number): Promise<void> {
  must(
    await db()
      .from("scheduled_analyses")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("match_id", matchId)
      .eq("status", "pending"),
    "hủy lịch hẹn",
  );
}

/** Lịch đang chờ có giờ bóng lăn trước `beforeIso` (gồm cả trận đã qua giờ để đánh dấu lỡ). */
export async function pendingSchedules(beforeIso: string): Promise<ScheduleRow[]> {
  const res = await db()
    .from("scheduled_analyses")
    .select("*")
    .eq("status", "pending")
    .lt("kickoff_utc", beforeIso)
    .order("kickoff_utc");
  return must(res, "đọc lịch hẹn đang chờ") as ScheduleRow[];
}

/** Trận đổi giờ (hoãn, dời): cập nhật giờ trong lịch hẹn. */
export async function updateScheduleKickoff(matchId: number, kickoffUtc: string): Promise<void> {
  must(
    await db()
      .from("scheduled_analyses")
      .update({ kickoff_utc: kickoffUtc, updated_at: new Date().toISOString() })
      .eq("match_id", matchId),
    "cập nhật giờ lịch hẹn",
  );
}

/** Lịch kẹt ở "running" quá lâu (lượt trước bị ngắt giữa chừng): trả về hàng chờ. */
export async function releaseStuck(olderThanIso: string): Promise<void> {
  must(
    await db()
      .from("scheduled_analyses")
      .update({ status: "pending", updated_at: new Date().toISOString() })
      .eq("status", "running")
      .lt("updated_at", olderThanIso),
    "trả lịch hẹn bị kẹt",
  );
}

/** Nhận việc: chỉ một lượt chạy giành được (đổi pending → running có điều kiện). */
export async function claimSchedule(matchId: number): Promise<boolean> {
  const res = await db()
    .from("scheduled_analyses")
    .update({ status: "running", updated_at: new Date().toISOString() })
    .eq("match_id", matchId)
    .eq("status", "pending")
    .select("match_id");
  return (must(res, "nhận lịch hẹn") as unknown[]).length > 0;
}

export async function finishSchedule(
  matchId: number,
  patch: { status: ScheduleStatus; analysis_id?: string | null; error?: string | null; notified?: boolean },
): Promise<void> {
  const now = new Date().toISOString();
  must(
    await db()
      .from("scheduled_analyses")
      .update({
        status: patch.status,
        analysis_id: patch.analysis_id ?? null,
        error: patch.error ?? null,
        ran_at: now,
        notified_at: patch.notified ? now : null,
        updated_at: now,
      })
      .eq("match_id", matchId),
    "cập nhật lịch hẹn",
  );
}

/** Lịch đang chờ/đang chạy, cùng lịch đã có kết quả (xong, lỗi, lỡ) cập nhật sau `recentIso`. */
export async function listSchedules(recentIso: string): Promise<ScheduleRow[]> {
  const [active, recent] = await Promise.all([
    db().from("scheduled_analyses").select("*").in("status", ["pending", "running"]).order("kickoff_utc"),
    db().from("scheduled_analyses").select("*").in("status", ["done", "failed", "missed"]).gte("updated_at", recentIso).order("kickoff_utc", { ascending: false }),
  ]);
  return [...(must(active, "đọc lịch hẹn") as ScheduleRow[]), ...(must(recent, "đọc lịch hẹn") as ScheduleRow[])];
}

/** Mã trận đang chờ nhận định (để gắn dấu ở danh sách trận). */
export async function pendingScheduleIds(): Promise<number[]> {
  const res = await db().from("scheduled_analyses").select("match_id").in("status", ["pending", "running"]);
  return (must(res, "đọc lịch hẹn") as { match_id: number }[]).map((r) => r.match_id);
}
