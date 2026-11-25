import { describe, expect, it } from "vitest";

import { CHAMPION_SILHOUETTES, championLineup } from "@/components/live/ChampionScene";
import { championSquad, type TeamMember } from "@/lib/live-match/members";

const photo = `/member-photo/00000000-0000-0000-0000-000000000001/m-00000000-0000-0000-0000-000000000001.png`;
const players = [
  { id: "101", name: "AT.A", kills: 9, damage: 2000 },
  { id: "102", name: "AT.B", kills: 5, damage: 900 },
  { id: "103", name: "AT.C", kills: 3, damage: 700 },
  { id: "104", name: "AT.D", kills: 1, damage: 200 },
];

describe("CHAMPION silhouettes", () => {
  it("a team with 1 photo shows the other 3 players as 3 different faceless silhouettes", () => {
    const members: TeamMember[] = [{ name: "AT.A", gameId: "101", photo }];
    const lineup = championLineup(championSquad(members, players));
    expect(lineup).toHaveLength(4);
    expect(lineup[0]).toMatchObject({ name: "AT.A", photo, silhouette: false });
    const stand = lineup.filter((p) => p.silhouette);
    expect(stand.map((p) => p.name)).toEqual(["AT.B", "AT.C", "AT.D"]);
    expect(new Set(stand.map((p) => p.photo)).size).toBe(3);
    expect(stand.every((p) => (CHAMPION_SILHOUETTES as readonly string[]).includes(p.photo))).toBe(true);
  });

  it("a team with no photo gets no silhouettes (the logo stays the hero)", () => {
    expect(championLineup(championSquad([], players))).toHaveLength(0);
  });
});
