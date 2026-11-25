import { describe, expect, it } from "vitest";

import { championOf, emptyScoreboard, findLogo, sortTeams, type TeamRow } from "@/lib/scoreboard-types";

const row = (name: string, points: number, booyah = 0, kills = 0, logo: string | null = null): TeamRow => ({
  id: name,
  name,
  points,
  booyah,
  kills,
  logo,
});

describe("scoreboard rules", () => {
  it("ranks teams by points, highest first", () => {
    const sorted = sortTeams([row("HB", 91), row("PQ", 116), row("LKE", 107)]);
    expect(sorted.map((t) => t.name)).toEqual(["PQ", "LKE", "HB"]);
  });

  it("breaks equal points by booyah, then kills", () => {
    const sorted = sortTeams([row("A", 40, 0, 30), row("B", 40, 1, 10), row("C", 40, 0, 35)]);
    expect(sorted.map((t) => t.name)).toEqual(["B", "C", "A"]);
  });

  it("reuses a team's logo for match winners regardless of case", () => {
    expect(findLogo([row("PQ", 1, 0, 0, "logo-pq")], " pq ")).toBe("logo-pq");
    expect(findLogo([row("PQ", 1)], "LKE")).toBeNull();
  });

  it("TOP 1 panel shows the team on row 01", () => {
    expect(championOf([row("LKE", 107), row("PQ", 116)])?.name).toBe("LKE");
    expect(championOf([])).toBeNull();
  });

  it("new boards start on the MVP template", () => {
    expect(emptyScoreboard().template).toBe("mvp");
  });
});
