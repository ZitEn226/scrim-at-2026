import { describe, expect, it } from "vitest";
import { hashTeamPassword, loginBase, nextLoginName, normalizeLoginName, teamPasswordSchema, verifyTeamPassword } from "@/lib/live-match/team-password";

describe("team login names", () => {
  it("team AT gets login name AT", () => {
    expect(nextLoginName(loginBase("AT"), [])).toBe("AT");
  });
  it("further teams also named AT get AT1, AT2, AT3", () => {
    const taken: string[] = [];
    for (let i = 0; i < 4; i++) taken.push(nextLoginName(loginBase("AT"), taken));
    expect(taken).toEqual(["AT", "AT1", "AT2", "AT3"]);
  });
  it("a freed number is reused before going higher", () => {
    expect(nextLoginName("AT", ["AT", "AT2"])).toBe("AT1");
  });
  it("accents, spaces and symbols are dropped from the login name", () => {
    expect(loginBase("Đội Ánh Trăng")).toBe("DOIANHTRANG");
    expect(loginBase("AT.Esports")).toBe("ATESPORTS");
    expect(loginBase("★★★")).toBe("TEAM");
  });
  it("members can type the login name in any case", () => {
    expect(normalizeLoginName(" at1 ")).toBe("AT1");
  });
});

describe("team password", () => {
  it("is optional but needs at least 6 characters when set", () => {
    expect(teamPasswordSchema.safeParse("12345").success).toBe(false);
    expect(teamPasswordSchema.safeParse("123456").success).toBe(true);
  });
  it("only the right password opens the team", async () => {
    const stored = await hashTeamPassword("matkhau123");
    expect(stored).not.toContain("matkhau123");
    expect(await verifyTeamPassword("matkhau123", stored)).toBe(true);
    expect(await verifyTeamPassword("matkhau124", stored)).toBe(false);
    expect(await verifyTeamPassword("matkhau123", null)).toBe(false);
  });
});
