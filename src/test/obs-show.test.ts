import { describe, expect, it } from "vitest";

import { INTRO_TOTAL } from "@/lib/live/intro-timeline";
import { autoIntroAt, commandScene, countdownSeconds, sceneOnOpen } from "@/lib/live/show-director";
import { FRAME_HOLE, FRAME_WINDOW, logoPlacement } from "@/lib/live-match/room-logos";

describe("all-in-one OBS link: web buttons switch the scene", () => {
  it("'Phát màn chờ' switches to the waiting screen", () => {
    expect(commandScene({ show: "wait" })).toBe("wait");
  });
  it("'Phát intro' switches to the intro", () => {
    expect(commandScene({ intro: 2 })).toBe("intro");
  });
  it("'Chuyển cảnh' (replay) switches to the board", () => {
    expect(commandScene({ replay: true })).toBe("board");
  });
  it("'Ẩn lớp phủ' hides everything", () => {
    expect(commandScene({ show: "off" })).toBe("off");
  });
  it("other edits (data, stopping the countdown) do not switch", () => {
    expect(commandScene({})).toBeNull();
  });
});

describe("all-in-one OBS link when OBS reopens it", () => {
  const now = 10_000_000;
  it("shows the board when nothing was commanded", () => {
    expect(sceneOnOpen(null, null, now)).toBe("board");
  });
  it("keeps the waiting screen", () => {
    expect(sceneOnOpen("wait", now - 600_000, now)).toBe("wait");
  });
  it("plays an intro only while it would still run, then shows the game", () => {
    expect(sceneOnOpen("intro", now - 5_000, now)).toBe("intro");
    expect(sceneOnOpen("intro", now - INTRO_TOTAL * 1000 - 1, now)).toBe("off");
    // "phát bảng điểm live" lasts 30 s; reopening later shows the game
    expect(sceneOnOpen("live", now - 5_000, now)).toBe("live");
    expect(sceneOnOpen("live", now - 29_000, now)).toBe("live");
    expect(sceneOnOpen("live", now - 31_000, now)).toBe("off");
  });
});

describe("custom countdown", () => {
  it("adds minutes and seconds", () => {
    expect(countdownSeconds(4, 30)).toBe(270);
  });
  it("is at least 1 second and at most 60 minutes", () => {
    expect(countdownSeconds(0, 0)).toBe(1);
    expect(countdownSeconds(90, 0)).toBe(3600);
  });
  it("ignores empty or negative fields", () => {
    expect(countdownSeconds(Number(""), 45)).toBe(45);
    expect(countdownSeconds(-3, 20)).toBe(20);
  });
});

describe("waiting screen hands over to the intro", () => {
  it("1.5 s after the countdown reaches 0 when 'tự phát intro' is on", () => {
    expect(autoIntroAt({ autoIntro: true, endsAt: 50_000, nextMatch: 2 })).toBe(51_500);
  });
  it("not when it is off or all 4 matches are played", () => {
    expect(autoIntroAt({ autoIntro: false, endsAt: 50_000, nextMatch: 2 })).toBeNull();
    expect(autoIntroAt({ autoIntro: true, endsAt: 50_000, nextMatch: null })).toBeNull();
  });
});

describe("room logo fits the ring frame", () => {
  const k = FRAME_WINDOW.rx / FRAME_WINDOW.ry;
  const inEllipse = (x: number, y: number) => ((x - FRAME_WINDOW.cx) / FRAME_WINDOW.rx) ** 2 + ((y - FRAME_WINDOW.cy) / FRAME_WINDOW.ry) ** 2;

  it("a round transparent logo fills the ring from side to side", () => {
    // circle of radius 300: farthest pixel is straight left/right of the centre
    const p = logoPlacement({ width: 600, height: 600 }, { x: 0, y: 0, w: 600, h: 600, solid: false, reach: 300 });
    expect(p.dw).toBeCloseTo(FRAME_WINDOW.rx * 2);
    expect(p.dx + p.dw / 2).toBeCloseTo(FRAME_WINDOW.cx);
    expect(p.dy + p.dh / 2).toBeCloseTo(FRAME_WINDOW.cy);
  });
  it("a square transparent logo's corners touch the ring, never cross it", () => {
    const reach = Math.hypot(200, 200 * k);
    const p = logoPlacement({ width: 400, height: 400 }, { x: 0, y: 0, w: 400, h: 400, solid: false, reach });
    expect(inEllipse(p.dx + p.dw, p.dy + p.dh)).toBeCloseTo(1);
  });
  it("transparent padding around a logo does not make it smaller", () => {
    const a = logoPlacement({ width: 500, height: 500 }, { x: 0, y: 0, w: 500, h: 500, solid: false, reach: 250 });
    const b = logoPlacement({ width: 1000, height: 1000 }, { x: 250, y: 250, w: 500, h: 500, solid: false, reach: 250 });
    expect(b.dw).toBeCloseTo(a.dw);
  });
  it("a logo with a solid background covers the whole hole", () => {
    const p = logoPlacement({ width: 600, height: 600 }, { x: 0, y: 0, w: 600, h: 600, solid: true, reach: 0 });
    expect(p.dw).toBeCloseTo(FRAME_HOLE.rx * 2);
    expect(p.dh).toBeGreaterThanOrEqual(FRAME_HOLE.ry * 2);
  });
});

describe("'Phát trọn bộ' runs every step with one web button", () => {
  it("lists the 8 steps in order", async () => {
    const { CHAIN_STEPS } = await import("@/lib/live/show-director");
    expect([...CHAIN_STEPS]).toEqual(["BOOYAH", "MVP trận", "Bảng trận", "Bảng tổng", "Top 5 MVP", "Màn chờ", "Intro", "Hiện game"]);
  });
  it("goes on to the waiting screen after the board, even after the last match", async () => {
    const { afterBoard, chainIntroMatch } = await import("@/lib/live/show-director");
    expect(afterBoard(true)).toBe("wait");
    expect(afterBoard(false)).toBe("off");
    expect(chainIntroMatch(3)).toBe(3);
    expect(chainIntroMatch(null)).toBe(4);
  });
  it("puts OBS on the overlay scene for overlays and back on the game scene when hidden", async () => {
    const { obsSceneFor } = await import("@/lib/live/show-director");
    expect(obsSceneFor("board")).toBe("show");
    expect(obsSceneFor("wait")).toBe("show");
    expect(obsSceneFor("intro")).toBe("show");
    expect(obsSceneFor("off")).toBe("game");
  });
  it("counts the waiting time from the end of the board sequence", async () => {
    const { chainCountdown } = await import("@/lib/live/show-director");
    expect(chainCountdown(94, 180)).toBe(274);
  });
});
