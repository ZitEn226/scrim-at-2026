import { describe, expect, it } from "vitest";
import { mergeWorkspace } from "@/lib/admin/workspace-merge";

describe("shared admins keep unrelated edits", () => {
  it("keeps match 1 entered by A and match 2 entered by B", () => {
    expect(mergeWorkspace({ matchIds: ["", "", "", ""] }, { matchIds: ["123456", "", "", ""] }, { matchIds: ["", "654321", "", ""] })).toEqual({ matchIds: ["123456", "654321", "", ""] });
  });
  it("keeps the remote team name when only the local date changed", () => {
    expect(mergeWorkspace({ date: "19/11", name: "AT" }, { date: "20/11", name: "AT" }, { date: "19/11", name: "AT ESPORTS" })).toEqual({ date: "20/11", name: "AT ESPORTS" });
  });
  it("the latest save wins for the exact same edited field", () => {
    expect(mergeWorkspace({ color: "#000000" }, { color: "#FF0000" }, { color: "#FFFFFF" })).toEqual({ color: "#FF0000" });
  });
});