import { describe, expect, it } from "vitest";

import { L_DATA_START, L_INTRO, L_UPDATE_REPLAY } from "@/lib/landscape/render";
import { liveDataSchema, toScoreboardData } from "@/lib/live/schema";
import { emptyScoreboard } from "@/lib/scoreboard-types";

const board = () => {
  const { layout: _layout, ...rest } = emptyScoreboard();
  return { ...rest, layout: "landscape" as const };
};

describe("landscape / OBS board", () => {
  it("new boards start as the portrait poster", () => {
    expect(emptyScoreboard().layout).toBe("portrait");
  });

  it("the OBS overlay always renders the landscape layout", () => {
    const parsed = liveDataSchema.parse({ ...board(), layout: "portrait" });
    expect(toScoreboardData(parsed).layout).toBe("landscape");
  });

  it("rejects more than 15 teams in a live board", () => {
    const team = { id: "a", name: "A", booyah: 0, kills: 0, points: 0, logo: null };
    const res = liveDataSchema.safeParse({ ...board(), teams: Array.from({ length: 16 }, () => team) });
    expect(res.success).toBe(false);
  });

  it("live updates replay the data fill but skip the logo transition", () => {
    expect(L_UPDATE_REPLAY).toBeLessThan(L_DATA_START);
    expect(L_UPDATE_REPLAY).toBeGreaterThan(1.5);
    expect(L_INTRO).toBe(4);
  });
});
