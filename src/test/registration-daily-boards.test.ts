import { describe, expect, it } from "vitest";
import { dailyBoardRows, nextBoardNumber } from "@/lib/registration/daily-boards";

describe("daily registration boards", () => {
  const slots = [
    { code: "10H", start: "10:00", end: "12:00" },
    { code: "CUSTOM", start: "12:30", end: "14:50" },
  ];
  it("creates exactly one B1 per configured slot and room kind", () => {
    const rows = dailyBoardRows(slots, "2026-11-27");
    expect(rows).toHaveLength(4);
    for (const kind of ["giai", "thuong"]) {
      for (const slot of ["10H", "CUSTOM"]) {
        expect(rows.filter((r) => r.kind === kind && r.time_slot === slot)
          .map((r) => r.board_no)).toEqual([1]);
      }
    }
  });
  it("defaults tournament boards to 15 teams and regular boards to 12 teams", () => {
    const rows = dailyBoardRows(slots, "2026-11-29");
    expect(rows.filter((r) => r.kind === "giai").every((r) => r.seats === 15)).toBe(true);
    expect(rows.filter((r) => r.kind === "thuong").every((r) => r.seats === 12)).toBe(true);
  });
  it("keeps each day's boards separate", () => {
    expect(dailyBoardRows(slots, "2026-11-27").map((r) => r.play_date))
      .toEqual(Array(4).fill("2026-11-27"));
    expect(dailyBoardRows(slots, "2026-11-28").map((r) => r.play_date))
      .toEqual(Array(4).fill("2026-11-28"));
  });
  it("adds B2 then B3 below a slot without reusing existing numbers", () => {
    expect(nextBoardNumber([])).toBe(1);
    expect(nextBoardNumber([{ board_no: 1 }])).toBe(2);
    expect(nextBoardNumber([{ board_no: 1 }, { board_no: 2 }])).toBe(3);
    expect(nextBoardNumber([{ board_no: 1 }, { board_no: 4 }])).toBe(5);
  });
});