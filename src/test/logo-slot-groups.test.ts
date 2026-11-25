import { describe, expect, it } from "vitest";

import { boardShortName, groupBoardsBySlot } from "@/lib/logo-boards/logo-boards";

const b = (timeSlot: string | null, count = 0, seats = 12) => ({ timeSlot, count, seats });

describe("logo page slot groups", () => {
  it("groups boards by slot in admin order, no-slot last", () => {
    const groups = groupBoardsBySlot([b("10H"), b(null), b("13H"), b("10H"), b("13H")]);
    expect(groups.map((g) => g.slot)).toEqual(["10H", "13H", null]);
    expect(groups[0]?.boards).toHaveLength(2);
  });

  it("counts only boards that still have seats", () => {
    const [g] = groupBoardsBySlot([b("20H", 12), b("20H", 3), b("20H", 0)]);
    expect(g?.open).toBe(2);
  });

  it("drops the slot prefix from board names", () => {
    expect(boardShortName("10H - BẢNG 1", "10H")).toBe("BẢNG 1");
    expect(boardShortName("23H40 - BẢNG 2", "23H40")).toBe("BẢNG 2");
    expect(boardShortName("13H CPR", "13H")).toBe("CPR");
    expect(boardShortName("BẢNG VIP", "13H")).toBe("BẢNG VIP");
    expect(boardShortName("10H", "10H")).toBe("10H");
  });
});
