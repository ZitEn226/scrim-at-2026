import { describe, expect, it } from "vitest";

import { buildNameCodeFile, nameCodeJson, parseQuickPaste } from "@/lib/name-code/name-code";

describe("name code file", () => {
  it("writes ID as a number, the name code, team name as nation and the chosen colour", () => {
    const file = buildNameCodeFile([{ nation: "4T", color: "#ff0000", members: [{ gameId: "2247698105", name: "NhatTuat", codeName: "4T. Nhất Tuất" }] }]);
    expect(file.PlayerNameList).toEqual([{ PlayerID: 2247698105, PlayerNameOverwrite: "4T. Nhất Tuất", PlayerNation: "4T", Color: "#FF0000" }]);
  });

  it("falls back to the member name when no name code is given", () => {
    const file = buildNameCodeFile([{ nation: "SS", color: "#000000", members: [{ gameId: "1465844308", name: "SS.MAGIC" }] }]);
    expect(file.PlayerNameList[0]?.PlayerNameOverwrite).toBe("SS.MAGIC");
  });

  it("skips members without a game ID and duplicate IDs", () => {
    const file = buildNameCodeFile([
      { nation: "A", color: "#000000", members: [{ gameId: "", name: "X" }, { gameId: "12345678", name: "Y" }] },
      { nation: "B", color: "#000000", members: [{ gameId: "12345678", name: "Z" }] },
    ]);
    expect(file.PlayerNameList.map((p) => p.PlayerNameOverwrite)).toEqual(["Y"]);
  });

  it("lists 15 seats with the room region by default", () => {
    const file = buildNameCodeFile([]);
    expect(file.TeamRegionList).toHaveLength(15);
    expect(file.TeamRegionList[14]).toEqual({ TeamID: 15, TeamRegion: "SCRIM AT", Color: "#FFFFFF" });
  });

  it("an invalid colour becomes the default white", () => {
    const file = buildNameCodeFile([{ nation: "A", color: "red", members: [{ gameId: "12345678", name: "Y" }] }]);
    expect(file.PlayerNameList[0]?.Color).toBe("#FFFFFF");
  });

  it("keeps the game's key order and 2-space layout", () => {
    const json = nameCodeJson(buildNameCodeFile([{ nation: "4T", color: "#000000", members: [{ gameId: "2247698105", name: "a", codeName: "4T. Nhất Tuất" }] }], { region: "SCRIM AT", regionColor: "#000000", seats: 1 }));
    expect(json).toBe(
      '{\n  "PlayerNameList": [\n    {\n      "PlayerID": 2247698105,\n      "PlayerNameOverwrite": "4T. Nhất Tuất",\n      "PlayerNation": "4T",\n      "Color": "#000000"\n    }\n  ],\n  "TeamRegionList": [\n    {\n      "TeamID": 1,\n      "TeamRegion": "SCRIM AT",\n      "Color": "#000000"\n    }\n  ]\n}',
    );
  });
});

describe("quick paste", () => {
  it("reads ID-first, name-first, dash and dot forms and keeps the team line", () => {
    const r = parseQuickPaste("SIX SEVEN\n1465844308 SS.MAGIC\nSS.SONKER 412223790\n2804566992-SS.WI\n2141005813.Huy Trần");
    expect(r.team).toBe("SIX SEVEN");
    expect(r.members).toEqual([
      { gameId: "1465844308", codeName: "SS.MAGIC" },
      { gameId: "412223790", codeName: "SS.SONKER" },
      { gameId: "2804566992", codeName: "SS.WI" },
      { gameId: "2141005813", codeName: "Huy Trần" },
    ]);
  });

  it("ignores list numbers in front of a line", () => {
    expect(parseQuickPaste("1. 12345678 AT.MQUAN").members).toEqual([{ gameId: "12345678", codeName: "AT.MQUAN" }]);
  });
});
