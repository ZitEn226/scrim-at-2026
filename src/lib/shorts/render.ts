/**
 * Custom AT highlight Short (1080×1920), drawn on a canvas so it can be recorded straight to a
 * video. It uses the live scoreboard kit only: charcoal stage with red claws, red dry-brush bars
 * with ink text, light-grey extended Archivo titles, violet mono labels, hairline panels.
 */
export const SHORT_W = 1080;
export const SHORT_H = 1920;

export const TOP_H = 470;
export const STRIP_H = 52;
export const VIDEO_Y = TOP_H + STRIP_H + 6;
export const VIDEO_H = 640;
export const STRIP2_Y = VIDEO_Y + VIDEO_H + 6;
export const BOTTOM_Y = STRIP2_Y + STRIP_H;
export const BAR_H = 64;

/** Player photo in the top block: at most this wide, never under the AT logo (which ends at x≈136). */
export const PHOTO_MAX_W = 300;
export const PHOTO_MIN_X = 150;
/** Left edge of the player photo: right next to the quote panel (a 14px gap), clear of the logo. */
export function photoX(w: number, panelX: number): number {
  return Math.max(PHOTO_MIN_X, panelX - 14 - w);
}

/** The player's team logo: a round frame under the AT logo, left of the player photo (organiser's marked spot). */
export const TEAM_LOGO = { x: 98, y: 332, r: 64 } as const;

export interface ShortContent {
  name: string;
  quote: string;
  highlight: string;
  slogan: string[];
  barLeft: string;
  barRight: string;
}

export const DEFAULT_SHORT: ShortContent = {
  name: "AT. TUYỂN THỦ",
  quote: "Tuy là đội vô danh nhưng chúng tôi không ngán đội nào",
  highlight: "HIGHLIGHT",
  slogan: ["MUỐN CÓ", "TƯƠNG LAI", "ĐĂNG KÝ", "CUSTOM AT"],
  barLeft: "TRỰC TIẾP TRÊN CÁC KÊNH SÓNG · CUSTOM AT",
  barRight: "ĐĂNG KÝ NGAY!",
};

export interface ShortMedia {
  /** charcoal stage of the live board */
  bg: HTMLImageElement | null;
  /** white-alpha dry-brush bar mask of the live board */
  brush: HTMLImageElement | null;
  logo: HTMLImageElement | null;
  photo: HTMLImageElement | null;
  /** logo of the team the player plays for */
  team: HTMLImageElement | null;
  deco: HTMLImageElement | null;
  video: HTMLVideoElement | null;
}

/** Live-board tokens (src/styles.css) as sRGB: --brush, --neon, --chrome, --chrome-dim, --violet, --ink, --panel-line, --booyah. */
export const KIT = {
  brush: "#e7422c",
  neon: "#fd171c",
  neonDeep: "#94020d",
  chrome: "#ebebeb",
  chromeDim: "#b7b7b7",
  violet: "#a190ff",
  ink: "#070707",
  panel: "rgba(11,11,11,0.86)",
  line: "#333333",
  booyah: "#ffb217",
} as const;

const XT = "Archivo, 'Arial Black', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, monospace";

type Stretch = "condensed" | "semi-condensed" | "normal" | "expanded";
type Ctx = CanvasRenderingContext2D & { fontStretch?: string; letterSpacing?: string };

/** Extended black Archivo, like `.ms-xt` / `.ig-thorn` on the board. */
function xt(ctx: Ctx, size: number, stretch: Stretch = "expanded", weight = 900) {
  ctx.font = `${weight} ${size}px ${XT}`;
  ctx.fontStretch = stretch;
  ctx.letterSpacing = "0px";
}
/** Violet/grey mono meta label, like `.ig-meta`. */
function mono(ctx: Ctx, size: number, weight = 700) {
  ctx.font = `${weight} ${size}px ${MONO}`;
  ctx.fontStretch = "normal";
  ctx.letterSpacing = "1px";
}

/** Draws `img` to cover the box (like CSS object-fit: cover), anchored by ax/ay (0…1). */
export function drawCover(ctx: CanvasRenderingContext2D, img: CanvasImageSource, x: number, y: number, w: number, h: number, ax = 0.5, ay = 0.5) {
  const iw = (img as HTMLVideoElement).videoWidth || (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width;
  const ih = (img as HTMLVideoElement).videoHeight || (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height;
  if (!iw || !ih) return;
  const s = Math.max(w / iw, h / ih);
  const dw = iw * s, dh = ih * s;
  ctx.drawImage(img, x + (w - dw) * ax, y + (h - dh) * ay, dw, dh);
}

/** Splits text into lines no wider than `max` (words kept whole). */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= max || !cur) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Largest font size (≤ max) at which `text` fits `width`. */
function fit(ctx: Ctx, text: string, width: number, max: number, set: (s: number) => void): number {
  let s = max;
  for (; s > 12; s -= 2) { set(s); if (ctx.measureText(text).width <= width) break; }
  return s;
}

/** 0→1 progress of an entrance that starts at `start` s and lasts `dur` s (ease-out cubic). */
function ease(t: number, start: number, dur: number): number {
  const p = Math.min(1, Math.max(0, (t - start) / dur));
  return 1 - (1 - p) ** 3;
}
/** Overshooting ease for "slam" entrances. */
function back(t: number, start: number, dur: number): number {
  const p = Math.min(1, Math.max(0, (t - start) / dur));
  const c = 2.2;
  return p === 0 ? 0 : 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2;
}

/** Intro length: everything is in place after this many seconds, then only loops run. */
export const SHORT_INTRO = 2.6;

/** Fixed embers rising on the claws (seeded so preview and export match). */
const EMBERS = Array.from({ length: 26 }, (_, i) => {
  let x = (i * 2654435761) >>> 0;
  const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const left = r() < 0.5;
  return { x: left ? r() * 0.24 : 0.76 + r() * 0.24, s: 2 + r() * 4, dur: 5 + r() * 6, off: r(), drift: (r() - 0.5) * 120 };
});

const tinted = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement>>();
/** The brush mask filled with one colour (the board tints the same PNG through `--brush`). */
function tint(img: HTMLImageElement, color: string): HTMLCanvasElement {
  let m = tinted.get(img);
  if (!m) { m = new Map(); tinted.set(img, m); }
  const hit = m.get(color);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const x = c.getContext("2d")!;
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  m.set(color, c);
  return c;
}

const solidLogos = new WeakMap<HTMLImageElement, boolean>();
/** True when the logo still has an opaque background (then it fills the disc, like the live board's `Logo`). */
function solidLogo(img: HTMLImageElement): boolean {
  const hit = solidLogos.get(img);
  if (hit !== undefined) return hit;
  let solid = false;
  try {
    const n = 32;
    const c = document.createElement("canvas");
    c.width = n; c.height = n;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data;
    let edge = 0, opaque = 0;
    for (let i = 0; i < n; i++) for (const [x, y] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]] as const) { edge++; if (d[(y * n + x) * 4 + 3]! > 230) opaque++; }
    solid = opaque / edge > 0.8;
  } catch { solid = false; }
  solidLogos.set(img, solid);
  return solid;
}

/** Team logo in one round frame: dark plate, logo (filled or padded), bone ring, red outer ring. */
function teamLogo(ctx: CanvasRenderingContext2D, img: HTMLImageElement, enter: number) {
  const { x, y, r } = TEAM_LOGO;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(enter, enter);
  ctx.rotate((1 - enter) * 0.8);
  ctx.shadowColor = "rgba(253,23,28,0.55)";
  ctx.shadowBlur = 26;
  ctx.fillStyle = "#121212";
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, r - 3, 0, Math.PI * 2); ctx.clip();
  const iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
  if (solidLogo(img)) drawCover(ctx, img, -r, -r, r * 2, r * 2);
  else { const box = r * 1.5, s = Math.min(box / iw, box / ih); ctx.drawImage(img, (-iw * s) / 2, (-ih * s) / 2, iw * s, ih * s); }
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(235,235,235,0.7)";
  ctx.beginPath(); ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = KIT.brush;
  ctx.beginPath(); ctx.arc(0, 0, r + 7, -Math.PI * 0.15, Math.PI * 1.62); ctx.stroke();
  ctx.restore();
}

/** Red dry-brush bar (falls back to a flat bar until the mask has loaded). */
function brushBar(ctx: CanvasRenderingContext2D, m: ShortMedia, x: number, y: number, w: number, h: number, rotate = 0, color: string = KIT.brush, paint = 1) {
  if (paint <= 0) return;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(rotate);
  if (paint < 1) {
    // paints itself on left → right like the board's brush strokes
    ctx.beginPath();
    ctx.rect(-w / 2 - 4, -h, (w + 8) * paint, h * 2);
    ctx.clip();
  }
  if (m.brush) ctx.drawImage(tint(m.brush, color), -w / 2, -h / 2, w, h);
  else { ctx.fillStyle = color; ctx.fillRect(-w / 2, -h / 2, w, h); }
  ctx.restore();
}

/** Staggered two-line mono label ("A|B"), like `MetaRow`. */
function meta(ctx: Ctx, items: string, x: number, y: number, align: CanvasTextAlign, color: string = KIT.violet, size = 22) {
  mono(ctx, size);
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color;
  items.split("|").forEach((line, i) => ctx.fillText(line, x, y + i * size * 1.25));
}

function strip(ctx: Ctx, y: number, t: number, dir: 1 | -1, logo: HTMLImageElement | null, enter = 1) {
  if (enter <= 0) return;
  ctx.save();
  const w = SHORT_W * enter;
  const x0 = dir === 1 ? 0 : SHORT_W - w;
  ctx.beginPath();
  ctx.rect(x0, y, w, STRIP_H);
  ctx.clip();
  ctx.fillStyle = KIT.ink;
  ctx.fillRect(0, y, SHORT_W, STRIP_H);
  ctx.fillStyle = KIT.neon;
  ctx.fillRect(0, y, SHORT_W, 3);
  ctx.fillRect(0, y + STRIP_H - 3, SHORT_W, 3);
  const blink = 0.55 + 0.45 * Math.abs(Math.sin(t * 3));
  xt(ctx, 30);
  const word = "CUSTOM AT";
  const tag = "LIVE · FREE FIRE";
  const wW = ctx.measureText(word).width;
  mono(ctx, 18);
  const tW = ctx.measureText(tag).width;
  const unit = wW + tW + 150;
  const off = (((t * 80 * dir) % unit) + unit) % unit;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  for (let x = -unit + off; x < SHORT_W + unit; x += unit) {
    xt(ctx, 30);
    ctx.fillStyle = KIT.chrome;
    ctx.fillText(word, x, y + STRIP_H / 2 + 1);
    if (logo) ctx.drawImage(logo, x + wW + 22, y + 8, STRIP_H - 16, STRIP_H - 16);
    mono(ctx, 18);
    ctx.fillStyle = KIT.violet;
    ctx.fillText(tag, x + wW + 74, y + STRIP_H / 2 + 1);
    ctx.globalAlpha = blink;
    ctx.fillStyle = KIT.neon;
    ctx.fillRect(x + wW + tW + 98, y + STRIP_H / 2 - 5, 10, 10);
    ctx.globalAlpha = 1;
  }
  ctx.textBaseline = "alphabetic";
  // leading edge flash while it slides in
  if (enter < 1) { ctx.fillStyle = KIT.neon; ctx.fillRect(dir === 1 ? w - 6 : x0, y, 6, STRIP_H); }
  ctx.restore();
}

/**
 * One frame of the Short at `t` seconds after it starts: a ~2.6 s intro (red paint sweep, brushes
 * painting on, strips sliding in, titles slamming down) then endless loops (pulsing claws, embers,
 * light sweeps, scrolling strips). `t = Infinity` draws the finished still (PNG export).
 */
export function drawShort(ctx0: CanvasRenderingContext2D, c: ShortContent, m: ShortMedia, t: number) {
  const ctx = ctx0 as Ctx;
  const still = !Number.isFinite(t);
  const lt = still ? 0 : t; // time for loops
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = KIT.ink;
  ctx.fillRect(0, 0, SHORT_W, SHORT_H);
  const bottomH = SHORT_H - BAR_H - BOTTOM_Y;

  // ── stage: charcoal art with claws that breathe, embers rising ──
  const bgIn = ease(t, 0, 0.6);
  if (m.bg) {
    const z = 1 + (1 - bgIn) * 0.08;
    const zoomDraw = (y: number, h: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, SHORT_W, h);
      ctx.clip();
      const w2 = SHORT_W * z, h2 = h * z;
      drawCover(ctx, m.bg!, (SHORT_W - w2) / 2, y + (h - h2) / 2, w2, h2);
      ctx.restore();
    };
    ctx.globalAlpha = bgIn;
    zoomDraw(0, TOP_H);
    zoomDraw(BOTTOM_Y, SHORT_H - BOTTOM_Y);
    // claw glow pulse: the same art added on top, fading in and out
    ctx.globalAlpha = bgIn * (0.18 + 0.18 * Math.sin(lt * 2.4));
    ctx.globalCompositeOperation = "lighter";
    zoomDraw(0, TOP_H);
    zoomDraw(BOTTOM_Y, SHORT_H - BOTTOM_Y);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
  const shade = ctx.createLinearGradient(0, 0, 0, TOP_H);
  shade.addColorStop(0, "rgba(7,7,7,0.15)");
  shade.addColorStop(1, "rgba(7,7,7,0.55)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, SHORT_W, TOP_H);
  if (!still) {
    for (const e of EMBERS) {
      for (const [y0, h] of [[0, TOP_H], [BOTTOM_Y, bottomH]] as const) {
        const p = ((lt / e.dur + e.off) % 1 + 1) % 1;
        const y = y0 + h - p * h;
        const x = e.x * SHORT_W + Math.sin(p * Math.PI * 2) * 12 + e.drift * p;
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9 * bgIn;
        ctx.fillStyle = p < 0.5 ? KIT.booyah : KIT.neon;
        ctx.fillRect(x, y, e.s, e.s);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ── top: logo, meta, player photo, quote panel, name on a brush bar ──
  const logoIn = back(t, 0.25, 0.5);
  if (m.logo && logoIn > 0) {
    ctx.save();
    ctx.translate(82, 76);
    ctx.rotate((1 - logoIn) * -1.2);
    ctx.scale(logoIn, logoIn);
    ctx.drawImage(m.logo, -54, -54, 108, 108);
    ctx.restore();
  }
  const metaIn = ease(t, 0.35, 0.5);
  if (metaIn > 0) {
    ctx.globalAlpha = metaIn;
    meta(ctx, "CUSTOM AT 2026|HIGHLIGHT TUYỂN THỦ", SHORT_W - 30 + (1 - metaIn) * 60, 52, "right");
    ctx.globalAlpha = 1;
  }

  brushBar(ctx, m, -40, 250, 560, 120, -0.1, KIT.neonDeep, ease(t, 0.5, 0.45));
  const qx = 470, qy = 120, qw = 580, qh = 246;
  const photoIn = ease(t, 0.65, 0.6);
  if (m.photo && photoIn > 0) {
    const h = TOP_H - 40;
    // the photo stands clear of the AT logo (top-left) and close to the "ĐÔI LỜI" panel
    const w = Math.min(PHOTO_MAX_W, (m.photo.naturalWidth / m.photo.naturalHeight) * h);
    const px = photoX(w, qx);
    const breathe = 1 + Math.sin(lt * 1.6) * 0.008;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, SHORT_W, TOP_H);
    ctx.clip();
    ctx.globalAlpha = photoIn;
    ctx.translate(px + w / 2, TOP_H);
    ctx.scale(breathe, breathe);
    ctx.translate(-(px + w / 2) - (1 - photoIn) * 80, -TOP_H + (1 - photoIn) * 40);
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 28;
    drawCover(ctx, m.photo, px, TOP_H - h, w, h, 0.5, 1);
    ctx.restore();
  }

  const teamIn = back(t, 0.9, 0.5);
  if (m.team && teamIn > 0) teamLogo(ctx, m.team, teamIn);

  const qIn = ease(t, 0.55, 0.55);
  if (qIn > 0) {
    ctx.save();
    ctx.translate((1 - qIn) * 120, 0);
    ctx.globalAlpha = qIn;
    ctx.fillStyle = KIT.panel;
    ctx.fillRect(qx, qy, qw, qh);
    ctx.strokeStyle = KIT.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(qx + 1, qy + 1, qw - 2, qh - 2);
    ctx.fillStyle = KIT.neon;
    const edge = qh * ease(t, 0.7, 0.4);
    ctx.fillRect(qx, qy, 8, edge);
    mono(ctx, 18);
    ctx.textAlign = "left";
    ctx.fillStyle = KIT.violet;
    ctx.fillText("ĐÔI LỜI", qx + 30, qy + 38);
    ctx.fillStyle = KIT.line;
    ctx.fillRect(qx + 130, qy + 31, (qw - 160) * ease(t, 0.8, 0.5), 2);
    let size = 50;
    let lines: string[] = [];
    for (; size >= 26; size -= 2) {
      xt(ctx, size, "normal", 800);
      lines = wrapLines(ctx, c.quote.toUpperCase(), qw - 70);
      if (lines.length * size * 1.15 <= qh - 76) break;
    }
    const lh = size * 1.15;
    const top = qy + 58 + (qh - 70 - lines.length * lh) / 2 + size * 0.85;
    lines.forEach((l, i) => {
      const li = ease(t, 0.85 + i * 0.12, 0.45);
      ctx.globalAlpha = qIn * li;
      ctx.fillStyle = KIT.chrome;
      ctx.fillText(l, qx + 30 + (1 - li) * 40, top + i * lh);
    });
    ctx.restore();
  }

  if (c.name.trim()) {
    brushBar(ctx, m, 450, TOP_H - 92, 610, 82, 0, KIT.brush, ease(t, 1.0, 0.4));
    const nIn = back(t, 1.25, 0.45);
    if (nIn > 0) {
      const name = c.name.toUpperCase();
      fit(ctx, name, 520, 50, (s) => xt(ctx, s));
      ctx.save();
      ctx.translate(495, TOP_H - 50);
      const sc = 1 + (1 - nIn) * 0.6;
      ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, nIn * 1.4);
      ctx.fillStyle = KIT.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(name, 0, 0);
      ctx.restore();
    }
  }

  // ── strips + video ──
  strip(ctx, TOP_H + 3, lt, 1, m.logo, ease(t, 0.3, 0.5));
  const vIn = ease(t, 0.45, 0.55);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, VIDEO_Y, SHORT_W, VIDEO_H);
  if (vIn > 0) {
    ctx.save();
    // opens from the centre line like a shutter
    const hh = VIDEO_H * vIn;
    ctx.beginPath();
    ctx.rect(0, VIDEO_Y + (VIDEO_H - hh) / 2, SHORT_W, hh);
    ctx.clip();
    if (m.video && m.video.readyState >= 2) drawCover(ctx, m.video, 0, VIDEO_Y, SHORT_W, VIDEO_H);
    else {
      ctx.textAlign = "center";
      mono(ctx, 30);
      ctx.fillStyle = KIT.chromeDim;
      ctx.fillText("GẮN VIDEO HIGHLIGHT VÀO ĐÂY", SHORT_W / 2, VIDEO_Y + VIDEO_H / 2 + 10);
    }
    ctx.restore();
    if (vIn < 1) {
      ctx.fillStyle = KIT.neon;
      ctx.fillRect(0, VIDEO_Y + (VIDEO_H - hh) / 2 - 2, SHORT_W, 4);
      ctx.fillRect(0, VIDEO_Y + (VIDEO_H + hh) / 2 - 2, SHORT_W, 4);
    }
  }
  // red corner brackets on the clip
  const cb = 46 * ease(t, 0.9, 0.4);
  if (cb > 0) {
    ctx.strokeStyle = KIT.neon;
    ctx.lineWidth = 5;
    for (const [x, y, dx, dy] of [[14, VIDEO_Y + 14, 1, 1], [SHORT_W - 14, VIDEO_Y + 14, -1, 1], [14, VIDEO_Y + VIDEO_H - 14, 1, -1], [SHORT_W - 14, VIDEO_Y + VIDEO_H - 14, -1, -1]] as const) {
      ctx.beginPath();
      ctx.moveTo(x, y + dy * cb);
      ctx.lineTo(x, y);
      ctx.lineTo(x + dx * cb, y);
      ctx.stroke();
    }
  }
  strip(ctx, STRIP2_Y, lt, -1, m.logo, ease(t, 0.4, 0.5));

  // ── bottom: decoration, HIGHLIGHT, slogan on a brush bar ──
  const fade = ctx.createLinearGradient(0, BOTTOM_Y, 0, SHORT_H - BAR_H);
  fade.addColorStop(0, "rgba(7,7,7,0.35)");
  fade.addColorStop(1, "rgba(7,7,7,0.1)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, BOTTOM_Y, SHORT_W, bottomH);
  const decoIn = ease(t, 1.1, 0.7);
  if (m.deco && decoIn > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, BOTTOM_Y, SHORT_W, bottomH);
    ctx.clip();
    const h = bottomH * 0.8;
    const w = (m.deco.naturalWidth / m.deco.naturalHeight) * h;
    ctx.globalAlpha = 0.9 * decoIn;
    ctx.drawImage(m.deco, (SHORT_W - w) / 2, BOTTOM_Y + 20 + (1 - decoIn) * 60 + Math.sin(lt * 1.3) * 6, w, h);
    ctx.restore();
  }
  const bmIn = ease(t, 1.0, 0.5);
  if (bmIn > 0) {
    ctx.globalAlpha = bmIn;
    meta(ctx, "CUSTOM AT|MÙA GIẢI 2026", 40 - (1 - bmIn) * 60, BOTTOM_Y + 60, "left");
    meta(ctx, "FREE FIRE|CUSTOM ROOM", SHORT_W - 40 + (1 - bmIn) * 60, BOTTOM_Y + 60, "right");
    ctx.globalAlpha = 1;
  }

  const hl = c.highlight.toUpperCase();
  const hs = fit(ctx, hl, SHORT_W - 100, 180, (s) => xt(ctx, s));
  const hy = BOTTOM_Y + 250;
  const hIn = back(t, 1.3, 0.5);
  if (hIn > 0) {
    // slams down from big, with a short screen shake on impact
    const impact = still ? 0 : Math.max(0, 1 - (t - 1.62) / 0.3);
    const shake = t > 1.62 ? Math.sin(t * 90) * 10 * impact : 0;
    ctx.save();
    ctx.translate(SHORT_W / 2 + shake, hy + hs * 0.36);
    const sc = 1 + (1 - hIn) * 1.4;
    ctx.scale(sc, sc);
    ctx.globalAlpha = Math.min(1, hIn * 1.5);
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = KIT.chrome;
    ctx.fillText(hl, 0, 0);
    ctx.restore();
    // light sweep across the letters every 3.2 s
    if (!still && t > SHORT_INTRO) {
      const ph = ((lt - SHORT_INTRO) % 3.2) / 1.1;
      if (ph < 1) {
        ctx.save();
        xt(ctx, hs);
        ctx.textAlign = "center";
        const sx = -200 + ph * (SHORT_W + 400);
        const g = ctx.createLinearGradient(sx - 120, 0, sx + 120, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, "rgba(255,255,255,0.95)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.globalCompositeOperation = "source-atop";
        ctx.fillText(hl, SHORT_W / 2, hy + hs * 0.36);
        ctx.restore();
      }
    }
    // impact flash
    if (impact > 0 && t > 1.62) {
      ctx.globalAlpha = impact * 0.35;
      ctx.fillStyle = KIT.neon;
      ctx.fillRect(0, BOTTOM_Y, SHORT_W, bottomH);
      ctx.globalAlpha = 1;
    }
  }

  const sl = c.slogan.map((s) => s.trim()).filter(Boolean);
  const half = Math.ceil(sl.length / 2);
  const first = sl.slice(0, half).join(" ").toUpperCase();
  const second = sl.slice(half).join(" ").toUpperCase();
  const s1 = ease(t, 1.7, 0.5);
  if (first && s1 > 0) {
    fit(ctx, first, SHORT_W - 140, 66, (s) => xt(ctx, s));
    ctx.save();
    ctx.globalAlpha = s1;
    ctx.textAlign = "center";
    ctx.fillStyle = KIT.chrome;
    ctx.fillText(first, SHORT_W / 2, hy + 150 + (1 - s1) * 50);
    ctx.restore();
  }
  if (second) {
    const wob = still ? 0 : Math.sin(lt * 2) * 0.008;
    brushBar(ctx, m, 40, hy + 185, SHORT_W - 80, 130, -0.03 + wob, KIT.brush, ease(t, 1.9, 0.45));
    const s2 = back(t, 2.15, 0.45);
    if (s2 > 0) {
      fit(ctx, second, SHORT_W - 200, 78, (s) => xt(ctx, s));
      ctx.save();
      ctx.translate(SHORT_W / 2, hy + 250);
      ctx.rotate(-0.03 + wob);
      const sc = 1 + (1 - s2) * 0.5;
      ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, s2 * 1.4);
      ctx.fillStyle = KIT.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(second, 0, 2);
      ctx.restore();
    }
  }

  // ── bottom bar ──
  const barIn = ease(t, 0.2, 0.5);
  const by = SHORT_H - BAR_H + (1 - barIn) * BAR_H;
  ctx.fillStyle = KIT.ink;
  ctx.fillRect(0, by, SHORT_W, BAR_H);
  ctx.fillStyle = KIT.line;
  ctx.fillRect(0, by, SHORT_W, 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  mono(ctx, 19);
  ctx.fillStyle = KIT.chromeDim;
  ctx.fillText(`▶ ${c.barLeft.toUpperCase()}`, 24, by + BAR_H / 2 + 1, 600);
  const cta = ease(t, 2.3, 0.35);
  // the call-to-action pulses after the intro
  const pulse = still || t < SHORT_INTRO ? 1 : 1 + Math.max(0, Math.sin(lt * 4)) * 0.04;
  ctx.save();
  ctx.translate(855, by + BAR_H / 2);
  ctx.scale(pulse, pulse);
  ctx.translate(-855, -(by + BAR_H / 2));
  brushBar(ctx, m, 650, by + 6, 410, BAR_H - 12, 0, KIT.brush, cta);
  if (cta > 0.6) {
    ctx.textAlign = "center";
    const br = c.barRight.toUpperCase();
    fit(ctx, br, 340, 34, (s) => xt(ctx, s));
    ctx.fillStyle = KIT.ink;
    ctx.fillText(br, 855, by + BAR_H / 2 + 1);
  }
  ctx.restore();

  // ── intro paint sweep: a red dry-brush band runs down the whole frame ──
  if (!still && t < 0.9) {
    const p = t / 0.9;
    const y = -400 + p * (SHORT_H + 800);
    brushBar(ctx, m, -200, y - 160, SHORT_W + 400, 320, -0.18, KIT.brush);
    brushBar(ctx, m, -200, y - 60, SHORT_W + 400, 120, -0.18, KIT.ink);
    // charcoal still covering what the band has not reached yet
    ctx.fillStyle = KIT.ink;
    ctx.beginPath();
    ctx.moveTo(0, SHORT_H);
    ctx.lineTo(SHORT_W, SHORT_H);
    ctx.lineTo(SHORT_W, y + 40 - 0.18 * SHORT_W * 0.5 + 60);
    ctx.lineTo(0, y + 40 + 0.18 * SHORT_W * 0.5 + 60);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Best recording format this browser offers (MP4 first, YouTube takes both). */
export function pickRecorderType(): { mime: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options: [string, "mp4" | "webm"][] = [
    ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "mp4"],
    ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9,opus", "webm"],
    ["video/webm;codecs=vp8,opus", "webm"],
    ["video/webm", "webm"],
  ];
  for (const [mime, ext] of options) if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  return null;
}
