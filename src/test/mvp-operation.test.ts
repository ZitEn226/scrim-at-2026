import { describe, expect, it } from "vitest";

import { autoCard, mergeCard, emptyMvpCard } from "@/lib/live-match/board";
import { ffChar, ffPet, ffWeapon, matchChar, matchPet, matchWeapon } from "@/lib/live-match/ff-catalog";
import { playerOp } from "@/lib/live-match/matchstats.server";

import player from "./fixtures/matchstats-player.json";

describe("matchstats Operation → MVP loadout", () => {
  const op = playerOp(player);

  it("reads the active skill, passives, pet and weapons (most damage first, no fists)", () => {
    expect(op.active).toBe("Skyler");
    expect(op.passives).toEqual(["Moco Awaken'Enigma'", "Maro", "Suzy"]);
    expect(op.pet).toBe("Arvon");
    expect(op.weapons.map((w) => w.name)).toEqual(["VSK", "M82B", "RGS50"]);
    expect(op.weapons[0]).toMatchObject({ kills: 1, damage: 1734 });
    expect(op.knockdowns).toBe(6);
    expect(op.survival).toBe(999);
  });

  it("fills the MVP card from the catalog", () => {
    const card = autoCard(op)!;
    expect(ffChar(card.active)?.name).toBe("Skyler");
    expect(card.passives.map((id) => ffChar(id)?.name)).toEqual(["Moco", "Maro", "Suzy"]);
    expect(ffPet(card.pet)?.name).toBe("Long Thần Arvon");
    expect(ffWeapon(card.weapon)?.name).toBe("VSK94");
    expect(ffWeapon(card.weapon2)?.name).toBe("M82B");
  });

  it("keeps what the organiser picked by hand", () => {
    const rpk = matchWeapon("RPK")!.id;
    const merged = mergeCard({ ...emptyMvpCard(), weapon: rpk }, autoCard(op))!;
    expect(merged.weapon).toBe(rpk);
    expect(ffChar(merged.active)?.name).toBe("Skyler");
  });

  it("knows the four added guns and the matchstats name variants", () => {
    expect(matchWeapon("SKORP")?.name).toBe("SKORP");
    expect(matchWeapon("M7")?.name).toBe("M7");
    expect(matchWeapon("RPK")?.name).toBe("RPK");
    expect(matchWeapon("HAWK")?.name).toBe("HAWK");
    expect(matchWeapon("GoldSVD-Y")?.name).toBe("SVD");
    expect(matchWeapon("M4A1-SUM")?.name).toBe("M4A1");
    expect(matchWeapon("Winchester-III")?.name).toBe("Winchester");
    expect(matchWeapon("MAG7")?.name).toBe("MAG-7");
    expect(matchChar("J.Biebs Chip")?.name).toBe("J.Biebs");
    expect(matchChar("Andrew Awaken'the Fierce'")?.name).toBe("Andrew");
    expect(matchPet("Dreki")?.name).toBe("Rồng Dreki");
  });
});
