import { describe, expect, it } from "vitest";
import { fold, matchesQuery } from "@/shared/text";

describe("tìm kiếm không dấu", () => {
  it("bỏ dấu, đ, khoảng trắng, dấu chấm", () => {
    expect(fold("Công An Hà Nội")).toBe("conganhanoi");
    expect(fold("Đà Nẵng")).toBe("danang");
    expect(fold("V.League 1")).toBe("vleague1");
  });
  it("khớp tên iSports không dấu", () => {
    expect(matchesQuery("công an", "Cong An Ha Noi")).toBe(true);
    expect(matchesQuery("hà nội", "Hanoi FC")).toBe(true);
    expect(matchesQuery("vleague", "V.League 1")).toBe(true);
    expect(matchesQuery("thanh hóa", "Hanoi FC", "Thanh Hoa")).toBe(true);
    expect(matchesQuery("viettel", "Hanoi FC", null)).toBe(false);
    expect(matchesQuery("  ", "bất kỳ")).toBe(true);
  });
});
