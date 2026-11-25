import { describe, expect, it } from "vitest";

import { weeklyRanking, type RoomResult } from "@/lib/honors/honors";

const team = (key: string, points: number, booyah: number, kills = 0) => ({ key, name: key, points, booyah, kills });
const room = (teams: ReturnType<typeof team>[]): RoomResult => ({ playedOn: "2026-11-20", slot: "20H", teams, players: [] });

describe("gold board (team of the week)", () => {
  it("room total top 1 = 5, top 2 = 3, top 3 = 1, others 0", () => {
    const { teams } = weeklyRanking([room([team("A", 100, 0), team("B", 80, 0), team("C", 60, 0), team("D", 40, 0)])]);
    expect(Object.fromEntries(teams.map((t) => [t.key, t.points]))).toEqual({ A: 5, B: 3, C: 1, D: 0 });
  });
  it("each Booyah adds 1 point", () => {
    const { teams } = weeklyRanking([room([team("A", 100, 2), team("B", 80, 1), team("C", 60, 0), team("D", 40, 1)])]);
    expect(Object.fromEntries(teams.map((t) => [t.key, t.points]))).toEqual({ A: 7, B: 4, C: 1, D: 1 });
  });
  it("adds up over the week's rooms, not raw in-game points", () => {
    const { teams } = weeklyRanking([
      room([team("A", 200, 0), team("B", 190, 0)]),
      room([team("B", 90, 1), team("A", 10, 0)]),
    ]);
    expect(teams.map((t) => [t.key, t.points])).toEqual([["B", 9], ["A", 8]]);
  });
});
