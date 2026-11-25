import { describe, expect, it } from "vitest";
import { canEditTeam, hashTeamKey, mergeSharedTeams, teamsForSlot, teamDetailsSchema } from "@/lib/live-match/team-sharing";
import { emptyEditorState as resetScoreboard } from "@/lib/live-match/board";
import { buildBoardView, emptyEditorState } from "@/lib/live-match/board";

describe("team-only invite rules", () => {
  it("a new scoreboard clears names, logos, roster, results and MVP photos", () => {
    const old = emptyEditorState();
    old.logos['FX'] = "data:image/png;base64,AAA"; old.names['FX'] = "FX"; old.roster = ['FX']; old.mvpPhoto = "photo";
    const fresh = resetScoreboard();
    expect(fresh.logos).toEqual({}); expect(fresh.names).toEqual({}); expect(fresh.roster).toEqual([]);
    expect(fresh.results).toEqual([null, null, null, null]); expect(fresh.mvpPhoto).toBeNull();
    expect(old.logos['FX']).toBe("data:image/png;base64,AAA");
  });
  it("only teams that joined the selected custom time appear", () => {
    const profiles = [{ name: "A", slots: ['13H'] }, { name: "B", slots: ['20H', '22H'] }];
    expect(teamsForSlot(profiles, '13H').map((p) => p.name)).toEqual(['A']);
    expect(teamsForSlot(profiles, '20H').map((p) => p.name)).toEqual(['B']);
    expect(teamsForSlot(profiles, null).map((p) => p.name)).toEqual(['A', 'B']);
  });
  it("a team's link cannot edit another team", async () => {
    const keyA = "a".repeat(48), keyB = "b".repeat(48);
    const rowB = { token_hash: await hashTeamKey(keyB), revoked: false };
    expect(await canEditTeam(rowB, keyA)).toBe(false);
    expect(await canEditTeam(rowB, keyB)).toBe(true);
  });
  it("knowing an existing team's name or the common collection id does not grant edit rights", async () => {
    const privateKey = "c".repeat(48);
    const row = { token_hash: await hashTeamKey(privateKey), revoked: false };
    expect(await canEditTeam(row, "FX")).toBe(false);
    expect(await canEditTeam(row, "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa")).toBe(false);
  });
  it("revoking a link prevents edits", async () => {
    const key = "a".repeat(48);
    expect(await canEditTeam({ token_hash: await hashTeamKey(key), revoked: true }, key)).toBe(false);
  });
  it("restoring a team re-enables its original private key but not someone else's", async () => {
    const key = "d".repeat(48);
    const row = { token_hash: await hashTeamKey(key), revoked: true };
    expect(await canEditTeam(row, key)).toBe(false);
    row.revoked = false;
    expect(await canEditTeam(row, key)).toBe(true);
    expect(await canEditTeam(row, "e".repeat(48))).toBe(false);
  });
  it("team name and logo edits flow into scoreboard without changing match results", () => {
    const original = emptyEditorState();
    original.results[0] = { matchId: "123456", startTime: null, teams: [{ name: "FX", kills: 5, booyah: 1, placePts: 12, killPts: 5, points: 17, damage: 0 }], players: [] };
    const shared = { id: "1", game_name: "FX", display_name: "Fire Xtreme", logo: "data:image/webp;base64,AAA", updated_at: "2026-11-16", revoked: false };
    const updated = mergeSharedTeams(original, [shared]);
    expect(updated.results).toBe(original.results);
    expect(buildBoardView(updated).rows[0]).toMatchObject({ name: "Fire Xtreme", points: 17 });
    expect(buildBoardView(updated).logos['FX']).toBe(shared.logo);
    const edited = mergeSharedTeams(updated, [{ ...shared, display_name: "FX Esports", logo: null }]);
    expect(buildBoardView(edited).rows[0]?.name).toBe("FX Esports");
    expect(edited.logos['FX']).toBeUndefined();
  });
  it("invalid image and injected match fields cannot be accepted as team edits", () => {
    expect(teamDetailsSchema.safeParse({ displayName: "FX", logo: "data:image/svg+xml;base64,AAA" }).success).toBe(false);
    expect(teamDetailsSchema.parse({ displayName: "FX", logo: null, points: 999 })).not.toHaveProperty("points");
  });
});