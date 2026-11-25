/**
 * Ambient (looping) effects for every baked element of the poster template:
 * spinning CUSTOM AT logo, flickering SCOREBOARD title, blinking live dot,
 * breathing + running light streaks, twinkling stars, neon border pulses,
 * match-card / button shines, MVP ring comet and crown sparkle.
 *
 * Every effect is periodic with a period that divides ANIM_LOOP, so the GIF
 * loops seamlessly. At rest (time = Infinity) nothing is drawn, so the final
 * still is pixel-identical to the template.
 */
import logoBgUrl from "@/assets/fx/logo_bg.png";
import logoCutUrl from "@/assets/fx/logo_cut.png";

/** Template size (1121×1403 poster). */
export const TPL_W = 1121;
export const TPL_H = 1403;

/** Total length of one GIF / preview loop (seconds). All periods divide it. */
export const ANIM_LOOP = 7.2;

export const TITLE_BOX = { x: 100, y: 222, w: 910, h: 128 };
const TITLE_SPLIT_X = 535; // SCORE | BOARD
const LOGO_BOX = { x: 456, y: 42, w: 196, h: 196 };
const LOGO_C = { x: LOGO_BOX.x + LOGO_BOX.w / 2, y: LOGO_BOX.y + LOGO_BOX.h / 2 };
const UI_BOX = { x: 45, y: 360, w: 1033, h: 996 };
const UI_TABLE_BOTTOM = 1256;
const LIVE_BOX = { x0: 195, y0: 1315, x1: 432, y1: 1352 };
const LIVE_DOT = { x: 186, y: 1334.5, r: 6 };
const MVP_RING = { x: 283.5, y: 975.5, r: 75.5 };
const CROWN_TIP = { x: 122, y: 912 };
const CARD_PICS: Array<[number, number]> = [
  [447, 508],
  [562, 616],
  [669, 726],
  [779, 833],
];
const CARD_X0 = 52;
const CARD_X1 = 385;
const PILLS = [
  { x: 449, y: 1310, w: 224, h: 48 },
  { x: 699, y: 1310, w: 225, h: 48 },
];
const RANK_COL = { x: 398, w: 88, y0: 430, y1: 1252 };

interface Layer {
  c: HTMLCanvasElement;
  x: number;
  y: number;
}

export interface FxAssets {
  logo: HTMLImageElement;
  logoBg: HTMLImageElement;
  titleGlow: Layer;
  titleHalo: Layer;
  titleDark: Layer;
  streak: Layer;
  ui: Layer;
  stars: Array<{ x: number; y: number; s: number; period: number; phase: number }>;
  scratch: HTMLCanvasElement;
  logoScratch: HTMLCanvasElement;
}

/* ---------------- math ---------------- */

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const cyc = (t: number, p: number) => ((t % p) + p) % p;
/** 0 at t = 0, 1 at half period. */
const wave = (t: number, p: number, phase = 0) => 0.5 - 0.5 * Math.cos(TAU * (t / p + phase));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const window01 = (c: number, start: number, dur: number) => (c - start) / dur;
/** Quantises slow fades into a few levels so GIF frames change less often. */
const step = (v: number, levels = 14) => Math.round(v * levels) / levels;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- building ---------------- */

const ZONE_NONE = 0;
const ZONE_STREAK = 1;
const ZONE_UI = 2;
const ZONE_TITLE = 3;

function zoneOf(x: number, y: number) {
  if (x >= LOGO_BOX.x && x < LOGO_BOX.x + LOGO_BOX.w && y >= LOGO_BOX.y && y < LOGO_BOX.y + LOGO_BOX.h)
    return ZONE_NONE;
  if (x >= TITLE_BOX.x && x < TITLE_BOX.x + TITLE_BOX.w && y >= TITLE_BOX.y && y < TITLE_BOX.y + TITLE_BOX.h)
    return ZONE_TITLE;
  if (x >= UI_BOX.x && x < UI_BOX.x + UI_BOX.w && y >= UI_BOX.y && y < UI_TABLE_BOTTOM) return ZONE_UI;
  if (x >= LIVE_BOX.x0 && x < LIVE_BOX.x1 && y >= LIVE_BOX.y0 && y < LIVE_BOX.y1) return ZONE_UI;
  return ZONE_STREAK;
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

/** Builds every mask / layer the ambient effects need from the template. */
export async function buildFx(base: HTMLImageElement): Promise<FxAssets> {
  const [logo, logoBg] = await Promise.all([loadImg(logoCutUrl), loadImg(logoBgUrl)]);

  const src = canvas(TPL_W, TPL_H);
  const sg = src.getContext("2d", { willReadFrequently: true })!;
  sg.drawImage(base, 0, 0, TPL_W, TPL_H);
  const px = sg.getImageData(0, 0, TPL_W, TPL_H).data;

  const streakC = canvas(TPL_W, TPL_H);
  const uiC = canvas(UI_BOX.w, UI_BOX.h);
  const tgC = canvas(TITLE_BOX.w, TITLE_BOX.h);
  const tdC = canvas(TITLE_BOX.w, TITLE_BOX.h);
  const streak = new ImageData(TPL_W, TPL_H);
  const ui = new ImageData(UI_BOX.w, UI_BOX.h);
  const tg = new ImageData(TITLE_BOX.w, TITLE_BOX.h);
  const td = new ImageData(TITLE_BOX.w, TITLE_BOX.h);

  const put = (d: ImageData, i: number, r: number, g: number, b: number, a: number) => {
    d.data[i] = r;
    d.data[i + 1] = g;
    d.data[i + 2] = b;
    d.data[i + 3] = Math.round(a * 255);
  };

  for (let y = 0; y < TPL_H; y++) {
    for (let x = 0; x < TPL_W; x++) {
      const i = (y * TPL_W + x) * 4;
      const r = px[i]!;
      const g = px[i + 1]!;
      const b = px[i + 2]!;
      const gd = g - Math.max(r, b);
      const z = zoneOf(x, y);
      if (z === ZONE_STREAK) {
        const a = clamp01((gd - 20) / 120);
        if (a > 0) put(streak, i, 170, 255, 130, a);
      } else if (z === ZONE_UI) {
        const a = clamp01((gd - 30) / 120);
        if (a > 0) put(ui, ((y - UI_BOX.y) * UI_BOX.w + (x - UI_BOX.x)) * 4, 150, 255, 110, a);
      } else if (z === ZONE_TITLE) {
        const m = Math.max(r, g, b);
        const a = clamp01((m - 110) / 90);
        if (a > 0) {
          const j = ((y - TITLE_BOX.y) * TITLE_BOX.w + (x - TITLE_BOX.x)) * 4;
          put(tg, j, 90, 255, 40, a);
          put(td, j, 3, 8, 3, a);
        }
      }
    }
  }
  streakC.getContext("2d")!.putImageData(streak, 0, 0);
  uiC.getContext("2d")!.putImageData(ui, 0, 0);
  tgC.getContext("2d")!.putImageData(tg, 0, 0);
  tdC.getContext("2d")!.putImageData(td, 0, 0);

  // neon halo around the title, blurred once here instead of every frame
  const PAD = 40;
  const haloC = canvas(TITLE_BOX.w + PAD * 2, TITLE_BOX.h + PAD * 2);
  {
    const hg = haloC.getContext("2d")!;
    hg.shadowColor = "rgba(56,255,18,1)";
    hg.shadowBlur = 22;
    hg.drawImage(tgC, PAD, PAD);
    hg.drawImage(tgC, PAD, PAD);
  }

  // twinkling stars on dark background spots
  const rand = mulberry32(2026);
  const stars: FxAssets["stars"] = [];
  const periods = [1.2, 1.8, 2.4, 3.6];
  const dark = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= TPL_W || y >= TPL_H) return false;
    const i = (Math.round(y) * TPL_W + Math.round(x)) * 4;
    return Math.max(px[i]!, px[i + 1]!, px[i + 2]!) < 45;
  };
  for (let tries = 0; tries < 4000 && stars.length < 54; tries++) {
    const x = rand() * TPL_W;
    const y = rand() * TPL_H;
    if (zoneOf(x, y) !== ZONE_STREAK) continue;
    if (y > UI_BOX.y && y < UI_TABLE_BOTTOM && x > 30 && x < 1090) continue;
    if (![[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].every(([dx, dy]) => dark(x + dx!, y + dy!))) continue;
    stars.push({
      x,
      y,
      s: 2.5 + rand() * 4.5,
      period: periods[Math.floor(rand() * periods.length)] ?? 1.8,
      phase: rand(),
    });
  }

  return {
    logo,
    logoBg,
    titleGlow: { c: tgC, x: TITLE_BOX.x, y: TITLE_BOX.y },
    titleHalo: { c: haloC, x: TITLE_BOX.x - PAD, y: TITLE_BOX.y - PAD },
    titleDark: { c: tdC, x: TITLE_BOX.x, y: TITLE_BOX.y },
    streak: { c: streakC, x: 0, y: 0 },
    ui: { c: uiC, x: UI_BOX.x, y: UI_BOX.y },
    stars,
    scratch: canvas(TPL_W, TPL_H),
    logoScratch: canvas(LOGO_BOX.w, LOGO_BOX.h),
  };
}

/* ---------------- drawing helpers ---------------- */

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Light band along a direction, centred at (cx, cy). */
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

/** Paints into `rect` (template coords), keeps only the layer's shape, adds it with "lighter". */
function maskedLight(
  ctx: CanvasRenderingContext2D,
  fx: FxAssets,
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

function drawLayer(ctx: CanvasRenderingContext2D, layer: Layer, alpha: number, op: GlobalCompositeOperation) {
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(layer.c, layer.x, layer.y);
  ctx.restore();
}

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, a: number) {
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

function roundRect(ctx: CanvasRenderingContext2D, r: Rect, rad: number) {
  ctx.beginPath();
  ctx.moveTo(r.x + rad, r.y);
  ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, rad);
  ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, rad);
  ctx.arcTo(r.x, r.y + r.h, r.x, r.y, rad);
  ctx.arcTo(r.x, r.y, r.x + r.w, r.y, rad);
  ctx.closePath();
}

/** Diagonal shine inside a clip path. */
function clippedShine(
  ctx: CanvasRenderingContext2D,
  clip: () => void,
  r: Rect,
  p: number,
  peak: number,
) {
  if (p <= 0 || p >= 1) return;
  const span = r.w + r.h + 160;
  const cx = r.x - 80 - r.h * 0.5 + easeInOutCubic(p) * span;
  ctx.save();
  clip();
  ctx.clip();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = band(ctx, cx, r.y + r.h / 2, 1, -0.35, 60, "235,255,225", peak);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.restore();
}

/* ---------------- effect timings ---------------- */

/** Logo spin angle (radians) — one full Y-axis turn per 3.6 s cycle. */
export function logoSpin(t: number) {
  const c = cyc(t, 3.6);
  const p = window01(c, 0.2, 1.4);
  if (p <= 0 || p >= 1) return 0;
  return TAU * easeInOutCubic(p);
}

/** 0 = lit, 1 = off. Neon-tube flicker bursts for BOARD and SCORE. */
export function titleFlicker(t: number): { score: number; board: number } {
  const c = cyc(t, 3.6);
  const inW = (a: number, b: number) => c >= a && c < b;
  let board = 0;
  let score = 0;
  if (inW(1.7, 1.8) || inW(1.88, 1.96)) board = 0.85;
  else if (inW(2.04, 2.28)) board = 0.5;
  if (inW(0.9, 0.98) || inW(1.06, 1.18)) score = 0.8;
  else if (inW(3.2, 3.3)) score = 0.45;
  return { score, board };
}

/** Live red dot brightness 0..1 (blinks every 0.9 s). */
export function liveDot(t: number) {
  const v = 0.5 + 0.5 * Math.cos((TAU * t) / 0.9);
  return clamp01((v - 0.25) / 0.5);
}

/* ---------------- main entry points ---------------- */

/** Effects drawn on top of the template, before the scoreboard data. */
export function drawAmbient(ctx: CanvasRenderingContext2D, fx: FxAssets, t: number) {

  /* --- background light streaks: breathe + running glints --- */
  drawLayer(ctx, fx.streak, step(0.15 + 0.4 * wave(t, 2.4)), "lighter");
  const glints = (g: CanvasRenderingContext2D, top: number, h: number) => {
    const p1 = cyc(t, 2.4) / 2.4;
    const p2 = cyc(t + 1.2, 2.4) / 2.4;
    const x1 = -260 + p1 * (TPL_W + 520);
    const x2 = TPL_W + 260 - p2 * (TPL_W + 520);
    for (const x of [x1, x2]) {
      g.fillStyle = band(g, x, 0, 1, 0, 150, "255,255,255", 1);
      g.fillRect(x - 150, top, 300, h);
    }
  };
  maskedLight(ctx, fx, fx.streak, { x: 0, y: 0, w: TPL_W, h: UI_BOX.y }, (g) => glints(g, 0, UI_BOX.y), 0.9);
  maskedLight(
    ctx,
    fx,
    fx.streak,
    { x: 0, y: UI_TABLE_BOTTOM, w: TPL_W, h: TPL_H - UI_TABLE_BOTTOM },
    (g) => glints(g, UI_TABLE_BOTTOM, TPL_H - UI_TABLE_BOTTOM),
    0.9,
  );
  // side strips along the table
  {
    const y = UI_BOX.y - 120 + (cyc(t, 3.6) / 3.6) * (UI_TABLE_BOTTOM - UI_BOX.y + 240);
    const y0 = Math.max(UI_BOX.y, Math.floor(y - 120));
    const y1 = Math.min(UI_TABLE_BOTTOM, Math.ceil(y + 120));
    if (y1 > y0) {
      for (const [x0, x1] of [
        [0, UI_BOX.x],
        [UI_BOX.x + UI_BOX.w, TPL_W],
      ] as const) {
        maskedLight(
          ctx,
          fx,
          fx.streak,
          { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
          (g) => {
            g.fillStyle = band(g, 0, y, 0, 1, 120, "255,255,255", 1);
            g.fillRect(x0, y0, x1 - x0, y1 - y0);
          },
          0.8,
        );
      }
    }
  }

  /* --- twinkling stars --- */
  for (const s of fx.stars) {
    const a = Math.pow(Math.max(0, Math.sin(TAU * (t / s.period + s.phase))), 6);
    sparkle(ctx, s.x, s.y, s.s * (0.4 + 0.6 * a), a);
  }

  /* --- CUSTOM AT logo: halo pulse + 360° spin --- */
  {
    const angle = logoSpin(t);
    const spinning = angle > 0;
    const k = spinning ? Math.sin(angle / 2) : 0; // 0 → 1 → 0 over the spin
    ctx.drawImage(fx.logoBg, LOGO_BOX.x, LOGO_BOX.y);
    const halo = 0.25 + 0.35 * wave(t, 1.2) + 0.4 * k;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(1, halo);
    const rg = ctx.createRadialGradient(LOGO_C.x, LOGO_C.y, 20, LOGO_C.x, LOGO_C.y, 98);
    rg.addColorStop(0, "rgba(56,255,18,0.55)");
    rg.addColorStop(0.6, "rgba(56,255,18,0.22)");
    rg.addColorStop(1, "rgba(56,255,18,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(LOGO_BOX.x, LOGO_BOX.y, LOGO_BOX.w, LOGO_BOX.h);
    ctx.restore();

    const ls = fx.logoScratch;
    const lg = ls.getContext("2d")!;
    lg.globalCompositeOperation = "source-over";
    lg.clearRect(0, 0, ls.width, ls.height);
    lg.drawImage(fx.logo, 0, 0);
    const cos = Math.cos(angle);
    lg.globalCompositeOperation = "source-atop";
    if (spinning) {
      lg.fillStyle = `rgba(0,0,0,${(1 - Math.abs(cos)) * 0.45 + (cos < 0 ? 0.12 : 0)})`;
      lg.fillRect(0, 0, ls.width, ls.height);
      const sx = ((angle / TAU) * 1.6 - 0.3) * ls.width;
      lg.fillStyle = band(lg, sx, ls.height / 2, 1, -0.4, 40, "255,255,255", 0.55);
      lg.fillRect(0, 0, ls.width, ls.height);
    } else {
      const p = window01(cyc(t, 3.6), 2.2, 0.8);
      if (p > 0 && p < 1) {
        const sx = -40 + easeInOutCubic(p) * (ls.width + 80);
        lg.fillStyle = band(lg, sx, ls.height / 2, 1, -0.5, 34, "255,255,255", 0.6);
        lg.fillRect(0, 0, ls.width, ls.height);
      }
    }
    lg.globalCompositeOperation = "source-over";

    ctx.save();
    const lift = 1 + 0.06 * k;
    ctx.translate(LOGO_C.x, LOGO_C.y);
    ctx.scale(cos * lift, lift);
    // keep a minimum sliver so the coin edge stays visible
    if (Math.abs(cos) > 0.02) ctx.drawImage(ls, -LOGO_BOX.w / 2, -LOGO_BOX.h / 2);
    ctx.restore();
  }

  /* --- SCOREBOARD: neon glow pulse + flicker + periodic shine --- */
  {
    drawLayer(ctx, fx.titleHalo, step(0.12 + 0.4 * wave(t, 1.2)), "lighter");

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

    for (const start of [2.4, 6.0]) {
      const p = window01(t, start, 1.1);
      if (p <= 0 || p >= 1) continue;
      const bx = TITLE_BOX.x - 260 + easeInOutCubic(p) * (TITLE_BOX.w + 520);
      maskedLight(
        ctx,
        fx,
        fx.titleGlow,
        TITLE_BOX,
        (g) => {
          g.fillStyle = band(g, bx, TITLE_BOX.y + TITLE_BOX.h / 2, 1, -0.6, 130, "255,255,255", 0.95);
          g.fillRect(TITLE_BOX.x, TITLE_BOX.y, TITLE_BOX.w, TITLE_BOX.h);
        },
        1,
      );
    }
  }

  /* --- neon borders / panels: breathe + diagonal light run --- */
  drawLayer(ctx, fx.ui, step(0.08 + 0.3 * wave(t, 2.4, 0.5)), "lighter");
  maskedLight(
    ctx,
    fx,
    fx.ui,
    { x: UI_BOX.x, y: UI_BOX.y, w: UI_BOX.w, h: UI_BOX.h },
    (g) => {
      const p = cyc(t, 3.6) / 3.6;
      const span = UI_BOX.w + UI_BOX.h + 400;
      const d = -200 + p * span; // distance along (1,1)
      const cx = UI_BOX.x + d * 0.5;
      const cy = UI_BOX.y + d * 0.5;
      g.fillStyle = band(g, cx, cy, 1, 1, 110, "255,255,255", 1);
      g.fillRect(UI_BOX.x, UI_BOX.y, UI_BOX.w, UI_BOX.h);
      // rank column wave (top → bottom)
      const ry = RANK_COL.y0 - 80 + (cyc(t + 1.8, 3.6) / 3.6) * (RANK_COL.y1 - RANK_COL.y0 + 160);
      g.fillStyle = band(g, 0, ry, 0, 1, 70, "255,255,255", 0.5);
      g.fillRect(RANK_COL.x, RANK_COL.y0, RANK_COL.w, RANK_COL.y1 - RANK_COL.y0);
    },
    0.85,
  );

  /* --- match card pictures: staggered shine --- */
  CARD_PICS.forEach(([y0, y1], j) => {
    const r = { x: CARD_X0, y: y0, w: CARD_X1 - CARD_X0, h: y1 - y0 };
    const p = window01(cyc(t, 3.6), 0.5 + j * 0.22, 0.8);
    clippedShine(
      ctx,
      () => {
        ctx.beginPath();
        ctx.rect(r.x, r.y, r.w, r.h);
      },
      r,
      p,
      0.38,
    );
  });

  /* --- YouTube / TikTok buttons shine --- */
  PILLS.forEach((r, j) => {
    const p = window01(cyc(t, 3.6), 1.9 + j * 0.3, 0.9);
    clippedShine(ctx, () => roundRect(ctx, r, r.h / 2), r, p, 0.45);
  });

  /* --- MVP ring: two light comets orbiting --- */
  {
    const a0 = (TAU * cyc(t, 2.4)) / 2.4 - Math.PI / 2;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (const [off, strength] of [
      [0, 1],
      [Math.PI, 0.55],
    ] as const) {
      const seg = 14;
      const tail = 1.5;
      for (let s = 0; s < seg; s++) {
        const head = a0 + off - (s / seg) * tail;
        const a = (1 - s / seg) * strength;
        ctx.beginPath();
        ctx.arc(MVP_RING.x, MVP_RING.y, MVP_RING.r, head - tail / seg - 0.01, head);
        ctx.lineWidth = 14;
        ctx.strokeStyle = `rgba(56,255,18,${0.22 * a})`;
        ctx.stroke();
        ctx.lineWidth = 5;
        ctx.strokeStyle = `rgba(215,255,195,${0.75 * a})`;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* --- MVP crown sparkle --- */
  {
    const a = Math.pow(Math.max(0, Math.sin((TAU * t) / 1.8)), 5);
    sparkle(ctx, CROWN_TIP.x, CROWN_TIP.y, 9 * (0.3 + 0.7 * a), a);
  }

  /* --- live red dot blink --- */
  {
    const v = liveDot(t);
    ctx.save();
    ctx.fillStyle = `rgba(6,8,6,${(1 - v) * 0.9})`;
    ctx.beginPath();
    ctx.arc(LIVE_DOT.x, LIVE_DOT.y, LIVE_DOT.r + 2, 0, TAU);
    ctx.fill();
    if (v > 0) {
      ctx.globalCompositeOperation = "lighter";
      const rg = ctx.createRadialGradient(LIVE_DOT.x, LIVE_DOT.y, 2, LIVE_DOT.x, LIVE_DOT.y, 18);
      rg.addColorStop(0, `rgba(255,60,60,${0.7 * v})`);
      rg.addColorStop(1, "rgba(255,0,0,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(LIVE_DOT.x, LIVE_DOT.y, 18, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
