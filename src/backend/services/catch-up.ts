import "server-only";
import { FINISHED_STATUS, VOID_STATUSES } from "@/shared/constants";
import { getMatches, upsertMatches } from "../db/matches";
import { unsettledPicksBefore } from "../db/picks";
import { getSetting, setSetting } from "../db/settings";
import { fetchMatchesById, parseSchedule } from "../isports";
import { settleJob } from "../jobs/settle";

const MIN_GAP_MS = 5 * 60_000;
/** Lần trước lỗi (đang giới hạn gọi…) thì chỉ chờ 1 phút. */
const RETRY_GAP_MS = 60_000;
const CHUNK = 40;

/**
 * Chấm bù khi việc nền không chạy (vd. chạy ở máy, chưa có Supabase Cron):
 * lấy kết quả mới của các trận có nhận định chưa chấm (đá xong ít nhất 2 giờ),
 * gộp nhiều trận vào một lượt gọi iSports, rồi chạy bước chấm điểm.
 * Tối đa 5 phút một lần để đỡ tốn lượt. Lỗi thì bỏ qua, trang vẫn hiện dữ liệu cũ.
 */
export async function catchUpSettlement(): Promise<void> {
  try {
    const last = await getSetting<{ at: string; ok: boolean } | string>("catchup_at");
    if (last && typeof last === "object" && Date.now() - Date.parse(last.at) < (last.ok ? MIN_GAP_MS : RETRY_GAP_MS)) return;
    // Đánh dấu trước để hai lần mở trang cùng lúc không gọi trùng.
    await setSetting("catchup_at", { at: new Date().toISOString(), ok: false });

    const picks = await unsettledPicksBefore(new Date(Date.now() - 2 * 3_600_000).toISOString());
    if (!picks.length) {
      await setSetting("catchup_at", { at: new Date().toISOString(), ok: true });
      return;
    }
    const stored = await getMatches([...new Set(picks.map((p) => p.match_id))]);
    // Trận đã có kết quả cuối thì không cần hỏi lại iSports.
    const ids = stored.filter((m) => m.status !== FINISHED_STATUS && !VOID_STATUSES.includes(m.status)).map((m) => m.id);
    for (let i = 0; i < ids.length; i += CHUNK) {
      const r = await fetchMatchesById(ids.slice(i, i + CHUNK), { onLimit: "stale", maxWait: 10 });
      const rows = parseSchedule(r.data).matches;
      if (rows.length) await upsertMatches(rows);
    }
    await settleJob();
    await setSetting("catchup_at", { at: new Date().toISOString(), ok: true });
  } catch {
    /* hết lượt, đang giới hạn gọi…: lần sau thử lại */
  }
}
