import { describe, expect, it } from "vitest";

import { SCENE_HOLD, opensWithFrame, sceneOrder } from "@/components/live/LiveBoard";
import { buildBoardView, emptyEditorState } from "@/lib/live-match/board";
import { GAME_WIN, STAGE, easeInOutCubic, holePath, pickGameItem, windowOnCanvas, writableTransform, type ObsItem } from "@/lib/live/booyah-frame";
import type { MatchResult } from "@/lib/live-match/standings";

const team = (name: string, kills: number, points: number, booyah = 0) => ({ name, kills, booyah, placePts: points - kills, killPts: kills, points, damage: kills * 100 });
const game1: MatchResult = { matchId: "1", startTime: null, teams: [team("AT", 10, 22, 1), team("FX", 8, 14)], players: [] };

describe("BOOYAH frame opening", () => {
  it("opens the board after match 1 on the BOOYAH frame, without the stinger", () => {
    const view = buildBoardView({ ...emptyEditorState(), results: [game1, null, null, null] });
    expect(sceneOrder(view)[0]).toBe("booyah");
    expect(opensWithFrame("booyah", true)).toBe(true);
    expect(opensWithFrame("booyah", false)).toBe(false);
    expect(opensWithFrame("total", true)).toBe(false);
  });

  it("stays on screen 12 seconds", () => {
    expect(SCENE_HOLD.booyah).toBe(12);
  });
});

describe("game window", () => {
  it("is a 16:9 window inside the stage, right of the left column", () => {
    expect(GAME_WIN.w / GAME_WIN.h).toBeCloseTo(16 / 9, 2);
    expect(GAME_WIN.x).toBeGreaterThanOrEqual(660);
    expect(GAME_WIN.x + GAME_WIN.w).toBeLessThanOrEqual(STAGE.w - 40);
    expect(GAME_WIN.y + GAME_WIN.h).toBeLessThan(STAGE.h - 200);
  });

  it("maps to OBS canvases of other sizes", () => {
    expect(windowOnCanvas(GAME_WIN, 1280, 720)).toEqual({ x: 700 * (2 / 3), y: 92 * (2 / 3), w: 1164 * (2 / 3), h: 655 * (2 / 3) });
  });

  it("animates the hole with the same path commands from full stage to window", () => {
    const strip = (p: string) => p.replace(/[\d.]+/g, "n");
    expect(strip(holePath(STAGE))).toBe(strip(holePath(GAME_WIN)));
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
  });
});

describe("OBS game source", () => {
  const item = (id: number, name: string, kind: string | null, w: number, h: number, extra: Partial<ObsItem> = {}): ObsItem => ({ sceneItemId: id, sourceName: name, inputKind: kind, sceneItemEnabled: true, isGroup: false, sceneItemTransform: { width: w, height: h }, ...extra });

  it("picks the biggest visible capture source, never the overlay or an image", () => {
    const items = [item(1, "Nền", "image_source", 1920, 1080), item(2, "Game", "game_capture", 1920, 1080), item(3, "Cam", "dshow_input", 400, 225), item(4, "Bảng", "browser_source", 1920, 1080)];
    expect(pickGameItem(items)?.sceneItemId).toBe(2);
  });

  it("skips hidden sources and follows a named source", () => {
    const items = [item(2, "Game", "game_capture", 1920, 1080, { sceneItemEnabled: false }), item(3, "Phone", "window_capture", 1600, 900), item(5, "Cam", "dshow_input", 400, 225)];
    expect(pickGameItem(items)?.sceneItemId).toBe(3);
    expect(pickGameItem(items, "cam")?.sceneItemId).toBe(5);
  });

  it("finds nothing when the scene has no capture source", () => {
    expect(pickGameItem([item(1, "Nền", "image_source", 1920, 1080)])).toBeNull();
  });

  it("restores only fields OBS accepts back", () => {
    const t = writableTransform({ positionX: 0, positionY: 0, scaleX: 1, scaleY: 1, width: 1920, height: 1080, sourceWidth: 1920, boundsType: "OBS_BOUNDS_NONE", boundsWidth: 0, boundsHeight: 0, alignment: 5, cropLeft: 0 });
    expect(t).toEqual({ positionX: 0, positionY: 0, scaleX: 1, scaleY: 1, boundsType: "OBS_BOUNDS_NONE", alignment: 5, cropLeft: 0 });
  });
});

describe("BOOYAH frame finds the game without a capture source", () => {
  const it2 = (id: number, name: string, kind: string | null, w: number, h: number): ObsItem => ({ sceneItemId: id, sourceName: name, inputKind: kind, sceneItemEnabled: true, isGroup: false, sceneItemTransform: { width: w, height: h } } as unknown as ObsItem);
  it("uses the biggest video/nested-scene source, never a picture", () => {
    expect(pickGameItem([it2(1, "Nền", "image_source", 1920, 1080), it2(2, "Game", null, 1920, 1080), it2(3, "Clip", "ffmpeg_source", 640, 360)])?.sceneItemId).toBe(2);
  });
});
