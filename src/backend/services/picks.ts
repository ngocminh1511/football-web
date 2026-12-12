import "server-only";
import { isHandicap } from "@/shared/constants";
import type { MyPickInput } from "@/shared/schemas";
import { getMatch } from "../db/matches";
import { deleteMyPick, upsertMyPick } from "../db/picks";
import { toIsportsHandicap } from "../calc/odds";
import { HttpError } from "../security/auth";

/** Ghi "Nhận định của tôi". Khóa khi bóng lăn. line nhận theo góc nhìn hiển thị. */
export async function saveMyPick(matchId: number, input: MyPickInput): Promise<void> {
  const m = await getMatch(matchId);
  if (!m) throw new HttpError(404, "Không tìm thấy trận.");
  if (Date.now() >= Date.parse(m.kickoff_utc)) throw new HttpError(409, "Trận đã bắt đầu, nhận định đã khóa.");
  if (input.selection === null) {
    await deleteMyPick(matchId, input.market);
    return;
  }
  const ah = isHandicap(input.market);
  if (ah !== (input.selection === "home" || input.selection === "away")) {
    throw new HttpError(400, "Lựa chọn không hợp với loại kèo.");
  }
  if (input.line === undefined || input.price === undefined) throw new HttpError(400, "Cần mốc và giá.");
  await upsertMyPick({
    match_id: matchId,
    analysis_id: null,
    prompt_id: null,
    source: "me",
    market: input.market,
    selection: input.selection,
    line: ah ? toIsportsHandicap(input.line)! : input.line,
    price: input.price,
    confidence: null,
    note: input.note ?? null,
    kickoff_utc: m.kickoff_utc,
    league_id: m.league_id,
  });
}
