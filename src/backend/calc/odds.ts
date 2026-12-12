/** Giá thập phân d = 1 + giá Hồng Kông. */
export function hkToDecimal(hk: number): number {
  return 1 + hk;
}

/** Xác suất đã bỏ lãi nhà cái: q_A = (1/d_A) / (1/d_A + 1/d_B). */
export function noVig(hkA: number, hkB: number): { a: number; b: number } | null {
  const dA = hkToDecimal(hkA);
  const dB = hkToDecimal(hkB);
  if (!(dA > 1) || !(dB > 1)) return null;
  const ia = 1 / dA;
  const ib = 1 / dB;
  return { a: ia / (ia + ib), b: ib / (ia + ib) };
}

/** Biên lợi nhuận nhà cái (overround − 1). */
export function margin(hkA: number, hkB: number): number | null {
  const dA = hkToDecimal(hkA);
  const dB = hkToDecimal(hkB);
  if (!(dA > 1) || !(dB > 1)) return null;
  return 1 / dA + 1 / dB - 1;
}

export { displayHandicap, toIsportsHandicap, formatLine } from "@/shared/odds-format";
