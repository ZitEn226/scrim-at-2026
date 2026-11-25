/**
 * BOOYAH frame (first scene of the board after a match): the game shrinks into a 16:9 window on the
 * right while the Custom AT frame (logo, BOOYAH team, time slots, slogan banners) fills the rest.
 * Pure geometry shared by the overlay (see-through hole) and the OBS control that scales the game
 * source to the same window, so both move together.
 */
export interface Rect { x: number; y: number; w: number; h: number }

export const STAGE: Rect = { x: 0, y: 0, w: 1920, h: 1080 };
/** where the game sits inside the frame (stage px, 16:9) */
export const GAME_WIN: Rect = { x: 700, y: 92, w: 1164, h: 655 };
/** the shrink: starts this long after the scene's t0 and lasts `dur` seconds */
export const FRAME_SHRINK = { delay: 0.15, dur: 1 };
/** scene start when the board opens straight on the frame (no stinger: the shrink is the transition) */
export const FRAME_T0 = 0.05;
/** CSS twin of `easeInOutCubic` */
export const FRAME_EASE = "cubic-bezier(0.65, 0, 0.35, 1)";

export const easeInOutCubic = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export const lerpRect = (a: Rect, b: Rect, k: number): Rect => ({
  x: a.x + (b.x - a.x) * k,
  y: a.y + (b.y - a.y) * k,
  w: a.w + (b.w - a.w) * k,
  h: a.h + (b.h - a.h) * k,
});

/** The window in OBS canvas pixels (the overlay covers the whole canvas). */
export function windowOnCanvas(win: Rect, baseW: number, baseH: number): Rect {
  const sx = baseW / STAGE.w;
  const sy = baseH / STAGE.h;
  return { x: win.x * sx, y: win.y * sy, w: win.w * sx, h: win.h * sy };
}

/** Even-odd clip path of the whole stage minus `hole` (same commands for any hole, so it can animate). */
export function holePath(hole: Rect): string {
  const r = (n: number) => Math.round(n * 10) / 10;
  return `path(evenodd, "M0 0H${STAGE.w}V${STAGE.h}H0Z M${r(hole.x)} ${r(hole.y)}H${r(hole.x + hole.w)}V${r(hole.y + hole.h)}H${r(hole.x)}Z")`;
}

/** Transform that draws a full-stage layer inside `win` (preview stand-in for the game). */
export const fitTransform = (win: Rect) => `translate(${win.x}px, ${win.y}px) scale(${win.w / STAGE.w}, ${win.h / STAGE.h})`;

/** OBS input kinds that carry the game picture. */
export const CAPTURE_KINDS = new Set([
  "game_capture", "window_capture", "monitor_capture", "dshow_input",
  "av_capture_input", "av_capture_input_v2", "screen_capture", "display_capture", "macos-avcapture", "macos-avcapture-fast",
  "xcomposite_input", "xshm_input", "v4l2_input", "decklink-input",
  "pipewire-desktop-capture-source", "pipewire-screen-capture-source", "pipewire-window-capture-source",
]);

export interface ObsItem {
  sceneItemId: number;
  sourceName: string;
  inputKind?: string | null;
  isGroup?: boolean | null;
  sceneItemEnabled?: boolean;
  sceneItemTransform?: { width?: number; height?: number } & Record<string, unknown>;
}

/**
 * The game source in the live scene: the item named `prefer` when given, otherwise the biggest
 * visible capture source (game / window / screen / capture card), never a browser source or group.
 */
/** Pictures/text/colour fills: never mistaken for the game when no capture source exists. */
const STILL_KINDS = new Set(["image_source", "color_source", "color_source_v2", "color_source_v3", "slideshow", "slideshow_v2", "text_gdiplus", "text_gdiplus_v2", "text_gdiplus_v3", "text_ft2_source", "text_ft2_source_v2"]);

export function pickGameItem(items: ObsItem[], prefer?: string | null): ObsItem | null {
  const visible = items.filter((i) => i.sceneItemEnabled !== false && !i.isGroup && i.inputKind !== "browser_source");
  if (prefer) {
    const want = prefer.trim().toLowerCase();
    const hit = visible.find((i) => i.sourceName.trim().toLowerCase() === want);
    if (hit) return hit;
  }
  const area = (i: ObsItem) => (i.sceneItemTransform?.width ?? 0) * (i.sceneItemTransform?.height ?? 0);
  const caps = visible.filter((i) => i.inputKind && CAPTURE_KINDS.has(i.inputKind));
  // no capture source (game in a media source / nested scene): the biggest visible source is the game
  const pool = caps.length ? caps : visible.filter((i) => !i.inputKind || !STILL_KINDS.has(i.inputKind));
  let best: ObsItem | null = null;
  for (const i of pool) if (!best || area(i) > area(best)) best = i;
  return best;
}

const WRITABLE = ["positionX", "positionY", "rotation", "scaleX", "scaleY", "alignment", "boundsType", "boundsAlignment", "boundsWidth", "boundsHeight", "cropLeft", "cropRight", "cropTop", "cropBottom"] as const;

/** The parts of a scene-item transform OBS accepts back (bounds sizes must be ≥ 1). */
export function writableTransform(t: Record<string, unknown>): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const k of WRITABLE) {
    const v = t[k];
    if (typeof v !== "number" && typeof v !== "string") continue;
    if ((k === "boundsWidth" || k === "boundsHeight") && (typeof v !== "number" || v < 1)) continue;
    out[k] = v;
  }
  return out;
}
