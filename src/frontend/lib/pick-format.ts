import { SELECTION_LABELS, isHandicap } from "@/shared/constants";
import type { PickRow } from "@/shared/types";
import { displayHandicap, formatLine, formatPrice, formatTotal } from "@/shared/odds-format";

/** "Khách -0.5 @0.86" / "Tài 2.5 @0.92" (cùng quy ước với trang Hiệu quả). */
export function pickText(p: Pick<PickRow, "market" | "selection" | "line" | "price">): string {
  const line = isHandicap(p.market) ? formatLine(displayHandicap(p.line)) : formatTotal(p.line);
  return `${SELECTION_LABELS[p.selection]} ${line} @${formatPrice(p.price)}`;
}

export type ResultKind = "win" | "lose" | "push" | "pending";

export function resultKind(result: string | null): ResultKind {
  if (!result) return "pending";
  if (result.includes("win")) return "win";
  if (result.includes("lose")) return "lose";
  return "push";
}

export const RESULT_LABELS: Record<string, string> = {
  win: "Thắng",
  half_win: "Thắng nửa",
  push: "Hòa tiền",
  half_lose: "Thua nửa",
  lose: "Thua",
  void: "Hủy",
};
