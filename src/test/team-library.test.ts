import { describe, expect, it } from "vitest";

import { addTeam, nameFromFile } from "@/components/live/TeamLibrary";
import { buildBoardView, emptyEditorState } from "@/lib/live-match/board";
import type { MatchResult } from "@/lib/live-match/standings";

describe("team logos sent with team names", () => {
  it("takes the team name from the logo file name", () => {
    expect(nameFromFile("FX Esports.png")).toBe("FX Esports");
    expect(nameFromFile("BRU_team.webp")).toBe("BRU team");
  });

  it("a team added before any match gets its logo on the board once its name shows up", () => {
    const s = addTeam(emptyEditorState(), "fx", "data:image/webp;base64,AAA", "Fire Xtreme");
    const m: MatchResult = {
      matchId: "1",
      startTime: null,
      teams: [{ name: "FX", kills: 5, booyah: 1, placePts: 12, killPts: 5, points: 17, damage: 0 }],
      players: [],
    };
    const view = buildBoardView({ ...s, results: [m, null, null, null] });
    expect(view.rows[0]).toMatchObject({ key: "FX", name: "Fire Xtreme" });
    expect(view.logos["FX"]).toBe("data:image/webp;base64,AAA");
  });

  it("adding the same team twice keeps one entry", () => {
    const s = addTeam(addTeam(emptyEditorState(), "FX"), " fx ");
    expect(s.roster).toEqual(["FX"]);
  });
});
