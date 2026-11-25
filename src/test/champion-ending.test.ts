import { describe, expect, it } from "vitest";

import { SCENE_HOLD, TOTAL_BEFORE_CHAMPION, holdAt, sceneOrder, sequenceFrom } from "@/components/live/LiveBoard";
import { boardViewSchema, buildBoardView, emptyEditorState, isFinal } from "@/lib/live-match/board";
import type { TeamMember } from "@/lib/live-match/members";
import { computeMatch, type MatchResult } from "@/lib/live-match/standings";

const photo = (n: number) => `/member-photo/00000000-0000-0000-0000-00000000000${n}/m-00000000-0000-0000-0000-00000000000${n}.png`;
const team = (name: string, kills: number, points: number, booyah = 0) => ({ name, kills, booyah, placePts: points - kills, killPts: kills, points, damage: kills * 100 });

const game = (id: string, winner: "AT" | "FX"): MatchResult => ({
  matchId: id,
  startTime: null,
  teams: winner === "AT" ? [team("AT", 10, 22, 1), team("FX", 8, 14)] : [team("FX", 9, 21, 1), team("AT", 3, 8)],
  players: [
    { id: "101", name: "AT.A", team: "AT", kills: 4, damage: 900, assists: 0 },
    { id: "102", name: "AT.B", team: "AT", kills: 2, damage: 500, assists: 0 },
    // the whole lobby's top killer is on FX, never on the booyah team in AT games
    { id: "201", name: "FX.KING", team: "FX", kills: 9, damage: 2500, assists: 0 },
    { id: "202", name: "FX.TWO", team: "FX", kills: 1, damage: 100, assists: 0 },
  ],
});

const members: Record<string, TeamMember[]> = { AT: [{ name: "AT.A", gameId: "101", photo: photo(1) }, { name: "AT.B", gameId: "102", photo: photo(2) }] };

describe("match MVP", () => {
  it("is the top killer of that match's booyah team, not of the whole lobby", () => {
    expect(computeMatch(game("1", "AT")).mvp?.player).toBe("AT.A");
    expect(computeMatch(game("2", "FX")).mvp?.player).toBe("FX.KING");
  });
});

describe("overall MVP", () => {
  it("is only named after all 4 matches", () => {
    const three = buildBoardView({ ...emptyEditorState(), results: [game("1", "AT"), game("2", "AT"), game("3", "AT"), null] });
    expect(three.mvp.player).toBe("");
    const four = buildBoardView({ ...emptyEditorState(), results: [game("1", "AT"), game("2", "AT"), game("3", "AT"), game("4", "AT")] });
    expect(four.mvp.player).toBe("FX.KING");
  });
});

describe("Top 5 MVP race", () => {
  it("follows the overall table after every match and ranks players by kills summed over the matches played", () => {
    const two = buildBoardView({ ...emptyEditorState(), members, results: [game("1", "AT"), game("2", "FX"), null, null] });
    expect(sceneOrder(two).slice(-2)).toEqual(["total", "mvpRace"]);
    expect(two.mvpRace.map((p) => [p.player, p.kills])).toEqual([["FX.KING", 18], ["AT.A", 8], ["AT.B", 4], ["FX.TWO", 2]]);
    expect(two.mvpRace.find((p) => p.player === "AT.A")?.photo).toBe(photo(1));
  });
});

describe("CHAMPION ending", () => {
  const final = buildBoardView({ ...emptyEditorState(), members, results: [game("1", "AT"), game("2", "AT"), game("3", "FX"), game("4", "AT")] });

  it("crowns the overall top 1 with its member photos and totals over every match", () => {
    expect(final.champion).toMatchObject({ key: "AT", booyah: 3, points: 74 });
    expect(final.champion?.squad.map((p) => [p.name, p.kills])).toEqual([["AT.A", 16], ["AT.B", 8]]);
    expect(boardViewSchema.safeParse(final).success).toBe(true);
  });

  it("plays only after match 4: match table → overall table → overall MVP → BOOYAH of each match → CHAMPION → overall table", () => {
    expect(isFinal(final)).toBe(true);
    expect(sceneOrder(final)).toEqual(["booyah", "mvp", "match", "total", "mvpRace", "mvpTotal", "recap", "champion", "total"]);
    const three = buildBoardView({ ...emptyEditorState(), results: [game("1", "AT"), game("2", "AT"), game("3", "AT"), null] });
    expect(sceneOrder(three)).not.toContain("champion");
  });

  it("shows the BOOYAH team of every match one by one, in match order, before the CHAMPION", () => {
    expect(final.recap.map((r) => [r.no, r.key])).toEqual([[1, "AT"], [2, "AT"], [3, "FX"], [4, "AT"]]);
    expect(sequenceFrom(final, "recap")).toEqual(["recap", "champion", "total"]);
  });

  it("lasts about one minute and the replay button starts right at it", () => {
    expect(SCENE_HOLD.champion).toBe(60);
    expect(sequenceFrom(final, "champion")).toEqual(["champion", "total"]);
  });

  it("match table shows 22 s and every overall table 25 s, then the board hides", () => {
    expect(SCENE_HOLD.match).toBe(22);
    expect(SCENE_HOLD.total).toBe(25);
    expect(TOTAL_BEFORE_CHAMPION).toBe(25);
    const seq = sceneOrder(final);
    expect(holdAt(seq, seq.indexOf("total"))).toBe(25);
    expect(holdAt(seq, seq.length - 1)).toBe(25);
  });
});
