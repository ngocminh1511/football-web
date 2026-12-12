import { describe, expect, it } from "vitest";
import { settlePick, splitLine } from "@/backend/calc/settle";
import { displayHandicap, formatLine, hkToDecimal, noVig } from "@/backend/calc/odds";
import { expectedGoals, poissonPmf, scoreMatrix, sideProbability } from "@/backend/calc/poisson";
import { leagueAverages, teamSummary, type HistoryRow } from "@/backend/calc/averages";

describe("splitLine", () => {
  it("giữ nguyên mốc nguyên và nửa", () => {
    expect(splitLine(0)).toEqual([0]);
    expect(splitLine(0.5)).toEqual([0.5]);
    expect(splitLine(-1)).toEqual([-1]);
  });
  it("tách mốc phần tư", () => {
    expect(splitLine(0.25)).toEqual([0, 0.5]);
    expect(splitLine(0.75)).toEqual([0.5, 1]);
    expect(splitLine(-0.25)).toEqual([-0.5, 0]);
    expect(splitLine(2.75)).toEqual([2.5, 3]);
  });
});

describe("settlePick – chấp (L dương = chủ chấp)", () => {
  it("chủ chấp 0,5: thắng 1-0, thua 0-0", () => {
    expect(settlePick("home", 0.5, 0.9, 1, 0)).toEqual({ result: "win", profit: 0.9 });
    expect(settlePick("home", 0.5, 0.9, 0, 0)).toEqual({ result: "lose", profit: -1 });
  });
  it("chủ chấp 0,25 hòa 0-0: thua nửa", () => {
    expect(settlePick("home", 0.25, 0.9, 0, 0)).toEqual({ result: "half_lose", profit: -0.5 });
    expect(settlePick("away", 0.25, 1.0, 0, 0)).toEqual({ result: "half_win", profit: 0.5 });
  });
  it("chủ chấp 0,75 thắng cách 1 bàn: thắng nửa", () => {
    expect(settlePick("home", 0.75, 0.8, 2, 1)).toEqual({ result: "half_win", profit: 0.4 });
    expect(settlePick("away", 0.75, 1.1, 2, 1)).toEqual({ result: "half_lose", profit: -0.5 });
  });
  it("chấp 1 thắng cách 1 bàn: hoàn", () => {
    expect(settlePick("home", 1, 0.9, 2, 1)).toEqual({ result: "push", profit: 0 });
  });
  it("khách chấp (L âm) 0,25", () => {
    expect(settlePick("away", -0.25, 0.9, 1, 1)).toEqual({ result: "half_lose", profit: -0.5 });
    expect(settlePick("home", -0.25, 0.9, 1, 1)).toEqual({ result: "half_win", profit: 0.45 });
  });
});

describe("settlePick – tài xỉu", () => {
  it("tài 2,5", () => {
    expect(settlePick("over", 2.5, 0.95, 2, 1).result).toBe("win");
    expect(settlePick("under", 2.5, 0.95, 2, 1).result).toBe("lose");
  });
  it("tài 2,75 có 3 bàn: thắng nửa", () => {
    expect(settlePick("over", 2.75, 1.0, 2, 1)).toEqual({ result: "half_win", profit: 0.5 });
    expect(settlePick("under", 2.75, 0.8, 2, 1)).toEqual({ result: "half_lose", profit: -0.5 });
  });
  it("tài 2,25 có 2 bàn: thua nửa", () => {
    expect(settlePick("over", 2.25, 0.9, 1, 1)).toEqual({ result: "half_lose", profit: -0.5 });
  });
  it("tài 3 có 3 bàn: hoàn", () => {
    expect(settlePick("over", 3, 0.9, 2, 1)).toEqual({ result: "push", profit: 0 });
  });
});

describe("odds", () => {
  it("đổi giá và bỏ lãi nhà cái", () => {
    expect(hkToDecimal(0.9)).toBeCloseTo(1.9);
    const p = noVig(0.9, 0.9)!;
    expect(p.a).toBeCloseTo(0.5);
    const q = noVig(0.8, 1.0)!;
    expect(q.a + q.b).toBeCloseTo(1);
    expect(q.a).toBeGreaterThan(q.b);
  });
  it("đổi dấu và viết mốc", () => {
    expect(displayHandicap(0.75)).toBe(-0.75);
    expect(displayHandicap(0)).toBe(0);
    expect(formatLine(-0.75)).toBe("-0.5/1");
    expect(formatLine(2.5)).toBe("+2.5");
    expect(formatLine(0.25)).toBe("+0/0.5");
  });
});

describe("poisson", () => {
  it("pmf cộng lại bằng 1", () => {
    let s = 0;
    for (let k = 0; k < 30; k++) s += poissonPmf(k, 1.4);
    expect(s).toBeCloseTo(1, 6);
  });
  it("tài + xỉu + hoàn = 1, đối xứng cho chấp 0", () => {
    const m = scoreMatrix(1.3, 1.3);
    const over = sideProbability(m, "over", 2.5, 0.9);
    expect(over.win + over.lose + over.push).toBeCloseTo(1);
    const home = sideProbability(m, "home", 0, 0.9);
    const away = sideProbability(m, "away", 0, 0.9);
    expect(home.win).toBeCloseTo(away.win);
    expect(home.push).toBeGreaterThan(0);
  });
  it("số bàn kỳ vọng theo công thức mục 5", () => {
    const r = expectedGoals({ mu: 1.3, muHome: 1.5, muAway: 1.1, homeAttack: 1.3, homeDefence: 1.3, awayAttack: 1.3, awayDefence: 1.3 })!;
    expect(r.home).toBeCloseTo(1.5);
    expect(r.away).toBeCloseTo(1.1);
    const s = expectedGoals({ mu: 1, muHome: 1.5, muAway: 1.1, homeAttack: 2, homeDefence: 1, awayAttack: 1, awayDefence: 0.5 })!;
    expect(s.home).toBeCloseTo(1.5 * 2 * 0.5);
  });
});

describe("averages", () => {
  const base = (i: number, o: Partial<HistoryRow>): HistoryRow => ({
    id: i,
    league_id: 1,
    kickoff_utc: `2026-11-0${i}T12:00:00Z`,
    home_id: 10,
    away_id: 20,
    home_score: 2,
    away_score: 1,
    home_corners: 6,
    away_corners: 4,
    home_xg: 1.8,
    away_xg: 0.9,
    home_xgot: null,
    away_xgot: null,
    home_shots: 12,
    away_shots: 8,
    home_shots_on: 5,
    away_shots_on: 3,
    ...o,
  });
  it("dưới 3 trận có kết quả thì không có số", () => {
    const rows = [base(1, {}), base(2, {})];
    expect(teamSummary(10, 1, rows, "2026-12-01T00:00:00Z")).toBeNull();
  });
  it("dưới 3 trận có xG thì dùng bàn thắng", () => {
    const rows = [base(1, {}), base(2, { home_xg: null, away_xg: null }), base(3, { home_xg: null, away_xg: null })];
    const s = teamSummary(10, 1, rows, "2026-12-01T00:00:00Z")!;
    expect(s.usedGoalsFallback).toBe(true);
    expect(s.goals).toBe(2);
  });
  it("xGA của đội là xG của đối thủ", () => {
    const rows = [base(1, {}), base(2, {}), base(3, { home_id: 30, away_id: 10 })];
    const s = teamSummary(10, 1, rows, "2026-12-01T00:00:00Z")!;
    expect(s.usedGoalsFallback).toBe(false);
    expect(s.xg).toBeCloseTo((1.8 + 1.8 + 0.9) / 3);
    expect(s.xga).toBeCloseTo((0.9 + 0.9 + 1.8) / 3);
  });
  it("chỉ tính trận trước giờ đá", () => {
    const rows = [base(1, {}), base(2, {}), base(3, {})];
    expect(teamSummary(10, 1, rows, "2026-11-02T00:00:00Z")).toBeNull();
    expect(leagueAverages(1, rows, "2026-12-01T00:00:00Z").goalsHome).toBe(2);
  });
});

describe("matchOutcomes", () => {
  it("1X2 cộng lại bằng 1, đối xứng khi hai đội ngang nhau", async () => {
    const { matchOutcomes, scoreMatrix } = await import("@/backend/calc/poisson");
    const o = matchOutcomes(scoreMatrix(1.2, 1.2));
    expect(o.home + o.draw + o.away).toBeCloseTo(1);
    expect(o.home).toBeCloseTo(o.away);
    expect(o.totalGoals.reduce((s, x) => s + x, 0)).toBeCloseTo(1);
    expect(o.topScores[0].p).toBeGreaterThanOrEqual(o.topScores[1].p);
  });
  it("đội mạnh hơn có xác suất thắng cao hơn", async () => {
    const { matchOutcomes, scoreMatrix } = await import("@/backend/calc/poisson");
    const o = matchOutcomes(scoreMatrix(2.0, 0.8));
    expect(o.home).toBeGreaterThan(o.away);
  });
});
