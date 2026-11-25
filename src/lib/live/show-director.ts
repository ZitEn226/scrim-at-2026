import { INTRO_TOTAL } from "./intro-timeline";
import { LIVE_TABLE_SHOW } from "./live-tally";

/**
 * The all-in-one OBS link (`/obs-show/$boardId`) shows one scene at a time, chosen from the web
 * editor: the live board, the waiting screen, a map intro, the in-game live standings panel on its
 * own ("live", LIVE_TABLE_SHOW seconds over the game), or nothing (see-through, the game shows).
 */
export const SHOW_SCENES = ["board", "wait", "intro", "live", "off"] as const;
export type ShowScene = (typeof SHOW_SCENES)[number];

export const showSceneOf = (v: string | null | undefined): ShowScene | null =>
  (SHOW_SCENES as readonly string[]).includes(v ?? "") ? (v as ShowScene) : null;

/** Scene an editor command switches the all-in-one link to (null = the command does not switch). */
export function commandScene(cmd: { show?: ShowScene | undefined; replay?: boolean | undefined; intro?: number | undefined }): ShowScene | null {
  if (cmd.show) return cmd.show;
  if (cmd.intro !== undefined) return "intro";
  if (cmd.replay) return "board";
  return null;
}

/**
 * What the all-in-one link shows when OBS (re)opens it: the last commanded scene; an intro only while
 * it would still be running (afterwards the game shows); the board when nothing was ever commanded.
 */
export function sceneOnOpen(scene: ShowScene | null, at: number | null, now: number): ShowScene {
  if (!scene) return "board";
  if (scene === "intro") return at !== null && now - at < INTRO_TOTAL * 1000 ? "intro" : "off";
  if (scene === "live") return at !== null && now - at < LIVE_TABLE_SHOW * 1000 ? "live" : "off";
  return scene;
}

/** Longest countdown the editor can send (seconds). */
export const MAX_COUNTDOWN = 3600;

/** Countdown length from the editor's minute / second fields: whole seconds, 1 s … 60 min. */
export function countdownSeconds(minutes: number, seconds: number): number {
  const m = Number.isFinite(minutes) ? Math.max(0, Math.floor(minutes)) : 0;
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return Math.min(MAX_COUNTDOWN, Math.max(1, m * 60 + s));
}

/** When the waiting screen should hand over to the next match's intro (ms), or null when it should not. */
export function autoIntroAt(opts: { autoIntro: boolean; endsAt: number; nextMatch: number | null }): number | null {
  if (!opts.autoIntro || opts.nextMatch === null) return null;
  return opts.endsAt + 1500;
}

/** "Phát trọn bộ": every step one press plays, in order, with no clicks in OBS. */
export const CHAIN_STEPS = ["BOOYAH", "MVP trận", "Bảng trận", "Bảng tổng", "Top 5 MVP", "Màn chờ", "Intro", "Hiện game"] as const;

/** Where the all-in-one link goes when the board sequence ends: on through the chain, or hide. */
export const afterBoard = (chain: boolean): ShowScene => (chain ? "wait" : "off");

/**
 * Match the chain's intro announces: the next match; after the last match it still plays
 * (match 4's map) so the chain always reaches the game.
 */
export function chainIntroMatch(nextMatch: number | null): number {
  return nextMatch ?? 4;
}

/** OBS program scene for a show scene: overlays play in the show scene, "off" goes back to the game. */
export const obsSceneFor = (scene: ShowScene): "show" | "game" => (scene === "off" ? "game" : "show");

/** Countdown sent with "Phát trọn bộ": the board sequence first, then the chosen waiting time. */
export function chainCountdown(boardSeconds: number, waitSeconds: number): number {
  return Math.min(MAX_COUNTDOWN, Math.max(1, Math.round(boardSeconds + waitSeconds)));
}
