import { describe, expect, it } from "vitest";

import { COUNT, DROP, INTRO_CUT, INTRO_TOTAL, LINEUP, RUNDOWN } from "@/lib/live/intro-timeline";

describe("map intro shot order", () => {
  it("runs map name → drop-zone dive → today's maps → lineup → countdown, one after another", () => {
    expect(DROP.start).toBe(INTRO_CUT);
    expect(DROP.lock).toBeLessThan(DROP.flash);
    expect(RUNDOWN.start).toBe(DROP.flash);
    expect(LINEUP.start).toBe(RUNDOWN.out);
    expect(COUNT.start).toBe(LINEUP.out);
  });

  it("lasts between 25 and 30 seconds, as asked", () => {
    expect(INTRO_TOTAL).toBeGreaterThanOrEqual(25);
    expect(INTRO_TOTAL).toBeLessThanOrEqual(30);
  });

  it("the target locks at least half a second before the flash, so the shockwave is seen", () => {
    expect(DROP.lock).toBeGreaterThan(DROP.start + 1);
    expect(DROP.flash - DROP.lock).toBeGreaterThanOrEqual(0.5);
  });

  it("all characters are in before TRẬN, and the info bar holds before the countdown", () => {
    for (const t of LINEUP.chars) expect(t).toBeLessThan(LINEUP.word);
    expect(LINEUP.word).toBeLessThan(LINEUP.num);
    expect(LINEUP.bar + 2).toBeLessThan(LINEUP.out);
  });

  it("counts 3 · 2 · 1 in order and says BẮT ĐẦU before the fade-out", () => {
    expect(COUNT.ticks[0]).toBeLessThan(COUNT.ticks[1]);
    expect(COUNT.ticks[1]).toBeLessThan(COUNT.ticks[2]);
    expect(COUNT.ticks[2]).toBeLessThan(COUNT.go);
    expect(COUNT.go + 1).toBeLessThan(INTRO_TOTAL - 0.8);
  });
});
