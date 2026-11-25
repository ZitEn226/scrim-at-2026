import { describe, expect, it } from "vitest";

import { areasOf, introAreas } from "@/lib/live/intro-areas";
import { TODAY_MAPS } from "@/lib/live/today-maps";

describe("map areas in the intro", () => {
  it("every custom map has its areas, and custom never uses Đảo Bình Minh or Đảo Mặt Trời", () => {
    for (const m of TODAY_MAPS) expect(areasOf(m).length).toBeGreaterThanOrEqual(6);
    expect(TODAY_MAPS.map((m) => m.bottom)).not.toContain("BÌNH MINH");
    expect(TODAY_MAPS.map((m) => m.bottom)).not.toContain("MẶT TRỜI");
  });
  it("shows up to 4 different areas in the reel and a drop area that is not in the first two", () => {
    for (const m of TODAY_MAPS) {
      const { reel, drop } = introAreas(m, "21/11/2026|13H");
      expect(reel).toHaveLength(4);
      expect(new Set(reel.map((a) => a.name)).size).toBe(4);
      expect(reel.slice(0, 2).map((a) => a.name)).not.toContain(drop!.name);
    }
  });
  it("is the same for the same match and differs between days", () => {
    const m = TODAY_MAPS[3]!;
    expect(introAreas(m, "a")).toEqual(introAreas(m, "a"));
    const picks = new Set(["1", "2", "3", "4", "5", "6"].map((d) => introAreas(m, d).drop!.name));
    expect(picks.size).toBeGreaterThan(1);
  });
});
