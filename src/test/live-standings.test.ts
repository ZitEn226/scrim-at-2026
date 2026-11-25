import { describe, expect, it } from "vitest";

import { boardViewSchema, buildBoardView, clampFit, emptyEditorState, overallMvpMatch } from "@/lib/live-match/board";
import { matchImageName, mvpTotalImageName } from "@/components/live/ExportTotalImage";
import { cleanMatchId, computeStandings, type MatchResult } from "@/lib/live-match/standings";

const team = (name: string, kills: number, points: number, booyah = 0) => ({
  name, kills, booyah, placePts: points - kills, killPts: kills, points, damage: kills * 100,
});

const m1: MatchResult = {
  matchId: "1", startTime: null,
  teams: [team("BRU", 9, 21, 1), team("AG", 9, 18), team("FX", 7, 13)],
  players: [
    { name: "BRU.A", team: "BRU", kills: 6, damage: 1995, assists: 2 },
    { name: "AG.B", team: "AG", kills: 5, damage: 1500, assists: 1 },
  ],
};
const m2: MatchResult = {
  matchId: "2", startTime: null,
  teams: [team("fx", 7, 19, 1), team("BRU", 1, 3), team("AG", 2, 6)],
  players: [
    { name: "AG.B", team: "AG", kills: 1, damage: 600, assists: 4 },
    { name: "FX.C", team: "FX", kills: 7, damage: 900, assists: 3 },
  ],
};

describe("live standings from MATCH IDs", () => {
  it("adds kills, booyah and points per team across matches", () => {
    const s = computeStandings([m1, m2, null, null]);
    const bru = s.rows.find((r) => r.key === "BRU");
    expect(bru).toMatchObject({ booyah: 1, kills: 10, points: 24 });
  });

  it("treats team names case-insensitively across matches", () => {
    const s = computeStandings([m1, m2]);
    expect(s.rows.find((r) => r.key === "FX")).toMatchObject({ kills: 14, points: 32, booyah: 1 });
  });

  it("ranks by points, then booyah, then kills", () => {
    const s = computeStandings([m1, m2]);
    expect(s.rows.map((r) => r.key)).toEqual(["FX", "BRU", "AG"]);
  });

  it("names the booyah team of each match and leaves empty slots blank", () => {
    expect(computeStandings([m1, m2, null, null]).winners).toEqual(["BRU", "fx", "", ""]);
  });

  it("picks MVP by total kills, damage breaks ties", () => {
    // AG.B: 6 kills / 2100 dmg, BRU.A: 6 kills / 1995 dmg, FX.C: 7 kills
    expect(computeStandings([m1, m2]).mvp).toMatchObject({ player: "FX.C", kills: 7 });
    expect(computeStandings([m1, { ...m2, players: [m2.players[0]!] }]).mvp).toMatchObject({ player: "AG.B", kills: 6, damage: 2100 });
  });

  it("shows at most 15 teams on the board", () => {
    const many: MatchResult = { matchId: "3", startTime: null, players: [], teams: Array.from({ length: 20 }, (_, i) => team(`T${i}`, i, i)) };
    const view = buildBoardView({ ...emptyEditorState(), results: [many, null, null, null] });
    expect(view.rows).toHaveLength(15);
    expect(view.rows[0]?.name).toBe("T19");
  });

  it("uses the display name the user typed instead of the in-game name", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [m1, null, null, null], names: { BRU: "Bruh Esports" } });
    expect(view.rows[0]?.name).toBe("Bruh Esports");
    expect(view.winners[0]?.name).toBe("Bruh Esports");
  });

  it("keeps only digits from a pasted MATCH ID", () => {
    expect(cleanMatchId(" 1989692635121453056 \n")).toBe("1989692635121453056");
  });
});

describe("per-match board and rank movement", () => {
  it("shows the latest match on its own with its booyah team and MVP", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [m1, m2, null, null] });
    expect(view.match?.no).toBe(2);
    expect(view.match?.rows.map((r) => [r.key, r.points])).toEqual([["FX", 19], ["AG", 6], ["BRU", 3]]);
    expect(view.match?.booyah).toMatchObject({ key: "FX", kills: 7, points: 19, overallRank: 1, overallPoints: 32 });
    expect(view.match?.mvp).toMatchObject({ player: "FX.C", kills: "7" });
  });

  it("MVP of a match only counts that match's kills", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [m1, null, null, null] });
    expect(view.match?.mvp?.player).toBe("BRU.A");
  });

  it("lists the booyah team's players for the celebration", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [m1, null, null, null] });
    expect(view.match?.booyah?.players).toEqual(["BRU.A"]);
  });

  it("marks how many places each team climbed or dropped since the previous match", () => {
    // after match 1: BRU, AG, FX — after match 2: FX, BRU, AG
    const view = buildBoardView({ ...emptyEditorState(), results: [m1, m2, null, null] });
    expect(view.rows.map((r) => [r.key, r.move])).toEqual([["FX", 2], ["BRU", -1], ["AG", -1]]);
  });

  it("shows no movement after only one match", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [m1, null, null, null] });
    expect(view.rows.every((r) => r.move === null)).toBe(true);
    expect(view.played).toBe(1);
  });
});

/** two played matches with no teams, so m1/m2 become matches 3 and 4 (the overall MVP needs all 4) */
const BLANKS: MatchResult[] = [{ matchId: "b1", startTime: null, teams: [], players: [] }, { matchId: "b2", startTime: null, teams: [], players: [] }];

describe("MVP assists", () => {
  it("shows the MVP's assists for the match and adds them up overall", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [...BLANKS, m1, m2] });
    expect(view.match?.mvp).toMatchObject({ player: "FX.C", assists: "3" });
    const ag = buildBoardView({ ...emptyEditorState(), results: [...BLANKS, m1, { ...m2, players: [m2.players[0]!] }] });
    expect(ag.mvp).toMatchObject({ player: "AG.B", assists: "5" });
  });

  it("counts 0 assists for matches fetched before assists were recorded", () => {
    const old = { ...m1, players: m1.players.map(({ assists: _a, ...p }) => p) } as unknown as MatchResult;
    expect(buildBoardView({ ...emptyEditorState(), results: [...BLANKS, old, old] }).mvp.assists).toBe("0");
  });
});

describe("overall MVP picture", () => {
  it("shows the overall MVP's totals, not one match", () => {
    const ag = buildBoardView({ ...emptyEditorState(), results: [...BLANKS, m1, { ...m2, players: [m2.players[0]!] }] });
    expect(overallMvpMatch(ag)?.mvp).toMatchObject({ player: "AG.B", kills: "6", damage: "2100", assists: "5" });
  });

  it("is unavailable before any match is entered", () => {
    expect(overallMvpMatch(buildBoardView(emptyEditorState()))).toBeNull();
  });

  it("uses the uploaded overall MVP photo", () => {
    const photo = "data:image/png;base64,AAAA";
    const view = buildBoardView({ ...emptyEditorState(), results: [...BLANKS, m1, m2], mvpPhoto: photo });
    expect(overallMvpMatch(view)?.mvpCard?.photo).toBe(photo);
  });

  it("keeps the hand placement of the overall MVP photo", () => {
    const photo = "data:image/png;base64,AAAA";
    const view = buildBoardView({ ...emptyEditorState(), results: [...BLANKS, m1, m2], mvpPhoto: photo, mvpPhotoFit: { x: 0.1, y: -0.2, s: 1.5 } });
    expect(view.mvpPhotoFit).toEqual({ x: 0.1, y: -0.2, s: 1.5 });
    expect(boardViewSchema.parse(view).mvpPhotoFit).toEqual({ x: 0.1, y: -0.2, s: 1.5 });
  });

  it("limits zoom to 40%–250%", () => {
    expect(clampFit({ s: 9 }).s).toBe(2.5);
    expect(clampFit({ s: 0.1 }).s).toBe(0.4);
  });

  it("drops the placement when there is no overall MVP photo", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [...BLANKS, m1, m2], mvpPhotoFit: { x: 0.3, y: 0.3, s: 2 } });
    expect(view.mvpPhotoFit).toEqual({ x: 0, y: 0, s: 1 });
  });

  it("names the download after the date and match count", () => {
    expect(mvpTotalImageName({ date: "15/11/2026", played: 2 })).toBe("mvp-tong-15-11-2026-sau-2-tran.png");
  });
});

describe("reviewing an earlier match", () => {
  it("re-opens match 1 with its own table and MVP while totals stay on all matches", () => {
    const s = { ...emptyEditorState(), results: [m1, m2, null, null] };
    const view = buildBoardView(s, 0);
    expect(view.match?.no).toBe(1);
    expect(view.match?.mvp?.player).toBe("BRU.A");
    expect(view.match?.rows.map((r) => [r.key, r.points])).toEqual([["BRU", 21], ["AG", 18], ["FX", 13]]);
    expect(view.rows).toEqual(buildBoardView(s).rows);
  });

  it("falls back to the latest match when the picked slot has no result", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [m1, m2, null, null] }, 3);
    expect(view.match?.no).toBe(2);
  });

  it("names the match pictures by match number and date", () => {
    expect(matchImageName({ date: "15/11/2026" }, 1, "bang-diem")).toBe("bang-diem-tran-1-15-11-2026.png");
    expect(matchImageName({ date: "15/11/2026" }, 2, "mvp")).toBe("mvp-tran-2-15-11-2026.png");
  });
});
