import { describe, expect, it } from "vitest";

import { GAME_UI, HUD_LAYOUT, ROOM_CUES, ROOM_SCRIPT, evalActor, gameScript, introLength, overlaps } from "@/lib/live/mascot-motion";

describe("in-game overlay sits where the old boards were, clear of the game's own HUD", () => {
  it("room panel sits under the minimap, above the observed-player card (old time-slot board spot)", () => {
    const r = HUD_LAYOUT.room;
    expect(r.y).toBeGreaterThanOrEqual(GAME_UI.minimap.y + GAME_UI.minimap.h);
    expect(r.y + r.h).toBeLessThanOrEqual(GAME_UI.playerCard.y);
    expect(r.x).toBeLessThan(40);
  });
  it("GAME panel sits in the bottom-right corner (old GAME board spot)", () => {
    const g = HUD_LAYOUT.game;
    expect(g.x + g.w).toBeGreaterThan(1880);
    expect(g.y + g.h).toBeGreaterThan(1060);
    expect(g.y + g.h).toBeLessThanOrEqual(1080);
  });
  it("neither panel covers any Free Fire HUD area", () => {
    for (const ui of Object.values(GAME_UI)) {
      expect(overlaps(HUD_LAYOUT.room, ui)).toBe(false);
      expect(overlaps(HUD_LAYOUT.game, ui)).toBe(false);
    }
  });
  it("resting mascots stay clear of the game HUD", () => {
    const t = introLength(ROOM_SCRIPT) + 30;
    for (let dt = 0; dt < 30; dt += 0.5) {
      const f = evalActor(ROOM_SCRIPT, t + dt);
      const box = { x: f.x - 70, y: HUD_LAYOUT.roomGround - HUD_LAYOUT.roomMascotH - f.y, w: 140, h: HUD_LAYOUT.roomMascotH };
      expect(overlaps(box, GAME_UI.playerCard)).toBe(false);
      expect(overlaps(box, GAME_UI.minimap)).toBe(false);
    }
  });
});

describe("mascot motion", () => {
  it("is a pure function of time", () => {
    expect(evalActor(ROOM_SCRIPT, 3.21)).toEqual(evalActor(ROOM_SCRIPT, 3.21));
  });
  it("runs in from the right, then lives beside the room panel", () => {
    expect(evalActor(ROOM_SCRIPT, 0).x).toBeGreaterThan(780);
    expect(evalActor(ROOM_SCRIPT, 0).pose).toBe("run");
    const rest = evalActor(ROOM_SCRIPT, introLength(ROOM_SCRIPT) + 1);
    expect(rest.x).toBeGreaterThan(HUD_LAYOUT.room.x + HUD_LAYOUT.room.w);
  });
  it("pulls the room panel open after the logo lands", () => {
    expect(ROOM_CUES.logoLand).toBeLessThanOrEqual(ROOM_CUES.pullStart);
    expect(evalActor(ROOM_SCRIPT, (ROOM_CUES.pullStart + ROOM_CUES.pullEnd) / 2).pose).toBe("pull");
  });
  it("turns in 3D (rotateY) when changing direction", () => {
    expect(evalActor(ROOM_SCRIPT, 0.5).turn).toBeCloseTo(180, 0);
  });
  it("each match gets its own GAME-panel entrance and the panel ends in place", () => {
    const first = [1, 2, 3, 4].map((m) => evalActor(gameScript(m).script, 0.3).pose);
    expect(new Set(first).size).toBeGreaterThanOrEqual(3);
    for (const m of [1, 2, 3, 4]) {
      expect(gameScript(m).panel(6)).toEqual({ dx: 0, dy: 0 });
      expect(Math.abs(gameScript(m).panel(0.05).dx) + Math.abs(gameScript(m).panel(0.05).dy)).toBeGreaterThan(100);
    }
  });
});

import { LIVE_TABLE, LIVE_TABLE_EVERY, LIVE_TABLE_SHOW, killGains, liveTableLocal, liveTally, rankMoves } from "@/lib/live/live-tally";
import { POSTER_BOARD, POSTER_EVERY, POSTER_RUN, POSTER_SCRIPT, posterBoardX, posterLocal } from "@/lib/live/poster-cart";

describe("event poster cart (bottom-left)", () => {
  it("first comes out 3 minutes after the intro, then every 3 minutes", () => {
    expect(posterLocal(0)).toBeNull();
    expect(posterLocal(179)).toBeNull();
    expect(posterLocal(180)).toBe(0);
    expect(posterLocal(360 + 5)).toBe(5);
    expect(posterLocal(180 + POSTER_RUN + 1)).toBeNull();
  });
  it("is pushed in from the left, stays about 20 s with the mascot leaning, then pushed back out", () => {
    expect(posterBoardX(0)).toBeLessThan(-POSTER_BOARD.w);
    expect(posterBoardX(5)).toBe(POSTER_BOARD.x);
    expect(evalActor(POSTER_SCRIPT, 0.5).pose).toBe("push");
    expect(evalActor(POSTER_SCRIPT, 10).pose).toBe("lean");
    expect(evalActor(POSTER_SCRIPT, 10).x).toBeGreaterThan(POSTER_BOARD.x + POSTER_BOARD.w);
    expect(posterBoardX(POSTER_RUN - 0.01)).toBeLessThan(-POSTER_BOARD.w);
    expect(POSTER_RUN).toBeGreaterThan(20);
    expect(POSTER_RUN).toBeLessThan(POSTER_EVERY);
  });
  it("sits in the bottom-left corner", () => {
    expect(POSTER_BOARD.x).toBeLessThan(200);
    expect(POSTER_BOARD.y + POSTER_BOARD.h).toBeLessThanOrEqual(1080);
    expect(POSTER_BOARD.y).toBeGreaterThan(700);
  });
});

describe("in-game live standings (right)", () => {
  it("slides out 5 minutes after the intro for exactly 30 s, every 5 minutes", () => {
    expect(liveTableLocal(299)).toBeNull();
    expect(liveTableLocal(300)).toBe(0);
    expect(liveTableLocal(329.9)).toBeCloseTo(29.9);
    expect(liveTableLocal(330)).toBeNull();
    expect(liveTableLocal(601)).toBe(1);
  });
  it("never covers the GAME panel or the timer/kill feed", () => {
    expect(overlaps(LIVE_TABLE, HUD_LAYOUT.game)).toBe(false);
    expect(overlaps(LIVE_TABLE, GAME_UI.topRight)).toBe(false);
    expect(LIVE_TABLE.x + LIVE_TABLE.w).toBeLessThanOrEqual(1920);
  });
  it("adds the match being played to the earlier totals and lists at most 15 teams", () => {
    const teams = Array.from({ length: 18 }, (_, i) => ({ key: `T${i}`, name: `T${i}` }));
    const view = { teams, rows: [{ key: "T1", name: "T1", booyah: 0, kills: 3, killPts: 3, placePts: 5, points: 8, move: null }], match: null };
    const rows = liveTally(view, { matchId: "9", teams: [{ name: "t2", kills: 6, points: 18 }] });
    expect(rows).toHaveLength(15);
    expect(rows[0]).toMatchObject({ key: "T2", points: 18, liveKills: 6, eliminated: false });
    expect(rows[1]).toMatchObject({ key: "T1", points: 8 });
  });
  it("keeps the highest-scoring team first and marks an eliminated team without losing its kills", () => {
    const view = { teams: [], rows: [{ key: "A", name: "A", booyah: 0, kills: 2, killPts: 2, placePts: 0, points: 2, move: null }], match: null };
    const rows = liveTally(view, { matchId: "9", teams: [{ name: "A", kills: 3, points: 3, eliminated: true }, { name: "B", kills: 1, points: 20, eliminated: false }] });
    expect(rows[0]).toMatchObject({ key: "B", points: 20, eliminated: false });
    expect(rows[1]).toMatchObject({ key: "A", kills: 5, liveKills: 3, eliminated: true });
  });
  it("does not count the latest board match twice but still applies its elimination state", () => {
    const view = { teams: [], rows: [{ key: "A", name: "A", booyah: 0, kills: 5, killPts: 5, placePts: 12, points: 17, move: null }], match: { matchId: "9" } as never };
    expect(liveTally(view, { matchId: "9", teams: [{ name: "A", kills: 5, points: 17, eliminated: true }] })[0]).toMatchObject({ points: 17, kills: 5, liveKills: 0, eliminated: true });
  });
});

describe("live standings timing and rank moves", () => {
  it("stays out 30 seconds and checks for fresh match data every 0.1 seconds", async () => {
    const { LIVE_TABLE_POLL_MS } = await import("@/lib/live/live-tally");
    expect(LIVE_TABLE_EVERY).toBe(300);
    expect(LIVE_TABLE_SHOW).toBe(30);
    expect(LIVE_TABLE_POLL_MS).toBe(100);
  });
  it("flashes exactly the new kills, including a single +1 kill", () => {
    expect(killGains({ A: 2, B: 4 }, [{ key: "A", kills: 3 }, { key: "B", kills: 7 }, { key: "NEW", kills: 5 }])).toEqual({ A: 1, B: 3 });
    expect(killGains({ A: 3 }, [{ key: "A", kills: 3 }])).toEqual({});
  });
  it("reports which teams moved up or down between refreshes", () => {
    expect(rankMoves(["A", "B", "C"], ["B", "A", "C"])).toEqual({ B: 1, A: -1, C: 0 });
    expect(rankMoves(["A"], ["N", "A"])).toEqual({ N: 0, A: -1 });
  });
});
