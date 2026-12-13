import { describe, expect, it } from "vitest";
import { hasLineups, picksBody, scheduleStep } from "@/backend/calc/schedule";

const KO = "2026-12-13T12:00:00.000Z";
const at = (minBefore: number) => Date.parse(KO) - minBefore * 60_000;

describe("scheduleStep", () => {
  it("chờ khi còn xa giờ bóng lăn", () => {
    expect(scheduleStep("lineup", KO, true, at(120))).toBe("wait");
    expect(scheduleStep("before30", KO, true, at(60))).toBe("wait");
  });
  it("xem đội hình từ 65 phút trước trận (chỉ hẹn khi có đội hình)", () => {
    expect(scheduleStep("lineup", KO, true, at(65))).toBe("check_lineups");
    expect(scheduleStep("lineup", KO, true, at(40))).toBe("check_lineups");
    expect(scheduleStep("before30", KO, true, at(40))).toBe("wait");
  });
  it("chạy ở lượt cuối trước hạn chót 30 phút", () => {
    expect(scheduleStep("before30", KO, true, at(35))).toBe("run");
    expect(scheduleStep("lineup", KO, true, at(31))).toBe("run");
    expect(scheduleStep("before30", KO, true, at(1))).toBe("run");
  });
  it("lỡ hẹn khi đã qua giờ hoặc trận không còn sắp đá", () => {
    expect(scheduleStep("lineup", KO, true, at(0))).toBe("missed");
    expect(scheduleStep("before30", KO, false, at(50))).toBe("missed");
  });
});

describe("hasLineups", () => {
  const eleven = Array.from({ length: 11 }, (_, i) => ({ name: `P${i}` }));
  it("cần đủ 11 người mỗi bên", () => {
    expect(hasLineups([{ homeLineup: eleven, awayLineup: eleven }])).toBe(true);
    expect(hasLineups([{ homeLineup: eleven, awayLineup: [] }])).toBe(false);
    expect(hasLineups([])).toBe(false);
    expect(hasLineups(null)).toBe(false);
  });
});

describe("picksBody", () => {
  const base = { reasons: [], risks: [] };
  it("liệt kê kèo đã chọn", () => {
    const body = picksBody({
      summary: "",
      missing_data: [],
      markets: [
        { ...base, market: "ah_goals", pick: "skip", line: -0.75, price: 0.9, confidence: 1 },
        { ...base, market: "ou_goals", pick: "under", line: 2.5, price: 0.88, confidence: 2 },
        { ...base, market: "ah_goals", pick: "away", line: -0.25, price: 0.95, confidence: 3 },
      ],
    });
    expect(body).toBe("Tài xỉu bàn: Xỉu 2.5 @0.88 ★★\nChấp bàn: Khách -0/0.5 @0.95 ★★★");
  });
  it("báo bỏ qua hết", () => {
    expect(
      picksBody({ summary: "", missing_data: [], markets: [{ ...base, market: "ou_goals", pick: "skip", line: 2.5, price: 0.9, confidence: 1 }] }),
    ).toBe("AI bỏ qua cả 1 kèo.");
  });
});
