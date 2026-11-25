import { describe, expect, it } from "vitest";
import { ROOM_AVATARS, avatarHead, buildRoomRows } from "@/lib/live-match/room-table";

const entry = (i: number) => ({ id: `t${i}`, gameName: `LONG ${i}`, displayName: `S${i}`, joinedAt: `2026-11-16T10:${String(i).padStart(2, "0")}:00Z` });

describe("room table", () => {
  it("uses the organiser's avatar order for slots 01-15", () => {
    expect(ROOM_AVATARS.map((a) => a.name)).toEqual([
      "Andrew", "Kelly", "Olivia", "Ford", "Nikita", "Misha", "Maxim", "Kla", "Paloma", "Miguel", "Caroline", "Antonio", "Ngộ Không", "Moco", "Hayato",
    ]);
  });

  it("every avatar has a portrait", () => {
    for (const a of ROOM_AVATARS) expect(avatarHead(a.charId)).toMatch(/^\/__l5e\/assets-v1\//);
  });

  it("orders teams by join time and gives the 16th team no avatar", () => {
    const rows = buildRoomRows([entry(3), entry(1), entry(2), ...Array.from({ length: 13 }, (_, i) => entry(i + 4))]);
    expect(rows[0]).toMatchObject({ no: 1, id: "t1", avatar: { name: "Andrew" } });
    expect(rows[2]).toMatchObject({ no: 3, id: "t3", avatar: { name: "Olivia" } });
    expect(rows[14]?.avatar?.name).toBe("Hayato");
    expect(rows[15]).toMatchObject({ no: 16, avatar: null });
  });

  it("falls back to the long name when the short name is empty", () => {
    expect(buildRoomRows([{ ...entry(1), displayName: "" }])[0]?.displayName).toBe("LONG 1");
  });
});

describe("admin room order", () => {
  it("puts admin-arranged teams first in their chosen order, then the rest by join time", () => {
    const rows = buildRoomRows([
      { ...entry(1), order: 2 },
      { ...entry(2), order: 1 },
      entry(3),
      { ...entry(0), order: null },
    ]);
    expect(rows.map((r) => r.id)).toEqual(["t2", "t1", "t0", "t3"]);
    expect(rows[0]?.avatar?.name).toBe("Andrew");
    expect(rows[1]?.avatar?.name).toBe("Kelly");
  });
});

describe("room logo ZIP names", () => {
  it("each seat's file is named by that avatar's code", async () => {
    const { roomLogoFileName } = await import("@/lib/live-match/room-logos");
    expect(ROOM_AVATARS.map((a) => a.code)).toEqual([
      "902000006", "902000007", "902000008", "902000009", "902000010", "902000012", "902000030", "902000062",
      "902000080", "902000081", "902000096", "902000102", "902000110", "902000119", "902000130",
    ]);
    expect(roomLogoFileName(1)).toBe("902000006.png");
    expect(roomLogoFileName(13)).toBe("902000110.png");
    expect(roomLogoFileName(16)).toBeNull();
  });

  it("builds a readable ZIP", async () => {
    const { zipBytes } = await import("@/lib/zip");
    const bytes = zipBytes([{ name: "902000006.png", data: new Uint8Array([1, 2, 3]) }]);
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(new TextDecoder().decode(bytes.slice(30, 43))).toBe("902000006.png");
  });
});
