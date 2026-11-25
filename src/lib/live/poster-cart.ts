/**
 * Event-poster cart on the in-game overlay (bottom-left), driven by time alone like the other
 * mascots: every POSTER_EVERY seconds after the intro the mascot pushes the poster board in from
 * the left, walks round behind it, leans on its side (the "chill lean" pose) for POSTER_HOLD
 * seconds, then pushes it back out to the left.
 */
import type { Beat, Rect, Script } from "./mascot-motion";

/** First appearance and the gap between appearances (seconds after the intro ends). */
export const POSTER_EVERY = 180;
/** Seconds the board stays fully shown with the mascot leaning on it. */
export const POSTER_HOLD = 20;

/** Board rect when fully shown (1920×1080 stage, bottom-left corner). */
export const POSTER_BOARD: Rect = { x: 96, y: 806, w: 236, h: 262 };
export const POSTER_GROUND = POSTER_BOARD.y + POSTER_BOARD.h;
export const POSTER_MASCOT_H = 170;

const IN = 2.4;
const AROUND = 1.6;
const OUT = 2.6;
const OFF_LEFT = -POSTER_BOARD.w - 260;
/** Hands of the push pose sit this far from the mascot's centre. */
const HAND = 70;
const LEAN_X = POSTER_BOARD.x + POSTER_BOARD.w + 50;

const beats: Beat[] = [
  { dur: IN, pose: "push", gait: "walk", x: POSTER_BOARD.x - HAND, face: 1 },
  { dur: AROUND, pose: "run", gait: "walk", x: LEAN_X, face: 1 },
  { dur: 3, pose: "lean", gait: "breathe", face: 1, say: "Sự kiện mới nè!" },
  { dur: POSTER_HOLD - 3, pose: "lean", gait: "breathe" },
  { dur: 0.5, pose: "push", gait: "still", x: POSTER_BOARD.x + POSTER_BOARD.w + HAND, face: -1 },
  { dur: OUT, pose: "push", gait: "walk", x: OFF_LEFT + POSTER_BOARD.w + HAND, face: -1 },
];

/** Length of one appearance (seconds). */
export const POSTER_RUN = beats.reduce((s, b) => s + b.dur, 0);

/** One appearance as a mascot script (time 0 = the board starts coming in). */
export const POSTER_SCRIPT: Script = {
  start: { x: OFF_LEFT - HAND, face: 1 },
  intro: beats,
  loop: [{ dur: 1, pose: "idle", gait: "still" }],
};

/** Seconds into the current appearance, or null when the cart is off screen. */
export function posterLocal(t: number): number | null {
  if (t < POSTER_EVERY) return null;
  const local = (t - POSTER_EVERY) % POSTER_EVERY;
  return local < POSTER_RUN ? local : null;
}

const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k);

/** Board's left edge at `local` seconds into an appearance (moves with the pushing hands). */
export function posterBoardX(local: number): number {
  const outStart = POSTER_RUN - OUT;
  if (local < IN) return OFF_LEFT + (POSTER_BOARD.x - OFF_LEFT) * smooth(local / IN);
  if (local < outStart) return POSTER_BOARD.x;
  return POSTER_BOARD.x + (OFF_LEFT - POSTER_BOARD.x) * smooth((local - outStart) / OUT);
}
