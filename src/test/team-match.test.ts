import { describe, expect, it } from "vitest";

import { buildBoardView, emptyEditorState } from "@/lib/live-match/board";
import type { MatchResult } from "@/lib/live-match/standings";
import { matchTeamKey } from "@/lib/live-match/team-match";

describe("matching uploaded logos to in-game team names", () => {
  it("matches a short in-game tag to a longer logo file name", () => {
    expect(matchTeamKey("FX", ["FX ESPORTS", "R7 TEAM"])).toBe("FX ESPORTS");
  });

  it("ignores dashes, case and Vietnamese accents", () => {
    expect(matchTeamKey("BRUH-ESPORTS", ["BRUH ESPORTS"])).toBe("BRUH ESPORTS");
    expect(matchTeamKey("ĐỘI RỒNG", ["DOI RONG"])).toBe("DOI RONG");
  });

  it("finds the tag written inside the file name", () => {
    expect(matchTeamKey("BRU", ["BRUH ESPORTS (BRU)", "AG"])).toBe("BRUH ESPORTS (BRU)");
  });

  it("does not guess when two saved teams fit equally", () => {
    expect(matchTeamKey("FX", ["FX RED", "FX BLUE"])).toBeNull();
  });

  it("does not match unrelated names", () => {
    expect(matchTeamKey("AG", ["RRQ", "EVOS"])).toBeNull();
  });

  it("puts a bulk-uploaded logo on the team when its points come in", () => {
    const m: MatchResult = {
      matchId: "1",
      startTime: null,
      teams: [{ name: "FX", kills: 5, booyah: 1, placePts: 12, killPts: 5, points: 17, damage: 900 }],
      players: [],
    };
    const logo = "data:image/png;base64,AAAA";
    const view = buildBoardView({ ...emptyEditorState(), results: [m, null, null, null], logos: { "FX ESPORTS": logo }, roster: ["FX Esports"] });
    expect(view.logos["FX"]).toBe(logo);
  });
});
