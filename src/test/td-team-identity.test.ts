import { describe, expect, it } from "vitest";
import { tdIdMatches, tdTeamResolver, type TdSavedTeam } from "@/lib/scoring/td-team-identity";

const team = (key: string, name: string, ids: string[], boardId: string | null = "b1", slot: string | null = "15H"): TdSavedTeam => ({ key, name, ids, boardId, slot, logoPath: `${key}.webp` });
const registrations = [team("hatk", "HATK", ["1355600317", "3273705622"]), team("spe", "SPE", ["1683162183"]), team("nvs", "NVS", ["18264138702", "7499381175"])];

describe("/td regular-room registered identities", () => {
  it("one registered ID resolves its team and all other registered teams by either member ID", () => {
    const resolve = tdTeamResolver(registrations, "3273705622", "15H");
    expect(resolve({ name: "game H", ids: ["1355600317"] })).toEqual(registrations[0]);
    expect(resolve({ name: "game S", ids: ["1683162183"] })).toEqual(registrations[1]);
    expect(resolve({ name: "game N", ids: ["7499381175"] })?.logoPath).toBe("nvs.webp");
  });
  it("handles Garena's masked last digits including 11-digit game IDs", () => {
    const resolve = tdTeamResolver(registrations, "3273705622", "15H");
    expect(resolve({ name: "unknown", ids: ["13556003**"] })?.name).toBe("HATK");
    expect(resolve({ name: "unknown", ids: ["182641387**"] })?.name).toBe("NVS");
    expect(tdIdMatches("1355600317", "13556003")).toBe(false);
    expect(tdIdMatches("1355600317", "13556003***")).toBe(false);
  });
  it("uses member ID before a conflicting in-game name or tournament profile", () => {
    const resolve = tdTeamResolver([...registrations, team("profile", "OLD", ["1355600317"], null)], "1355600317", "15H");
    expect(resolve({ name: "SPE", ids: ["1355600317"] })?.name).toBe("HATK");
  });
  it("prefers the requester's board when a player registered another team in another slot", () => {
    const resolve = tdTeamResolver([team("other", "OTHER", ["1355600317"], "b2", "10H"), ...registrations], "3273705622", "15H");
    expect(resolve({ name: "game", ids: ["1355600317"] })?.logoPath).toBe("hatk.webp");
  });
  it("does not guess when a masked ID matches two different registered teams", () => {
    const resolve = tdTeamResolver([...registrations, team("collision", "OTHER", ["1355600399"])], "3273705622", "15H");
    expect(resolve({ name: "HATK", ids: ["13556003**"] })).toBeNull();
    expect(resolve({ name: "unregistered", ids: ["9999999999"] })).toBeNull();
  });
  it("preserves existing tournament registrations and unique name fallback", () => {
    const profile = team("profile", "Tournament", ["8888888888"], null);
    const resolve = tdTeamResolver([...registrations, profile], "8888888888", null);
    expect(resolve({ name: "game", ids: ["8888888888"] })).toEqual(profile);
    expect(resolve({ name: "spe", ids: [] })?.logoPath).toBe("spe.webp");
  });
});
describe("/td pasted ID picks its regular-room logo board", () => {
  const today = [team("hatk2", "HATK NEW", ["1355600317", "3273705622"], "b9", null), team("spe2", "SPE NEW", ["1683162183"], "b9", null)];
  const older = [team("hatk1", "HATK OLD", ["1355600317"], "b1", null), team("spe1", "SPE OLD", ["1683162183"], "b2", null)];
  it("uses the newest board holding the pasted ID even when boards have no time slot", () => {
    const resolve = tdTeamResolver([...today, ...older], "3273705622", "15H");
    expect(resolve({ name: "x", ids: ["1683162183"] })?.name).toBe("SPE NEW");
    expect(resolve({ name: "y", ids: ["1355600317"] })?.logoPath).toBe("hatk2.webp");
  });
  it("teams only in older boards still get the newest registration instead of none", () => {
    const resolve = tdTeamResolver([team("a", "AAA", ["5555555555"], "b5", null), team("b", "BBB", ["5555555555"], "b4", null), ...today], "3273705622", "15H");
    expect(resolve({ name: "z", ids: ["5555555555"] })?.name).toBe("AAA");
  });
});
