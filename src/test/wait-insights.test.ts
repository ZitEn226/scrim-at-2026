import { describe, expect, it } from "vitest";

import { buildBoardView, emptyEditorState } from "@/lib/live-match/board";
import { axisScore, championOdds, lobbyPlayerMax, playerStats, teamMax, teamStatsAll } from "@/lib/live-match/insights";
import type { MatchResult } from "@/lib/live-match/standings";
import { waitPages } from "@/lib/live/wait-pages";

const team = (name: string, place: number, kills: number, booyah = 0, damage = 1000) => ({ name, kills, booyah, placePts: place, killPts: kills, points: place + kills, damage });
const op = (knockdowns: number, headshots: number, survival: number) => ({
  active: null, passives: [], pet: null, weapons: [], knockdowns, headshots, survival, revives: 0, accuracy: "", headshotRate: "", gloowalls: 0, distance: 0,
});

const m1: MatchResult = {
  matchId: "1",
  startTime: null,
  teams: [team("ALPHA", 12, 10, 1, 4000), team("BRAVO", 9, 6, 0, 3000), team("CHARLIE", 8, 2, 0, 1500)],
  players: [
    { name: "A.ONE", team: "ALPHA", kills: 7, damage: 2500, assists: 2, op: op(8, 3, 1200) },
    { name: "B.ONE", team: "BRAVO", kills: 5, damage: 3000, assists: 4, op: op(6, 5, 900) },
    { name: "C.ONE", team: "CHARLIE", kills: 2, damage: 800, assists: 1, op: op(2, 0, 600) },
  ],
};
const m2: MatchResult = {
  matchId: "2",
  startTime: null,
  teams: [team("BRAVO", 12, 8, 1, 3500), team("ALPHA", 9, 3, 0, 2000), team("CHARLIE", 8, 1, 0, 900)],
  players: [{ name: "B.ONE", team: "BRAVO", kills: 6, damage: 2000, assists: 1 }],
};

describe("player head-to-head", () => {
  it("reads each player's match stats, including knockdowns, headshots and survival", () => {
    expect(playerStats(m1, "a.one")).toEqual({ kills: 7, damage: 2500, assists: 2, knockdowns: 8, headshots: 3, survival: 1200 });
  });
  it("uses the best of the whole lobby as 100", () => {
    const max = lobbyPlayerMax(m1);
    expect(max).toEqual({ kills: 7, damage: 3000, assists: 4, knockdowns: 8, headshots: 5, survival: 1200 });
    expect(axisScore("damage", 2500, max.damage)).toBe(83);
    expect(axisScore("kills", 7, max.kills)).toBe(100);
  });
  it("compares the 2 players with the most kills of the latest match", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [m1, null, null, null] });
    expect(view.match?.duel?.players.map((p) => p.player)).toEqual(["A.ONE", "B.ONE"]);
  });
});

describe("team head-to-head", () => {
  it("adds up damage and averages placement over the matches played", () => {
    const all = teamStatsAll([m1, m2]);
    expect(all.get("ALPHA")).toMatchObject({ points: 34, kills: 13, placePts: 21, booyah: 1, damage: 6000, avgRank: 1.5 });
    expect(all.get("CHARLIE")?.avgRank).toBe(3);
  });
  it("scores average placement as lower-is-better", () => {
    const max = teamMax(teamStatsAll([m1, m2]).values());
    expect(max.avgRank).toBe(1.5);
    expect(axisScore("avgRank", 3, max.avgRank)).toBe(50);
  });
  it("compares the top 2 teams of the overall standings", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [m1, m2, null, null] });
    expect(view.teamDuel?.teams.map((t) => t.key)).toEqual(["BRAVO", "ALPHA"]);
  });
});

describe("chance of top 1", () => {
  it("gives the leader 100% once every match is played", () => {
    const odds = championOdds([m1, m2, m1, m2], 4);
    expect(odds[0]).toMatchObject({ pct: 100 });
    expect(odds.slice(1).every((o) => o.pct === 0)).toBe(true);
  });
  it("adds up to about 100% and favours the stronger team while matches are left", () => {
    const odds = championOdds([m1, null, null, null], 4);
    const sum = odds.reduce((s, o) => s + o.pct, 0);
    expect(sum).toBeGreaterThan(99);
    expect(sum).toBeLessThan(101);
    expect(odds[0]?.key).toBe("ALPHA");
    expect(odds.find((o) => o.key === "CHARLIE")!.pct).toBeLessThan(odds[0]!.pct);
  });
  it("is the same on every page that builds the board", () => {
    expect(championOdds([m1, m2, null, null])).toEqual(championOdds([m1, m2, null, null]));
  });
  it("is shown only while matches are left", () => {
    expect(buildBoardView({ ...emptyEditorState(), results: [m1, m2, null, null] }).odds.length).toBeGreaterThan(1);
    expect(buildBoardView({ ...emptyEditorState(), results: [m1, m2, m1, m2] }).odds).toEqual([]);
  });
});

describe("waiting screen pages", () => {
  it("plays the analysis pages right after the top 5 MVP, before the posters", () => {
    const pages = waitPages({ played: 1, topPlayers: 5, posters: 1, duel: true, teams: true, odds: true });
    expect(pages.map((p) => p.kind)).toEqual(["table", "mvp", "duel", "teams", "odds", "poster"]);
  });
  it("skips them before the first match", () => {
    expect(waitPages({ played: 0, topPlayers: 0, posters: 0, duel: true, teams: true, odds: true }).map((p) => p.kind)).toEqual(["table"]);
  });
});
