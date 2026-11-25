/**
 * Effects for the landscape OBS poster: background lightning, fire and embers,
 * spinning CUSTOM AT logo, flickering SCOREBOARD title, neon panel pulses,
 * live dot blink, card/pill shines and the MVP / champion spotlight.
 *
 * Everything is a pure function of the timeline `t` (seconds), so the same
 * frame can be redrawn for preview, OBS and video recording. Expensive work
 * (pixel masks, blurs, sprites) happens once in `buildLandFx`.
 */
import logoBgUrl from "@/assets/fx/logo_bg_land.png";
import logoCutUrl from "@/assets/fx/logo_cut_land.png";

import {
  CARD_PICS,
  CROWN,
  FOREGROUND,
  LH,
  LIVE_DOT,
  LOGO_BOX,
  LOGO_C,
  LW,
  PILLS,
  RANK_COL,
  SPOT_CIRCLE,
  SPOT_LABEL,
  SPOT_PANEL,
  TITLE_BOX,
  TITLE_SPLIT_X,
  inRect,
  type Rect,
} from "./geometry";

/** Length of one ambient loop (seconds). */
export const L_LOOP = 8;

export const TAU = Math.PI * 2;
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const cyc = (t: number, p: number) => ((t % p) + p) % p;
export const wave = (t: number, p: number, phase = 0) => 0.5 - 0.5 * Math.cos(TAU * (t / p + phase));
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const prog = (t: number, start: number, dur: number) => clamp01((t - start) / dur);

export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Layer {
  c: HTMLCanvasElement;
  x: number;
  y: number;
}

interface Particle {
  x: number;
  y: number;
  rise: number;
  life: number;
  phase: number;
  size: number;
  sway: number;
}

export interface LandFx {
  logo: HTMLImageElement;
  logoBg: HTMLImageElement;
  streak: Layer;
  ui: Layer;
  titleHalo: Layer;
  titleDark: Layer;
  flameCore: HTMLCanvasElement;
  flameOuter: HTMLCanvasElement;
  spark: HTMLCanvasElement;
  flames: Particle[];
  sideFlames: Particle[];
  embers: Particle[];
  bgClip: Path2D;
  scratch: HTMLCanvasElement;
  logoScratch: HTMLCanvasElement;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("fx image"));
    im.src = src;
  });
}

function sprite(size: number, stops: Array<[number, string]>, stretch = 1) {
  const c = canvas(size, Math.round(size * stretch));
  const g = c.getContext("2d")!;
  const r = size / 2;
  g.scale(1, stretch);
  const grad = g.createRadialGradient(r, r * 1.15, 0, r, r, r);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

const PANEL_ZONES: Rect[] = [FOREGROUND[0]!, FOREGROUND[1]!];

/** Builds masks, sprites and particle tables once per template. */
export async function buildLandFx(base: HTMLImageElement): Promise<LandFx> {
  const [logo, logoBg] = await Promise.all([loadImg(logoCutUrl), loadImg(logoBgUrl)]);

  const src = canvas(LW, LH);
  const sg = src.getContext("2d", { willReadFrequently: true })!;
  sg.drawImage(base, 0, 0, LW, LH);
  const px = sg.getImageData(0, 0, LW, LH).data;

  const streak = new ImageData(LW, LH);
  const ui = new ImageData(LW, LH);
  const tg = new ImageData(TITLE_BOX.w, TITLE_BOX.h);
  const td = new ImageData(TITLE_BOX.w, TITLE_BOX.h);
  const put = (d: Uint8ClampedArray, i: number, r: number, g: number, b: number, a: number) => {
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = Math.round(a * 255);
  };

  for (let y = 0; y < LH; y++) {
    for (let x = 0; x < LW; x++) {
      const i = (y * LW + x) * 4;
      const r = px[i]!;
      const g = px[i + 1]!;
      const b = px[i + 2]!;
      if (inRect(TITLE_BOX, x, y)) {
        const a = clamp01((Math.max(r, g, b) - 110) / 90);
        if (a > 0) {
          const j = ((y - TITLE_BOX.y) * TITLE_BOX.w + (x - TITLE_BOX.x)) * 4;
          put(tg.data, j, 90, 255, 40, a);
          put(td.data, j, 3, 8, 3, a);
        }
        continue;
      }
      if (inRect(LOGO_BOX, x, y)) continue;
      const gd = g - Math.max(r, b);
      if (PANEL_ZONES.some((z) => inRect(z, x, y))) {
        const a = clamp01((gd - 30) / 120);
        if (a > 0) put(ui.data, i, 150, 255, 110, a);
      } else {
        const a = clamp01((gd - 18) / 120);
        if (a > 0) put(streak.data, i, 170, 255, 130, a);
      }
    }
  }
  const streakC = canvas(LW, LH);
  streakC.getContext("2d")!.putImageData(streak, 0, 0);
  const uiC = canvas(LW, LH);
  uiC.getContext("2d")!.putImageData(ui, 0, 0);
  const tgC = canvas(TITLE_BOX.w, TITLE_BOX.h);
  tgC.getContext("2d")!.putImageData(tg, 0, 0);
  const tdC = canvas(TITLE_BOX.w, TITLE_BOX.h);
  tdC.getContext("2d")!.putImageData(td, 0, 0);

  const PAD = 44;
  const haloC = canvas(TITLE_BOX.w + PAD * 2, TITLE_BOX.h + PAD * 2);
  {
    const hg = haloC.getContext("2d")!;
    hg.shadowColor = "rgba(56,255,18,1)";
    hg.shadowBlur = 26;
    hg.drawImage(tgC, PAD, PAD);
    hg.drawImage(tgC, PAD, PAD);
  }

  const bgClip = new Path2D();
  bgClip.rect(0, 0, LW, LH);
  for (const r of FOREGROUND) bgClip.rect(r.x, r.y, r.w, r.h);

  const rand = mulberry32(1920);
  const flames: Particle[] = [];
  for (let i = 0; i < 150; i++) {
    const left = i % 2 === 0;
    const edge = Math.pow(rand(), 1.6); // 0 = screen edge
    const x = left ? edge * 560 : LW - edge * 560;
    const k = 1 - edge;
    flames.push({
      x,
      y: LH + 14,
      rise: 60 + 170 * k * k + rand() * 50,
      life: 0.7 + rand() * 0.7,
      phase: rand(),
      size: 26 + rand() * 30 + 26 * k,
      sway: (rand() - 0.5) * 30,
    });
  }
  const sideFlames: Particle[] = [];
  for (let i = 0; i < 48; i++) {
    const left = i % 2 === 0;
    sideFlames.push({
      x: left ? 4 + rand() * 30 : LW - 4 - rand() * 30,
      y: LH + 10,
      rise: 260 + rand() * 520,
      life: 1.3 + rand() * 1.4,
      phase: rand(),
      size: 16 + rand() * 18,
      sway: (rand() - 0.5) * 14,
    });
  }
  const embers: Particle[] = [];
  for (let i = 0; i < 90; i++) {
    const zone = rand();
    // margins, header band or bottom band
    let x: number;
    if (zone < 0.4) x = rand() < 0.5 ? rand() * 46 : LW - rand() * 46;
    else x = rand() * LW;
    embers.push({
      x,
      y: LH + 10,
      rise: LH * (0.5 + rand() * 0.6),
      life: 2.4 + rand() * 3.2,
      phase: rand(),
      size: 1.4 + rand() * 2.6,
      sway: 10 + rand() * 30,
    });
  }

  return {
    logo,
    logoBg,
    streak: { c: streakC, x: 0, y: 0 },
    ui: { c: uiC, x: 0, y: 0 },
    titleHalo: { c: haloC, x: TITLE_BOX.x - PAD, y: TITLE_BOX.y - PAD },
    titleDark: { c: tdC, x: TITLE_BOX.x, y: TITLE_BOX.y },
    flameCore: sprite(64, [
      [0, "rgba(255,255,235,1)"],
      [0.22, "rgba(200,255,150,0.95)"],
      [0.5, "rgba(70,255,30,0.55)"],
      [1, "rgba(20,120,10,0)"],
    ], 2.4),
    flameOuter: sprite(64, [
      [0, "rgba(120,255,60,0.7)"],
      [0.45, "rgba(40,190,15,0.35)"],
      [1, "rgba(10,80,5,0)"],
    ], 2.4),
    spark: sprite(16, [
      [0, "rgba(255,255,240,1)"],
      [0.35, "rgba(170,255,120,0.9)"],
      [1, "rgba(56,255,18,0)"],
    ]),
    flames,
    sideFlames,
    embers,
    bgClip,
    scratch: canvas(LW, LH),
    logoScratch: canvas(LOGO_BOX.w, LOGO_BOX.h),
  };
}

/* ---------------- drawing helpers ---------------- */

function band(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  half: number,
  color: string,
  peak: number,
) {
  const l = Math.hypot(dx, dy) || 1;
  const ux = (dx / l) * half;
  const uy = (dy / l) * half;
  const grad = g.createLinearGradient(cx - ux, cy - uy, cx + ux, cy + uy);
  grad.addColorStop(0, `rgba(${color},0)`);
  grad.addColorStop(0.5, `rgba(${color},${peak})`);
  grad.addColorStop(1, `rgba(${color},0)`);
  return grad;
}

function maskedLight(
  ctx: CanvasRenderingContext2D,
  fx: LandFx,
  layer: Layer,
  rect: Rect,
  paint: (g: CanvasRenderingContext2D) => void,
  alpha = 1,
) {
  const s = fx.scratch;
  const g = s.getContext("2d")!;
  g.save();
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, rect.w, rect.h);
  g.beginPath();
  g.rect(0, 0, rect.w, rect.h);
  g.clip();
  g.translate(-rect.x, -rect.y);
  paint(g);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(layer.c, layer.x, layer.y);
  g.restore();
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha;
  ctx.drawImage(s, 0, 0, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: Layer, alpha: number) {
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(layer.c, layer.x, layer.y);
  ctx.restore();
}

function clippedShine(ctx: CanvasRenderingContext2D, r: Rect, p: number, peak: number) {
  if (p <= 0 || p >= 1) return;
  const span = r.w + r.h + 200;
  const cx = r.x - 100 - r.h * 0.5 + easeInOutCubic(p) * span;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = band(ctx, cx, r.y + r.h / 2, 1, -0.35, 70, "235,255,225", peak);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.restore();
}

export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, a: number) {
  if (a <= 0.01 || size <= 0.2) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = Math.min(1, a);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 1.6);
  glow.addColorStop(0, "rgba(230,255,215,0.95)");
  glow.addColorStop(0.35, "rgba(120,255,80,0.35)");
  glow.addColorStop(1, "rgba(56,255,18,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, size * 1.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(245,255,240,0.95)";
  const w = Math.max(0.6, size * 0.12);
  ctx.beginPath();
  ctx.moveTo(x - size * 2, y);
  ctx.quadraticCurveTo(x, y - w, x + size * 2, y);
  ctx.quadraticCurveTo(x, y + w, x - size * 2, y);
  ctx.moveTo(x, y - size * 2);
  ctx.quadraticCurveTo(x + w, y, x, y + size * 2);
  ctx.quadraticCurveTo(x - w, y, x, y - size * 2);
  ctx.fill();
  ctx.restore();
}

/* ---------------- lightning ---------------- */

type Pts = number[]; // flat x,y list

/** Midpoint-displacement lightning between two points. */
export function boltPoints(
  rand: () => number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  disp: number,
  depth: number,
): Pts {
  let pts: Pts = [ax, ay, bx, by];
  let d = disp;
  for (let k = 0; k < depth; k++) {
    const next: Pts = [];
    for (let i = 0; i < pts.length - 2; i += 2) {
      const x0 = pts[i]!;
      const y0 = pts[i + 1]!;
      const x1 = pts[i + 2]!;
      const y1 = pts[i + 3]!;
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = -(y1 - y0) / len;
      const ny = (x1 - x0) / len;
      const off = (rand() - 0.5) * d;
      next.push(x0, y0, (x0 + x1) / 2 + nx * off, (y0 + y1) / 2 + ny * off);
    }
    next.push(pts[pts.length - 2]!, pts[pts.length - 1]!);
    pts = next;
    d *= 0.55;
  }
  return pts;
}

function strokePts(ctx: CanvasRenderingContext2D, pts: Pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.stroke();
}

/** Neon bolt: wide glow → green body → white-hot core. */
export function drawBolt(ctx: CanvasRenderingContext2D, pts: Pts, width: number, alpha: number) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const layers: Array<[number, string]> = [
    [width * 8, `rgba(40,255,30,${0.08 * alpha})`],
    [width * 3.6, `rgba(70,255,50,${0.26 * alpha})`],
    [width * 1.6, `rgba(170,255,140,${0.7 * alpha})`],
    [width * 0.65, `rgba(255,255,255,${alpha})`],
  ];
  for (const [w, c] of layers) {
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    strokePts(ctx, pts);
  }
  ctx.restore();
}

/** Bolt with forks. */
export function drawForkedBolt(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  opts: { disp: number; width: number; alpha: number; forks?: number; clampX?: [number, number]; clampY?: [number, number] },
) {
  const main = boltPoints(rand, ax, ay, bx, by, opts.disp, 6);
  const clamp = (p: Pts) => {
    for (let i = 0; i < p.length; i += 2) {
      if (opts.clampX) p[i] = Math.max(opts.clampX[0], Math.min(opts.clampX[1], p[i]!));
      if (opts.clampY) p[i + 1] = Math.max(opts.clampY[0], Math.min(opts.clampY[1], p[i + 1]!));
    }
  };
  clamp(main);
  drawBolt(ctx, main, opts.width, opts.alpha);
  const forks = opts.forks ?? 2;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  for (let f = 0; f < forks; f++) {
    const idx = 2 * Math.floor((0.2 + rand() * 0.55) * (main.length / 2));
    const sx = main[idx]!;
    const sy = main[idx + 1]!;
    const ang = Math.atan2(dy, dx) + (rand() < 0.5 ? -1 : 1) * (0.35 + rand() * 0.5);
    const l = len * (0.18 + rand() * 0.25);
    const fork = boltPoints(rand, sx, sy, sx + Math.cos(ang) * l, sy + Math.sin(ang) * l, l * 0.35, 4);
    clamp(fork);
    drawBolt(ctx, fork, opts.width * 0.5, opts.alpha * 0.8);
  }
  return { x: main[main.length - 2]!, y: main[main.length - 1]! };
}

/** Flicker envelope of a strike, p ∈ [0,1]. */
export function strikeEnv(p: number) {
  if (p <= 0 || p >= 1) return 0;
  if (p < 0.08) return 1;
  if (p < 0.15) return 0.2;
  if (p < 0.32) return 0.95;
  return Math.pow(1 - (p - 0.32) / 0.68, 2);
}

type StrikeKind = "header" | "rail" | "bottom";
const STRIKES: Array<{ at: number; kind: StrikeKind; side: 0 | 1 }> = [
  { at: 0.4, kind: "header", side: 0 },
  { at: 0.56, kind: "header", side: 0 },
  { at: 1.8, kind: "rail", side: 1 },
  { at: 2.9, kind: "header", side: 1 },
  { at: 3.05, kind: "bottom", side: 1 },
  { at: 4.3, kind: "bottom", side: 0 },
  { at: 4.42, kind: "rail", side: 0 },
  { at: 5.5, kind: "header", side: 1 },
  { at: 5.64, kind: "header", side: 1 },
  { at: 6.8, kind: "header", side: 0 },
  { at: 6.95, kind: "rail", side: 1 },
];
const STRIKE_DUR = 0.38;

/** Total strike brightness right now (for flashes). */
function strikeLevel(t: number) {
  const lt = cyc(t, L_LOOP);
  let v = 0;
  for (const s of STRIKES) v = Math.max(v, strikeEnv((lt - s.at) / STRIKE_DUR));
  return v;
}

function drawStrikes(ctx: CanvasRenderingContext2D, t: number) {
  const lt = cyc(t, L_LOOP);
  const loopIdx = Math.floor(t / L_LOOP);
  STRIKES.forEach((s, i) => {
    const env = strikeEnv((lt - s.at) / STRIKE_DUR);
    if (env <= 0) return;
    const rand = mulberry32(i * 7919 + loopIdx * 104729 + 17);
    if (s.kind === "header") {
      const ax = s.side === 0 ? 210 + rand() * 360 : 1300 + rand() * 380;
      const bx = ax + (rand() - 0.5) * 220;
      const end = drawForkedBolt(ctx, rand, ax, -30, bx, 216, {
        disp: 150,
        width: 2.6,
        alpha: env,
        forks: 3,
        clampY: [-40, 216],
      });
      impact(ctx, end.x, 214, 70, env);
    } else if (s.kind === "rail") {
      const x = s.side === 0 ? 23 : LW - 23;
      drawForkedBolt(ctx, rand, x, -30, x + (rand() - 0.5) * 10, LH + 30, {
        disp: 60,
        width: 2.2,
        alpha: env,
        forks: 0,
        clampX: [x - 19, x + 19],
      });
    } else {
      const y = 1012 + rand() * 50;
      const [x0, x1] = s.side === 0 ? [-30, 585] : [LW + 30, 1335];
      const end = drawForkedBolt(ctx, rand, x0, y, x1, 1000 + rand() * 70, {
        disp: 70,
        width: 2.2,
        alpha: env,
        forks: 2,
        clampY: [1004, 1078],
      });
      impact(ctx, end.x, end.y, 50, env);
    }
  });
}

function impact(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  if (a <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(240,255,230,${0.9 * a})`);
  g.addColorStop(0.3, `rgba(110,255,70,${0.45 * a})`);
  g.addColorStop(1, "rgba(56,255,18,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/* ---------------- fire ---------------- */

function drawFlames(ctx: CanvasRenderingContext2D, fx: LandFx, list: Particle[], t: number, gain: number) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of list) {
    const a = cyc(t / p.life + p.phase, 1);
    const y = p.y - a * p.rise;
    const x = p.x + Math.sin((t * 2.6 + p.phase * 9) * 1.3) * p.sway * a;
    const s = p.size * (1 - a * 0.75);
    const alpha = Math.sin(a * Math.PI) * gain;
    if (alpha <= 0.02 || s < 2) continue;
    const img = a < 0.45 ? fx.flameCore : fx.flameOuter;
    ctx.globalAlpha = Math.min(1, alpha);
    const w = s * 0.62;
    ctx.drawImage(img, x - w / 2, y - s * 1.3, w, s * 1.9);
  }
  ctx.restore();
}

/** Height (px) of the flame wall at x: tall near the screen edges, low under the footer. */
function flameBase(x: number) {
  const d = Math.min(x, LW - x); // distance to nearest edge
  // stays below the footer (live text + social pills) in the middle
  if (d < 560) return 14 + 196 * Math.pow(1 - d / 560, 1.6);
  return 14;
}

/** Layered, noise-driven flame silhouettes along the bottom edge. */
function drawFlameSheet(ctx: CanvasRenderingContext2D, t: number) {
  const layers: Array<{ k: number; speed: number; stops: Array<[number, string]> }> = [
    { k: 1.25, speed: 1, stops: [[0, "rgba(40,200,15,0.55)"], [0.6, "rgba(30,160,10,0.18)"], [1, "rgba(20,120,5,0)"]] },
    { k: 0.9, speed: 1.35, stops: [[0, "rgba(90,255,45,0.75)"], [0.55, "rgba(60,255,25,0.3)"], [1, "rgba(56,255,18,0)"]] },
    { k: 0.5, speed: 1.8, stops: [[0, "rgba(240,255,210,0.85)"], [0.4, "rgba(170,255,120,0.45)"], [1, "rgba(90,255,40,0)"]] },
  ];
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  layers.forEach((L, li) => {
    const maxH = 240 * L.k;
    const g = ctx.createLinearGradient(0, LH, 0, LH - maxH);
    for (const [o, c] of L.stops) g.addColorStop(o, c);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, LH);
    const step = 14;
    let prevX = 0;
    let prevY = LH;
    for (let x = 0; x <= LW + step; x += step) {
      const tt = t * L.speed;
      const n =
        0.5 +
        0.5 *
          (Math.sin(x * 0.011 + tt * 3.1 + li * 1.7) * 0.45 +
            Math.sin(x * 0.029 - tt * 4.6 + li * 2.3) * 0.35 +
            Math.sin(x * 0.067 + tt * 7.9 + li) * 0.2);
      // sharp tongues: raise the peaks
      const h = flameBase(x) * L.k * (0.25 + 0.95 * n * n);
      const y = LH - h;
      const mx = (prevX + x) / 2;
      const my = (prevY + y) / 2;
      ctx.quadraticCurveTo(prevX, prevY, mx, my);
      prevX = x;
      prevY = y;
    }
    ctx.lineTo(LW, LH);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();
}

function drawEmbers(ctx: CanvasRenderingContext2D, fx: LandFx, t: number) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of fx.embers) {
    const a = cyc(t / p.life + p.phase, 1);
    const y = p.y - a * p.rise;
    const x = p.x + Math.sin(t * 1.7 + p.phase * 20) * p.sway * a;
    const flick = 0.6 + 0.4 * Math.sin(t * 13 + p.phase * 40);
    const alpha = Math.sin(a * Math.PI) * flick;
    if (alpha <= 0.03) continue;
    const s = p.size * 4;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(fx.spark, x - s / 2, y - s / 2, s, s);
  }
  ctx.restore();
}

/* ---------------- logo & title ---------------- */

export function logoSpin(t: number) {
  const p = prog(cyc(t, 4), 0.3, 1.4);
  if (p <= 0 || p >= 1) return 0;
  return TAU * easeInOutCubic(p);
}

/** Draws the cut-out logo at (cx, cy) with Y-axis rotation `angle` and scale. */
export function drawLogo(
  ctx: CanvasRenderingContext2D,
  fx: LandFx,
  cx: number,
  cy: number,
  angle: number,
  scale: number,
  sheen: number | null,
) {
  const ls = fx.logoScratch;
  const lg = ls.getContext("2d")!;
  lg.globalCompositeOperation = "source-over";
  lg.clearRect(0, 0, ls.width, ls.height);
  lg.drawImage(fx.logo, 0, 0);
  const cos = Math.cos(angle);
  lg.globalCompositeOperation = "source-atop";
  if (angle > 0) {
    lg.fillStyle = `rgba(0,0,0,${(1 - Math.abs(cos)) * 0.45 + (cos < 0 ? 0.12 : 0)})`;
    lg.fillRect(0, 0, ls.width, ls.height);
    const sx = ((angle / TAU) * 1.6 - 0.3) * ls.width;
    lg.fillStyle = band(lg, sx, ls.height / 2, 1, -0.4, 40, "255,255,255", 0.55);
    lg.fillRect(0, 0, ls.width, ls.height);
  } else if (sheen !== null && sheen > 0 && sheen < 1) {
    const sx = -40 + easeInOutCubic(sheen) * (ls.width + 80);
    lg.fillStyle = band(lg, sx, ls.height / 2, 1, -0.5, 34, "255,255,255", 0.6);
    lg.fillRect(0, 0, ls.width, ls.height);
  }
  lg.globalCompositeOperation = "source-over";
  if (Math.abs(cos) <= 0.02) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(cos * scale, scale);
  ctx.drawImage(ls, -LOGO_BOX.w / 2, -LOGO_BOX.h / 2);
  ctx.restore();
}

function titleFlicker(t: number) {
  const c = cyc(t, 4);
  const inW = (a: number, b: number) => c >= a && c < b;
  let board = 0;
  let score = 0;
  if (inW(1.9, 2.0) || inW(2.08, 2.16)) board = 0.85;
  else if (inW(2.24, 2.48)) board = 0.5;
  if (inW(0.9, 0.98) || inW(1.06, 1.18)) score = 0.8;
  else if (inW(3.4, 3.5)) score = 0.45;
  return { score, board };
}

/* ---------------- main ambient pass ---------------- */

export interface AmbientOpts {
  /** Hide the baked logo (the intro animates its own copy). */
  hideLogo?: boolean;
}

/** Background + UI effects drawn on top of the template, under the data. */
export function drawLandAmbient(ctx: CanvasRenderingContext2D, fx: LandFx, t: number, opts: AmbientOpts = {}) {
  const strike = strikeLevel(t);

  /* --- background: flash, streaks, fire, embers, lightning (behind the panels) --- */
  // the streak mask only covers the poster's own light bars, so it needs no clipping
  drawLayer(ctx, fx.streak, 0.18 + 0.42 * wave(t, 2) + 0.6 * strike);
  ctx.save();
  ctx.clip(fx.bgClip, "evenodd");

  drawFlameSheet(ctx, t);
  drawFlames(ctx, fx, fx.flames, t, 0.6);
  drawFlames(ctx, fx, fx.sideFlames, t, 0.7);
  drawEmbers(ctx, fx, t);
  drawStrikes(ctx, t);
  ctx.restore();

  // running glints on the streaks (top and bottom bands)
  const glints = (g: CanvasRenderingContext2D, top: number, h: number) => {
    const p1 = cyc(t, 2) / 2;
    const p2 = cyc(t + 1, 2) / 2;
    const x1 = -300 + p1 * (LW + 600);
    const x2 = LW + 300 - p2 * (LW + 600);
    for (const x of [x1, x2]) {
      g.fillStyle = band(g, x, 0, 1, 0, 170, "255,255,255", 1);
      g.fillRect(x - 170, top, 340, h);
    }
  };
  maskedLight(ctx, fx, fx.streak, { x: 0, y: 0, w: LW, h: 222 }, (g) => glints(g, 0, 222), 0.9);
  maskedLight(ctx, fx, fx.streak, { x: 0, y: 996, w: LW, h: LH - 996 }, (g) => glints(g, 996, LH - 996), 0.9);

  /* --- CUSTOM AT logo: halo, crackles, 360° spin --- */
  ctx.drawImage(fx.logoBg, LOGO_BOX.x, LOGO_BOX.y);
  if (!opts.hideLogo) {
    const angle = logoSpin(t);
    const k = angle > 0 ? Math.sin(angle / 2) : 0;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(1, 0.25 + 0.35 * wave(t, 1) + 0.4 * k);
    const rg = ctx.createRadialGradient(LOGO_C.x, LOGO_C.y, 20, LOGO_C.x, LOGO_C.y, 100);
    rg.addColorStop(0, "rgba(56,255,18,0.55)");
    rg.addColorStop(0.6, "rgba(56,255,18,0.22)");
    rg.addColorStop(1, "rgba(56,255,18,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(LOGO_BOX.x - 10, LOGO_BOX.y, LOGO_BOX.w + 10, LOGO_BOX.h);
    ctx.restore();
    // electric crackles off the left/top edge of the logo
    {
      const slot = Math.floor(t / 0.5);
      const p = cyc(t, 0.5) / 0.5;
      const rand = mulberry32(slot * 31 + 7);
      if (rand() < 0.55 && p < 0.45) {
        const a = Math.PI * (0.75 + rand() * 0.9);
        const r0 = 70;
        const r1 = 70 + 30 + rand() * 30;
        const sx = LOGO_C.x + Math.cos(a) * r0;
        const sy = LOGO_C.y + Math.sin(a) * r0;
        const pts = boltPoints(rand, sx, sy, LOGO_C.x + Math.cos(a) * r1, LOGO_C.y + Math.sin(a) * r1, 22, 4);
        drawBolt(ctx, pts, 1.4, strikeEnv(p / 0.45));
      }
    }
    drawLogo(ctx, fx, LOGO_C.x, LOGO_C.y, angle, 1 + 0.06 * k, prog(cyc(t, 4), 2.4, 0.8));
  }

  /* --- SCOREBOARD: halo pulse + flicker + shine --- */
  drawLayer(ctx, fx.titleHalo, 0.15 + 0.45 * wave(t, 1) + 0.3 * strike);
  {
    const f = titleFlicker(t);
    const dim = (x0: number, x1: number, a: number) => {
      if (a <= 0) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, TITLE_BOX.y, x1 - x0, TITLE_BOX.h);
      ctx.clip();
      ctx.globalAlpha = a;
      ctx.drawImage(fx.titleDark.c, fx.titleDark.x, fx.titleDark.y);
      ctx.restore();
    };
    dim(TITLE_BOX.x, TITLE_SPLIT_X, f.score);
    dim(TITLE_SPLIT_X, TITLE_BOX.x + TITLE_BOX.w, f.board);
    const sp = prog(cyc(t, 4), 3.0, 0.9);
    if (sp > 0 && sp < 1) {
      maskedLight(
        ctx,
        fx,
        { c: fx.titleDark.c, x: fx.titleDark.x, y: fx.titleDark.y },
        TITLE_BOX,
        (g) => {
          const x = TITLE_BOX.x - 80 + easeInOutCubic(sp) * (TITLE_BOX.w + 160);
          g.fillStyle = band(g, x, TITLE_BOX.y + TITLE_BOX.h / 2, 1, -0.3, 60, "255,255,255", 0.9);
          g.fillRect(TITLE_BOX.x, TITLE_BOX.y, TITLE_BOX.w, TITLE_BOX.h);
        },
        0.85,
      );
    }
  }

  /* --- neon panels: breathing + diagonal sweep + rank wave --- */
  drawLayer(ctx, fx.ui, 0.06 + 0.16 * wave(t, 2) + 0.15 * strike);
  {
    const sp = prog(cyc(t, 4), 0.2, 1.3);
    if (sp > 0 && sp < 1) {
      const rect = { x: 40, y: 214, w: 1840, h: 790 };
      maskedLight(
        ctx,
        fx,
        fx.ui,
        rect,
        (g) => {
          const x = -300 + easeInOutCubic(sp) * (LW + 600);
          g.fillStyle = band(g, x, 600, 1, -0.6, 140, "255,255,255", 1);
          g.fillRect(rect.x, rect.y, rect.w, rect.h);
        },
        0.7,
      );
    }
    const rp = cyc(t, 2) / 2;
    const y = RANK_COL.y - 120 + rp * (RANK_COL.h + 240);
    ctx.save();
    ctx.beginPath();
    ctx.rect(RANK_COL.x, RANK_COL.y, RANK_COL.w, RANK_COL.h);
    ctx.clip();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = band(ctx, 0, y, 0, 1, 110, "190,255,160", 0.35);
    ctx.fillRect(RANK_COL.x, y - 110, RANK_COL.w, 220);
    ctx.restore();
  }

  /* --- match pictures + social pills shines --- */
  CARD_PICS.forEach((r, i) => clippedShine(ctx, r, prog(cyc(t, 4), 1.2 + i * 0.25, 0.9), 0.45));
  PILLS.forEach((r, i) => clippedShine(ctx, r, prog(cyc(t, 4), 2.2 + i * 0.3, 0.8), 0.5));

  /* --- live red dot --- */
  {
    const v = clamp01((0.5 + 0.5 * Math.cos((TAU * t) / 1) - 0.25) / 0.5);
    ctx.save();
    ctx.fillStyle = `rgba(3,8,3,${1 - v})`;
    ctx.beginPath();
    ctx.arc(LIVE_DOT.x, LIVE_DOT.y, LIVE_DOT.r + 1.5, 0, TAU);
    ctx.fill();
    if (v > 0.05) {
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(LIVE_DOT.x, LIVE_DOT.y, 0, LIVE_DOT.x, LIVE_DOT.y, 22);
      g.addColorStop(0, `rgba(255,80,70,${0.9 * v})`);
      g.addColorStop(0.3, `rgba(255,30,30,${0.4 * v})`);
      g.addColorStop(1, "rgba(255,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(LIVE_DOT.x - 22, LIVE_DOT.y - 22, 44, 44);
    }
    ctx.restore();
  }

  /* --- crown sparkle --- */
  sparkle(ctx, CROWN.x, CROWN.y, 6 + 4 * wave(t, 1), 0.3 + 0.7 * Math.pow(wave(t, 2), 3));
}

/* ---------------- MVP / champion spotlight ---------------- */

/** Behind the avatar: rotating light rays + shockwave rings. */
export function drawSpotBack(ctx: CanvasRenderingContext2D, t: number, power: number) {
  if (power <= 0) return;
  const { x, y, r } = SPOT_CIRCLE;
  ctx.save();
  ctx.beginPath();
  ctx.rect(SPOT_LABEL.x + SPOT_LABEL.w + 2, SPOT_PANEL.y + 3, SPOT_PANEL.w - SPOT_LABEL.w - 6, 196);
  ctx.clip();
  ctx.globalCompositeOperation = "lighter";
  const rays = 14;
  const rot = (t * TAU) / 16;
  const len = 230;
  const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, len);
  g.addColorStop(0, `rgba(120,255,80,${0.32 * power})`);
  g.addColorStop(0.5, `rgba(56,255,18,${0.12 * power})`);
  g.addColorStop(1, "rgba(56,255,18,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i < rays; i++) {
    const a = rot + (i * TAU) / rays;
    const w = 0.07 + 0.03 * Math.sin(t * 2 + i);
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a - w) * len, y + Math.sin(a - w) * len);
    ctx.lineTo(x + Math.cos(a + w) * len, y + Math.sin(a + w) * len);
    ctx.closePath();
  }
  ctx.fill();
  // aura
  const aura = ctx.createRadialGradient(x, y, r * 0.9, x, y, r + 40);
  aura.addColorStop(0, `rgba(56,255,18,${(0.35 + 0.25 * wave(t, 1)) * power})`);
  aura.addColorStop(1, "rgba(56,255,18,0)");
  ctx.fillStyle = aura;
  ctx.fillRect(x - r - 40, y - r - 40, (r + 40) * 2, (r + 40) * 2);
  ctx.restore();

  // shockwaves
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const off of [0, 1]) {
    const p = cyc(t + off, 2) / 1.2;
    if (p >= 1) continue;
    const rr = r + 4 + easeOutCubic(p) * 70;
    ctx.strokeStyle = `rgba(150,255,110,${0.6 * (1 - p) * power})`;
    ctx.lineWidth = 3.5 * (1 - p) + 0.5;
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/** In front of the avatar: spinning energy ring, outer dashes, crackles, rising sparks. */
export function drawSpotFront(ctx: CanvasRenderingContext2D, fx: LandFx | undefined, t: number, power: number) {
  if (power <= 0) return;
  const { x, y, r } = SPOT_CIRCLE;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  const rot = (t * TAU) / 2;
  for (const base of [0, Math.PI]) {
    const a0 = rot + base;
    for (const [w, c] of [
      [9, `rgba(56,255,18,${0.18 * power})`],
      [4.5, `rgba(120,255,80,${0.55 * power})`],
      [1.8, `rgba(255,255,255,${0.95 * power})`],
    ] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r + 1, a0, a0 + 1.1);
      ctx.stroke();
    }
  }
  ctx.setLineDash([5, 11]);
  ctx.lineDashOffset = -t * 40;
  ctx.lineWidth = 2;
  ctx.strokeStyle = `rgba(120,255,80,${0.5 * power})`;
  ctx.beginPath();
  ctx.arc(x, y, r + 13, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // crackles jumping off the ring
  for (let k = 0; k < 2; k++) {
    const slot = Math.floor(t / 0.4) * 2 + k;
    const p = cyc(t, 0.4) / 0.4;
    const rand = mulberry32(slot * 131 + 5);
    if (rand() > 0.75 || p > 0.5) continue;
    const a = rand() * TAU;
    const r1 = r + 22 + rand() * 30;
    const pts = boltPoints(rand, x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2), x + Math.cos(a + 0.25) * r1, y + Math.sin(a + 0.25) * r1, 18, 4);
    drawBolt(ctx, pts, 1.3, strikeEnv(p / 0.5) * power);
  }

  // sparks rising from the ring
  if (fx) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 18; i++) {
      const rand = mulberry32(900 + i);
      const life = 1.2 + rand() * 1.2;
      const a = cyc(t / life + rand(), 1);
      const ang = Math.PI * (0.15 + rand() * 0.7); // lower half
      const sx = x + Math.cos(ang) * r * (rand() < 0.5 ? 1 : -1);
      const sy = y + Math.sin(ang) * r * 0.3;
      const py = sy - a * (90 + rand() * 60);
      const pxx = sx + Math.sin(t * 3 + i) * 8 * a;
      const alpha = Math.sin(a * Math.PI) * power;
      const s = (2 + rand() * 2.5) * 4;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(fx.spark, pxx - s / 2, py - s / 2, s, s);
    }
    ctx.restore();
  }
}

/** Label box (MVP KILL / TEAM CHAMPION): sheen, electric edge runner and glitch slices. */
export function drawSpotLabel(ctx: CanvasRenderingContext2D, base: HTMLImageElement, t: number) {
  const R = SPOT_LABEL;
  // glitch: shifted slices of the baked label
  const c = cyc(t, 4);
  if ((c > 3.1 && c < 3.2) || (c > 3.28 && c < 3.34)) {
    const rand = mulberry32(Math.floor(t * 30));
    for (let i = 0; i < 4; i++) {
      const sy = R.y + 30 + rand() * (R.h - 50);
      const sh = 6 + rand() * 16;
      const off = (rand() - 0.5) * 18;
      ctx.drawImage(base, R.x, sy, R.w - 8, sh, R.x + off, sy, R.w - 8, sh);
    }
  }
  clippedShine(ctx, R, prog(c, 0.6, 0.9), 0.55);

  // electric runner around the box border
  const per = 2 * (R.w + R.h);
  const head = (cyc(t, 2) / 2) * per;
  const at = (d: number): [number, number] => {
    const q = cyc(d, per);
    if (q < R.w) return [R.x + q, R.y];
    if (q < R.w + R.h) return [R.x + R.w, R.y + (q - R.w)];
    if (q < 2 * R.w + R.h) return [R.x + R.w - (q - R.w - R.h), R.y + R.h];
    return [R.x, R.y + R.h - (q - 2 * R.w - R.h)];
  };
  const pts: number[] = [];
  const rand = mulberry32(Math.floor(t * 24));
  for (let k = 0; k <= 14; k++) {
    const [px, py] = at(head - k * 6);
    pts.push(px + (rand() - 0.5) * 4, py + (rand() - 0.5) * 4);
  }
  drawBolt(ctx, pts, 1.6, 0.9);
}
