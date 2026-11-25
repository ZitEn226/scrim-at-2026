import { GIFEncoder, applyPalette, quantize } from "gifenc";

import {
  ANIM_INTRO,
  ANIM_LOOP,
  TPL_H,
  TPL_W,
  renderScoreboard,
  type RenderAssets,
} from "./scoreboard-render";
import type { ScoreboardData } from "./scoreboard-types";

export interface GifOptions {
  width: number;
  fps?: number;
  onProgress?: (p: number) => void;
}

const TRANSPARENT = 255;
/** Max squared RGB distance treated as "unchanged" between frames. */
const LOSSY_DIST2 = 18 * 18;

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Renders the animated scoreboard into a looping GIF.
 * Uses one global palette and transparent-diff frames to keep files small
 * enough for Messenger / Zalo.
 */
export async function createScoreboardGif(
  data: ScoreboardData,
  assets: RenderAssets,
  { width, fps = 25, onProgress }: GifOptions,
): Promise<Blob> {
  const scale = width / TPL_W;
  const w = Math.round(TPL_W * scale);
  const h = Math.round(TPL_H * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";

  const draw = (t: number) => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    renderScoreboard(ctx, data, assets, t);
    return ctx.getImageData(0, 0, w, h).data;
  };

  const frameDelay = Math.round(1000 / fps / 10) * 10; // GIF uses 10ms units
  const step = frameDelay / 1000;
  const times: number[] = [];
  // one seamless loop: intro, then every ambient effect returns to its start state
  const count = Math.round(ANIM_LOOP / step);
  for (let i = 0; i < count; i++) times.push(i * step);

  // Palette from representative frames (final, logo spin, flicker, shines)
  const samples = [draw(Infinity), draw(0.9), draw(ANIM_INTRO + 0.4), draw(4.4), draw(6.3)];
  const merged = new Uint8ClampedArray(samples.reduce((n, s) => n + s.length / 4, 0) * 4);
  let o = 0;
  for (const s of samples) {
    merged.set(s, o);
    o += s.length;
  }
  const palette = quantize(merged, 255, { format: "rgb565" });
  while (palette.length < 255) palette.push([0, 0, 0]);
  palette.push([0, 0, 0]); // transparent slot (index 255)

  const colors = palette.slice(0, 255);
  const gif = GIFEncoder();
  // squared colour distance between palette entries: pixels that barely change
  // stay transparent (keep the previously shown colour) — much smaller files
  const n = colors.length;
  const near = new Uint8Array(n * n);
  for (let a = 0; a < n; a++) {
    const ca = colors[a]!;
    for (let b = 0; b < n; b++) {
      const cb = colors[b]!;
      const d = (ca[0]! - cb[0]!) ** 2 + (ca[1]! - cb[1]!) ** 2 + (ca[2]! - cb[2]!) ** 2;
      near[a * n + b] = d <= LOSSY_DIST2 ? 1 : 0;
    }
  }
  let shown: Uint8Array | null = null;
  const total = times.length;

  for (let i = 0; i < total; i++) {
    const rgba = draw(times[i] ?? 0);
    const index = applyPalette(rgba, colors, "rgb565");
    let out = index;
    if (shown) {
      out = new Uint8Array(index.length);
      for (let p = 0; p < index.length; p++) {
        const a = index[p]!;
        const b = shown[p]!;
        if (a === b || near[a * n + b] === 1) out[p] = TRANSPARENT;
        else {
          out[p] = a;
          shown[p] = a;
        }
      }
    } else {
      shown = index.slice();
    }
    gif.writeFrame(out, w, h, {
      ...(i === 0 ? { palette } : {}),
      delay: frameDelay,
      transparent: i > 0,
      transparentIndex: TRANSPARENT,
      dispose: 1,
      repeat: 0,
    });
    onProgress?.((i + 1) / total);
    if (i % 2 === 0) await tick();
  }
  gif.finish();
  const bytes = gif.bytes();
  return new Blob([bytes.slice().buffer as ArrayBuffer], { type: "image/gif" });
}
