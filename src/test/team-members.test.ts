import { describe, expect, it } from "vitest";

import { boardViewSchema, buildBoardView, emptyEditorState } from "@/lib/live-match/board";
import { booyahSquad, findMemberName, findMemberPhoto, type TeamMember } from "@/lib/live-match/members";
import { codeRowsError, codeRowsPayload } from "@/lib/live-match/member-codes";
import type { MatchResult } from "@/lib/live-match/standings";
import { memberInputSchema } from "@/lib/live-match/team-sharing";

const photo = (n: number) => `/member-photo/00000000-0000-0000-0000-00000000000${n}/m-00000000-0000-0000-0000-00000000000${n}.png`;
const member = (n: number, gameId = `10${n}`): TeamMember => ({ name: `AT.P${n}`, gameId, photo: photo(n) });
const player = (n: number, kills: number) => ({ id: `10${n}`, name: `INGAME${n}`, team: "AT ESPORTS", kills, damage: kills * 300, assists: 0 });

const match = (players: ReturnType<typeof player>[]): MatchResult => ({
  matchId: "9", startTime: null,
  teams: [{ name: "AT ESPORTS", kills: 12, booyah: 1, placePts: 12, killPts: 12, points: 24, damage: 4321 }, { name: "FX", kills: 3, booyah: 0, placePts: 2, killPts: 3, points: 5, damage: 900 }],
  players: [...players, { id: "999", name: "FX.C", team: "FX", kills: 3, damage: 500, assists: 0 }],
});

describe("team members", () => {
  it("member names allow plain in-game names like AT.MQUAN and reject special characters", () => {
    expect(memberInputSchema.safeParse({ name: "AT.MQUAN", gameId: "123456789", photo: null }).success).toBe(true);
    expect(memberInputSchema.safeParse({ name: "AT★MQUÂN", gameId: "1", photo: null }).success).toBe(false);
    expect(memberInputSchema.safeParse({ name: "AT.MQUAN", gameId: "12a", photo: null }).success).toBe(false);
  });

  it("allows at most 5 members", () => {
    expect(memberInputSchema.array().max(5).safeParse(Array(6).fill({ name: "", gameId: "", photo: null })).success).toBe(false);
  });

  it("finds the MVP's photo by game ID", () => {
    expect(findMemberPhoto({ AT: [member(1), member(2)] }, { id: "102", name: "SOMEONE" })).toBe(photo(2));
    expect(findMemberPhoto({ AT: [member(1)] }, { id: "555", name: "AT.P1" })).toBeNull();
  });

  it("squad shows every uploaded member with a photo who played, top killer first, max 4", () => {
    const four = [member(1), member(2), member(3), member(4)];
    expect(booyahSquad(four, [player(1, 2), player(2, 5), player(3, 1), player(4, 4)]).map((s) => s.name)).toEqual(["AT.P2", "AT.P4", "AT.P1", "AT.P3"]);
    expect(booyahSquad(four, [player(1, 2), player(2, 5), player(3, 1)]).map((s) => s.name)).toEqual(["AT.P2", "AT.P1", "AT.P3"]);
    expect(booyahSquad(four.slice(0, 1), [player(1, 2), player(2, 5)]).map((s) => s.name)).toEqual(["AT.P1"]);
    expect(booyahSquad([], [player(1, 2)])).toEqual([]);
  });

  it("registered logo, short name and member photos attach by member game IDs even when the in-game team name differs", () => {
    const s = {
      ...emptyEditorState(),
      results: Array(4).fill(match([player(1, 2), player(2, 6), player(3, 1), player(4, 3)])),
      roster: ["AT"],
      names: { AT: "AT" },
      logos: { AT: "data:image/png;base64,LOGO" },
      members: { AT: [member(1), member(2), member(3), member(4)] },
    };
    const view = buildBoardView(s);
    expect(view.logos["AT ESPORTS"]).toBe("data:image/png;base64,LOGO");
    expect(view.match?.booyah?.name).toBe("AT");
    expect(view.match?.booyah?.squad).toHaveLength(4);
    expect(view.match?.mvpCard?.photo).toBe(photo(2));
    expect(view.match?.mvp?.player).toBe("AT.P2");
    expect(view.mvp.player).toBe("AT.P2");
  });

  it("board uses member photos for the match MVP and builds the BOOYAH squad", () => {
    const s = { ...emptyEditorState(), results: Array(4).fill(match([player(1, 2), player(2, 6), player(3, 1), player(4, 3)])), members: { "AT ESPORTS": [member(1), member(2), member(3), member(4)] } };
    const view = buildBoardView(s);
    expect(view.match?.mvp?.player).toBe("AT.P2");
    expect(view.match?.mvpCard?.photo).toBe(photo(2));
    expect(view.mvpPhoto).toBe(photo(2));
    expect(view.match?.booyah?.squad).toHaveLength(4);
    expect(view.match?.booyah?.damage).toBe(4321);
    expect(boardViewSchema.safeParse(view).success).toBe(true);
  });

  it("a photo picked by hand still wins over the member photo", () => {
    const s = { ...emptyEditorState(), mvpPhoto: "data:image/png;base64,AAAA", results: Array(4).fill(match([player(1, 2), player(2, 6)])), members: { "AT ESPORTS": [member(2)] } };
    expect(buildBoardView(s).mvpPhoto).toBe("data:image/png;base64,AAAA");
  });

  it("MVP and BOOYAH show the member's name code when they set one", () => {
    const coded: TeamMember = { ...member(1), codeName: "AT. Minh Quân" };
    expect(findMemberName({ AT: [coded] }, { id: "101", name: "INGAME1" })).toBe("AT. Minh Quân");
    expect(findMemberName({ AT: [member(2)] }, { id: "102", name: "INGAME2" })).toBe("AT.P2");
    expect(booyahSquad([coded, member(2)], [player(1, 3), player(2, 1)]).map((s) => s.name)).toEqual(["AT. Minh Quân", "AT.P2"]);
  });

  it("registration rows: a filled row needs a 6–20 digit game ID and a name code; empty rows are skipped", () => {
    expect(codeRowsError([{ gameId: "", codeName: "" }, { gameId: "12345678", codeName: "AT. Minh Quân" }])).toBeNull();
    expect(codeRowsError([{ gameId: "12345678", codeName: "" }])).not.toBeNull();
    expect(codeRowsError([{ gameId: "", codeName: "AT.MQUAN" }])).not.toBeNull();
    expect(codeRowsError([{ gameId: "12345678", codeName: "A" }, { gameId: "12345678", codeName: "B" }])).not.toBeNull();
    expect(codeRowsPayload([{ gameId: "12345678", codeName: "AT. Minh Quân" }, { gameId: "", codeName: "" }])).toEqual([{ name: "AT.MinhQuan", gameId: "12345678", photo: null, codeName: "AT. Minh Quân" }]);
  });
});
