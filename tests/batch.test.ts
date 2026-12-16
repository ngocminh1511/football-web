import { describe, expect, it } from "vitest";
import { freshnessSeconds, pickBatchIds } from "@/backend/calc/batch";

const NOW = Date.parse("2026-12-16T00:00:00Z");
const inHours = (h: number) => new Date(NOW + h * 3_600_000).toISOString();

describe("freshnessSeconds", () => {
  it("dùng lại lâu hơn khi trận còn xa", () => {
    expect(freshnessSeconds(inHours(48), NOW)).toBe(1800);
    expect(freshnessSeconds(inHours(24), NOW)).toBe(1800);
    expect(freshnessSeconds(inHours(10), NOW)).toBe(600);
    expect(freshnessSeconds(inHours(2), NOW)).toBe(600);
  });
  it("1 phút khi sắp đá, đang đá hoặc không rõ giờ", () => {
    expect(freshnessSeconds(inHours(1.5), NOW)).toBe(60);
    expect(freshnessSeconds(inHours(-1), NOW)).toBe(60);
    expect(freshnessSeconds("", NOW)).toBe(60);
  });
});

describe("pickBatchIds", () => {
  it("theo thứ tự ưu tiên, bỏ trùng", () => {
    expect(pickBatchIds({ current: 5, mine: [1, 5, 2], starred: [2, 3], others: [3, 4] })).toEqual([5, 1, 2, 3, 4]);
  });
  it("cắt ở số tối đa, giữ trận đang mở và trận của mình trước", () => {
    const others = Array.from({ length: 200 }, (_, i) => 1000 + i);
    const ids = pickBatchIds({ current: 1, mine: [2, 3], starred: [4], others });
    expect(ids).toHaveLength(100);
    expect(ids.slice(0, 4)).toEqual([1, 2, 3, 4]);
    expect(pickBatchIds({ mine: [1, 2, 3] }, 2)).toEqual([1, 2]);
  });
  it("không có trận đang mở", () => {
    expect(pickBatchIds({ current: null, others: [7] })).toEqual([7]);
  });
});
