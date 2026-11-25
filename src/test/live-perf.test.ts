import { describe, expect, it } from "vitest";

import { decideLite } from "@/lib/live/perf";

describe("smooth (lite) mode for PCs without graphics acceleration", () => {
  it("?lite=1 always turns it on and ?lite=0 always off", () => {
    expect(decideLite("1", false, 60)).toBe(true);
    expect(decideLite("0", true, 5)).toBe(false);
  });

  it("switches on by itself with a software renderer or below 40 fps", () => {
    expect(decideLite(null, true, null)).toBe(true);
    expect(decideLite(null, false, 25)).toBe(true);
    expect(decideLite(null, false, 58)).toBe(false);
    expect(decideLite(null, false, null)).toBe(false);
  });
});
