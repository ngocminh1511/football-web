import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { parseCornerOdds } = await import("@/backend/isports/parse");

// Phản hồi thật của iSports (trận 105500033, Gamba Osaka - Kashiwa Reysol).
const HANDICAP = [
  { odds: { away: "0.82", home: "1", handicapCorners: "-0.75" }, matchId: "105500033", companyId: "3", changeTime: 1797413168 },
  { odds: { away: "0.825", home: "0.975", handicapCorners: "-1" }, matchId: "105500033", companyId: "8", changeTime: 1797344955 },
  { odds: { away: "0.884", home: "0.884", handicapCorners: "-1" }, matchId: "105500033", companyId: "47", changeTime: 1797411702 },
];
const TOTAL = [
  { odds: { over: "0.95", under: "0.85", totalCorners: "10" }, matchId: "105500033", companyId: "3", changeTime: 1797410263 },
  { odds: { over: "0.77", under: "1.03", totalCorners: "9.5" }, matchId: "105500033", companyId: "8", changeTime: 1797412298 },
];

describe("parseCornerOdds", () => {
  it("đọc chấp góc dạng đối tượng", () => {
    const r = parseCornerOdds(HANDICAP, "ah_corners", 105500033);
    expect(r).toHaveLength(3);
    expect(r.find((x) => x.companyId === 8)).toMatchObject({ line: -1, priceA: 0.975, priceB: 0.825 });
    expect(r[0].changedAt).toBe(new Date(1797413168 * 1000).toISOString());
  });
  it("đọc tài xỉu góc dạng đối tượng", () => {
    const r = parseCornerOdds(TOTAL, "ou_corners", 105500033);
    expect(r.find((x) => x.companyId === 3)).toMatchObject({ line: 10, priceA: 0.95, priceB: 0.85 });
  });
  it("vẫn đọc dạng chuỗi và bỏ trận khác", () => {
    const r = parseCornerOdds([{ odds: "9.5,0.9,0.9", matchId: "1", companyId: "8" }, { ...TOTAL[0], matchId: "2" }], "ou_corners", 1);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ line: 9.5, priceA: 0.9, priceB: 0.9 });
  });
});
