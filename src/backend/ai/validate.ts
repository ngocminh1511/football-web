import "server-only";
import { MARKETS, isHandicap } from "@/shared/constants";
import { analysisOutputSchema, type AnalysisOutput } from "@/shared/schemas";
import type { OddsLine } from "@/shared/types";
import { displayHandicap } from "../calc/odds";

const EPS_LINE = 1e-6;
const EPS_PRICE = 0.006;

/** Tách JSON từ chữ trả về (bỏ ```json nếu có). */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Không tìm thấy JSON.");
  return JSON.parse(t.slice(start, end + 1));
}

/**
 * Kiểm tra đủ trường, đủ bốn loại kèo, và mốc + giá khớp dữ liệu đã gửi.
 * Trả danh sách lỗi (rỗng = hợp lệ).
 */
export function validateOutput(raw: unknown, odds: OddsLine[]): { output: AnalysisOutput | null; errors: string[] } {
  const parsed = analysisOutputSchema.safeParse(raw);
  if (!parsed.success) {
    return { output: null, errors: parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.message}`) };
  }
  const out = parsed.data;
  const errors: string[] = [];
  for (const m of MARKETS) {
    const n = out.markets.filter((x) => x.market === m).length;
    if (n !== 1) errors.push(`${m}: cần đúng 1 mục, có ${n}.`);
  }
  for (const x of out.markets) {
    if (x.pick === "skip") continue;
    const ah = isHandicap(x.market);
    if (ah && !(x.pick === "home" || x.pick === "away")) errors.push(`${x.market}: kèo chấp chỉ chọn home/away/skip.`);
    if (!ah && !(x.pick === "over" || x.pick === "under")) errors.push(`${x.market}: tài xỉu chỉ chọn over/under/skip.`);
    if (x.line === null || x.price === null) {
      errors.push(`${x.market}: thiếu line hoặc price.`);
      continue;
    }
    const sideA = x.pick === "home" || x.pick === "over";
    const ok = odds.some((o) => {
      if (o.market !== x.market || o.line === null) return false;
      const shown = ah ? displayHandicap(o.line)! : o.line;
      const price = sideA ? o.priceA : o.priceB;
      return Math.abs(shown - x.line!) < EPS_LINE && price !== null && Math.abs(price - x.price!) < EPS_PRICE;
    });
    if (!ok) errors.push(`${x.market}: mốc ${x.line} giá ${x.price} không có trong dữ liệu kèo đã gửi.`);
  }
  return { output: errors.length ? null : out, errors };
}
