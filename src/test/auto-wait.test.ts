import { describe, expect, it } from "vitest";

import { afterMiss, secondsLeft, startWait, waitStep } from "@/lib/live-match/auto-wait";

describe("waiting for a MATCH ID to appear on matchstats", () => {
  const t0 = 1_000_000;

  it("retries every 20 seconds", () => {
    const w = startWait("123456789", t0);
    expect(waitStep(w, t0 + 19_999)).toBe("wait");
    expect(waitStep(w, t0 + 20_000)).toBe("try");
    const w2 = afterMiss(w, t0 + 21_000);
    expect(w2.tries).toBe(2);
    expect(waitStep(w2, t0 + 40_999)).toBe("wait");
    expect(waitStep(w2, t0 + 41_000)).toBe("try");
    expect(secondsLeft(w2, t0 + 31_000)).toBe(10);
  });

  it("gives up after 90 minutes", () => {
    const w = startWait("123456789", t0);
    expect(waitStep(afterMiss(w, t0 + 89 * 60_000), t0 + 89 * 60_000 + 10_000)).toBe("wait");
    expect(waitStep(w, t0 + 90 * 60_000)).toBe("expired");
  });
});
