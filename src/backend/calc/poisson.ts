import type { Selection } from "@/shared/constants";
import { settlePick } from "./settle";

export function poissonPmf(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  // Tính theo log để không tràn số với k lớn.
  let logFact = 0;
  for (let i = 2; i <= k; i++) logFact += Math.log(i);
  return Math.exp(k * Math.log(lambda) - lambda - logFact);
}

/** Ma trận xác suất tỷ số (hai phân phối Poisson độc lập). */
export function scoreMatrix(lambdaHome: number, lambdaAway: number, max?: number): number[][] {
  const n = max ?? Math.max(10, Math.ceil(Math.max(lambdaHome, lambdaAway) * 3 + 6));
  const ph = Array.from({ length: n + 1 }, (_, k) => poissonPmf(k, lambdaHome));
  const pa = Array.from({ length: n + 1 }, (_, k) => poissonPmf(k, lambdaAway));
  return ph.map((x) => pa.map((y) => x * y));
}

export interface SideProbability {
  win: number; // tính nửa thắng là 0,5
  push: number;
  lose: number; // tính nửa thua là 0,5
  ev: number; // lợi nhuận kỳ vọng trên 1 đơn vị với giá đã cho
}

/** Xác suất cho một lựa chọn tại mốc L (quy ước iSports) và giá Hồng Kông. */
export function sideProbability(
  matrix: number[][],
  selection: Selection,
  line: number,
  price: number,
): SideProbability {
  let win = 0;
  let push = 0;
  let lose = 0;
  let ev = 0;
  let total = 0;
  for (let h = 0; h < matrix.length; h++) {
    for (let a = 0; a < matrix[h].length; a++) {
      const p = matrix[h][a];
      total += p;
      const { result, profit } = settlePick(selection, line, price, h, a);
      ev += p * profit;
      if (result === "win") win += p;
      else if (result === "lose") lose += p;
      else if (result === "push") push += p;
      else if (result === "half_win") {
        win += p / 2;
        push += p / 2;
      } else {
        lose += p / 2;
        push += p / 2;
      }
    }
  }
  // Chuẩn hóa phần đuôi bị cắt của ma trận.
  return { win: win / total, push: push / total, lose: lose / total, ev: ev / total };
}

/**
 * Số bàn (hoặc góc) kỳ vọng theo mục 5:
 *   λ_chủ   = μ_sân_nhà   × (att_chủ / μ)   × (def_khách / μ)
 *   λ_khách = μ_sân_khách × (att_khách / μ) × (def_chủ / μ)
 */
export function expectedGoals(input: {
  mu: number;
  muHome: number;
  muAway: number;
  homeAttack: number;
  homeDefence: number;
  awayAttack: number;
  awayDefence: number;
}): { home: number; away: number } | null {
  const { mu, muHome, muAway, homeAttack, homeDefence, awayAttack, awayDefence } = input;
  if (!(mu > 0)) return null;
  const home = muHome * (homeAttack / mu) * (awayDefence / mu);
  const away = muAway * (awayAttack / mu) * (homeDefence / mu);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  return { home, away };
}

/** 1X2, cả hai đội ghi bàn, phân phối tổng bàn và các tỷ số dễ xảy ra nhất. */
export function matchOutcomes(matrix: number[][], maxTotal = 6, top = 6) {
  let home = 0;
  let draw = 0;
  let away = 0;
  let btts = 0;
  let total = 0;
  const totals = new Array(maxTotal + 1).fill(0) as number[];
  const scores: { home: number; away: number; p: number }[] = [];
  for (let h = 0; h < matrix.length; h++) {
    for (let a = 0; a < matrix[h].length; a++) {
      const p = matrix[h][a];
      total += p;
      if (h > a) home += p;
      else if (h === a) draw += p;
      else away += p;
      if (h > 0 && a > 0) btts += p;
      totals[Math.min(h + a, maxTotal)] += p;
      scores.push({ home: h, away: a, p });
    }
  }
  scores.sort((x, y) => y.p - x.p);
  return {
    home: home / total,
    draw: draw / total,
    away: away / total,
    btts: btts / total,
    totalGoals: totals.map((p) => p / total),
    topScores: scores.slice(0, top).map((s) => ({ ...s, p: s.p / total })),
  };
}
