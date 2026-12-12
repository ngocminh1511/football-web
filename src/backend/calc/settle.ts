import type { Selection } from "@/shared/constants";

export type PickResult = "win" | "half_win" | "push" | "half_lose" | "lose";

/**
 * Mốc có đuôi ,25 hoặc ,75 thì tách thành L − 0,25 và L + 0,25.
 * Trả về một hoặc hai mốc.
 */
export function splitLine(line: number): number[] {
  const q = Math.round(line * 4);
  if (Math.abs(q) % 2 === 1) return [(q - 1) / 4, (q + 1) / 4];
  return [q / 4];
}

/** Hiệu số m của mục 5. line theo iSports (dương = chủ nhà chấp). */
export function margin(selection: Selection, line: number, h: number, a: number): number {
  switch (selection) {
    case "home":
      return h - a - line;
    case "away":
      return line - (h - a);
    case "over":
      return h + a - line;
    case "under":
      return line - (h + a);
  }
}

/**
 * Chấm một nhận định 1 đơn vị.
 * price là giá Hồng Kông: thắng thì lãi bằng giá, hòa hoàn tiền, thua mất 1.
 */
export function settlePick(
  selection: Selection,
  line: number,
  price: number,
  h: number,
  a: number,
): { result: PickResult; profit: number } {
  const parts = splitLine(line).map((l) => {
    const m = margin(selection, l, h, a);
    if (m > 1e-9) return price;
    if (m < -1e-9) return -1;
    return 0;
  });
  const profit = parts.reduce((s, p) => s + p, 0) / parts.length;
  return { result: classify(parts), profit: round4(profit) };
}

function classify(parts: number[]): PickResult {
  const wins = parts.filter((p) => p > 0).length;
  const losses = parts.filter((p) => p < 0).length;
  if (parts.length === 1) return wins ? "win" : losses ? "lose" : "push";
  if (wins === 2) return "win";
  if (losses === 2) return "lose";
  if (wins === 1) return "half_win";
  if (losses === 1) return "half_lose";
  return "push";
}

function round4(x: number): number {
  return Math.round(x * 10_000) / 10_000;
}

/** Phần thắng của kết quả: thắng 1, nửa thắng 0,5... dùng để tính tỷ lệ đúng. */
export function winFraction(result: PickResult): number {
  return result === "win" ? 1 : result === "half_win" ? 0.5 : 0;
}
