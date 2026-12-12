import "server-only";
import { COMPANY_IDS, FINISHED_STATUS, VOID_STATUSES } from "@/shared/constants";
import { getMatches } from "../db/matches";
import { closingOdds } from "../db/odds";
import { settlePickRow, unsettledPicksBefore } from "../db/picks";
import { settlePick } from "../calc/settle";

/** Chấm nhận định của trận đã xong (bàn và góc), ghi kèo đóng cửa. */
export async function settleJob() {
  // Trận đá ít nhất 2 giờ trước mới xét.
  const picks = await unsettledPicksBefore(new Date(Date.now() - 2 * 3_600_000).toISOString());
  if (!picks.length) return { settled: 0, voided: 0, waiting: 0 };
  const matches = new Map((await getMatches([...new Set(picks.map((p) => p.match_id))])).map((m) => [m.id, m]));

  let settled = 0;
  let voided = 0;
  let waiting = 0;
  for (const p of picks) {
    const m = matches.get(p.match_id);
    const ageDays = (Date.now() - Date.parse(p.kickoff_utc)) / 86_400_000;
    if (!m || VOID_STATUSES.includes(m.status) || (m.status !== FINISHED_STATUS && ageDays > 3)) {
      await settlePickRow(p.id, { result: "void", profit: 0, closing_line: null, closing_price: null });
      voided++;
      continue;
    }
    if (m.status !== FINISHED_STATUS) {
      waiting++;
      continue;
    }
    const corners = p.market.endsWith("corners");
    const h = corners ? m.home_corners : m.home_score;
    const a = corners ? m.away_corners : m.away_score;
    if (h === null || a === null) {
      // Thiếu số góc quá 3 ngày thì hủy, không đoán.
      if (ageDays > 3) {
        await settlePickRow(p.id, { result: "void", profit: 0, closing_line: null, closing_price: null });
        voided++;
      } else waiting++;
      continue;
    }
    const { result, profit } = settlePick(p.selection, p.line, p.price, h, a);

    // Kèo đóng cửa: bản cuối trước giờ đá của nhà cái ưu tiên.
    const close = await closingOdds(p.match_id, p.market, p.kickoff_utc);
    const best = COMPANY_IDS.map((id) => close.find((c) => c.companyId === id)).find(Boolean) ?? null;
    const sideA = p.selection === "home" || p.selection === "over";
    await settlePickRow(p.id, {
      result,
      profit,
      closing_line: best?.line ?? null,
      closing_price: best ? (sideA ? best.priceA : best.priceB) : null,
    });
    settled++;
  }
  return { settled, voided, waiting };
}
