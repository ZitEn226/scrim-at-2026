import { ANIM_LOOP, TPL_H, TPL_W, buildFx, drawAmbient, type FxAssets } from "./scoreboard-fx";
import { TIME_SLOTS, championOf, findLogo, type ScoreboardData } from "./scoreboard-types";

/** Pixel geometry of the template (measured from the 1121×1403 poster). */
export { ANIM_LOOP, TPL_H, TPL_W, buildFx };

const GREEN = "#38ff12";
const GREEN_GLOW = "rgba(56,255,18,0.85)";
const WHITE = "#ffffff";
const INK = "#030803";

const ROW_Y = [
  487.5, 543, 597, 651, 703, 755, 807, 859.5, 912.5, 964, 1015.5, 1067, 1119, 1171, 1223,
];
const ROW_H = 46;
const LOGO_X = 508;
const LOGO_R = 16;
const NAME_X = 538;
const NAME_MAX = 218;
const COL = { booyah: 822, kill: 920.5, points: 1021 };
const COL_W = 80;

const MATCH_CIRCLE = { x: 78, r: 15, y: [527.5, 634.5, 744.5, 852.5] };
const MATCH_NAME = { x: 108, y: [539, 646, 756.5, 864], maxW: 268 };

const MVP_CIRCLE = { x: 283.5, y: 975.5, r: 70 };
const MVP_DASH_Y = [1080, 1116, 1157, 1207];
const MVP_VALUE_X = 262;
const MVP_VALUE_MAX = 108;

const DATE_BOX = { x0: 167, y0: 381, x1: 350, y1: 409 };
const CHIPS: Array<[number, number]> = [
  [563, 628],
  [644, 710],
  [725, 790],
  [806, 871],
  [887, 952],
  [969, 1050],
];
const CHIP_Y0 = 379;
const CHIP_Y1 = 413;

export const FONT = '"Barlow Condensed"';

export interface RenderAssets {
  base: HTMLImageElement;
  images: Map<string, HTMLImageElement>;
  /** Ambient effect layers; without them only the intro animates. */
  fx?: FxAssets | undefined;
}

/* ---------------- timeline helpers ---------------- */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const prog = (time: number, start: number, dur: number) => clamp01((time - start) / dur);

/** Total length (seconds) of the GIF intro + shine; after this the board is final. */
export const ANIM_INTRO = 2.6;
export const ANIM_SHINE_END = 3.8;

const TAU = Math.PI * 2;
/** 0..1 pulse, period p (seconds). */
const pulseWave = (t: number, p: number) => 0.5 - 0.5 * Math.cos((TAU * t) / p);

/* ---------------- drawing helpers ---------------- */

export function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  maxW: number,
  min = 12,
) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (s > min && ctx.measureText(text).width > maxW) {
    s -= 1;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
  return s;
}

export function upper(text: string) {
  return text.toLocaleUpperCase("vi-VN");
}

export function initials(name: string) {
  const clean = name.trim();
  if (!clean) return "";
  const words = clean.split(/\s+/);
  if (words.length > 1) return upper((words[0]?.[0] ?? "") + (words[1]?.[0] ?? ""));
  return upper(clean.slice(0, 2));
}

export function drawCircleImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  label: string,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.clip();
  if (img && img.naturalWidth > 0) {
    const s = Math.max((r * 2) / img.naturalWidth, (r * 2) / img.naturalHeight);
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  } else if (label) {
    ctx.fillStyle = GREEN;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitFont(ctx, label, 800, Math.round(r * 0.95), r * 1.6, 8);
    ctx.fillText(label, cx, cy + r * 0.04);
  }
  ctx.restore();
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    weight?: number | undefined;
    size: number;
    color: string;
    align?: CanvasTextAlign | undefined;
    maxW?: number | undefined;
    glow?: string | undefined;
    glowBlur?: number | undefined;
    min?: number | undefined;
  },
) {
  ctx.save();
  ctx.textAlign = opts.align ?? "left";
  ctx.textBaseline = "middle";
  if (opts.maxW) fitFont(ctx, text, opts.weight ?? 700, opts.size, opts.maxW, opts.min);
  else ctx.font = `${opts.weight ?? 700} ${opts.size}px ${FONT}`;
  if (opts.glow) {
    ctx.shadowColor = opts.glow;
    ctx.shadowBlur = opts.glowBlur ?? 10;
  }
  ctx.fillStyle = opts.color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---------------- main render ---------------- */

/**
 * Draws the scoreboard. `time` is in seconds on the animation timeline;
 * pass `Infinity` (default) for the final static board.
 */
export function renderScoreboard(
  ctx: CanvasRenderingContext2D,
  data: ScoreboardData,
  assets: RenderAssets,
  time = Infinity,
) {
  const final = !Number.isFinite(time);
  ctx.save();
  ctx.clearRect(0, 0, TPL_W, TPL_H);
  ctx.drawImage(assets.base, 0, 0, TPL_W, TPL_H);
  if (!final && assets.fx) drawAmbient(ctx, assets.fx, time);

  const img = (src: string | null) => (src ? assets.images.get(src) : undefined);

  /* ----- date ----- */
  {
    const p = final ? 1 : easeOutCubic(prog(time, 0.05, 0.35));
    ctx.fillStyle = INK;
    ctx.fillRect(DATE_BOX.x0, DATE_BOX.y0, DATE_BOX.x1 - DATE_BOX.x0, DATE_BOX.y1 - DATE_BOX.y0);
    if (data.date.trim() && p > 0) {
      ctx.save();
      ctx.globalAlpha = p;
      const text = data.date.replace(/\s*\/\s*/g, " / ");
      drawText(ctx, text, (DATE_BOX.x0 + DATE_BOX.x1) / 2, (DATE_BOX.y0 + DATE_BOX.y1) / 2 + 1 + (1 - p) * 8, {
        weight: 700,
        size: 26,
        color: WHITE,
        align: "center",
        maxW: DATE_BOX.x1 - DATE_BOX.x0 - 12,
      });
      ctx.restore();
    }
  }

  /* ----- time slot chip ----- */
  if (data.timeSlot) {
    const idx = TIME_SLOTS.indexOf(data.timeSlot);
    const chip = CHIPS[idx];
    if (chip) {
      const [x0, x1] = chip;
      const p = final ? 1 : easeOutCubic(prog(time, 0.15, 0.4));
      const pulse = final ? 1 : 0.6 + 0.4 * pulseWave(time, 1.2);
      const w = x1 - x0 - 4;
      const h = CHIP_Y1 - CHIP_Y0 - 4;
      const cx = (x0 + x1) / 2;
      ctx.save();
      ctx.globalAlpha = p;
      ctx.shadowColor = GREEN_GLOW;
      ctx.shadowBlur = 16 * pulse;
      roundRectPath(ctx, cx - (w * (0.6 + 0.4 * p)) / 2, CHIP_Y0 + 2, w * (0.6 + 0.4 * p), h, h / 2);
      ctx.fillStyle = GREEN;
      ctx.fill();
      ctx.restore();
      if (p > 0.3) {
        ctx.save();
        ctx.globalAlpha = clamp01((p - 0.3) / 0.7);
        drawText(ctx, data.timeSlot, cx, (CHIP_Y0 + CHIP_Y1) / 2 + 1, {
          weight: 800,
          size: 22,
          color: INK,
          align: "center",
        });
        ctx.restore();
      }
    }
  }

  /* ----- scan line over the table during intro ----- */
  if (!final) {
    const sp = prog(time, 0.1, 1.7);
    if (sp > 0 && sp < 1) {
      const y = 462 + easeOutCubic(sp) * (1250 - 462);
      const a = Math.sin(sp * Math.PI);
      ctx.save();
      const grad = ctx.createLinearGradient(0, y - 40, 0, y + 4);
      grad.addColorStop(0, "rgba(56,255,18,0)");
      grad.addColorStop(1, `rgba(56,255,18,${0.28 * a})`);
      ctx.fillStyle = grad;
      ctx.fillRect(405, y - 40, 665, 44);
      ctx.fillStyle = `rgba(190,255,170,${0.9 * a})`;
      ctx.shadowColor = GREEN_GLOW;
      ctx.shadowBlur = 14;
      ctx.fillRect(405, y, 665, 2);
      ctx.restore();
    }
  }

  /* ----- team rows ----- */
  data.teams.slice(0, ROW_Y.length).forEach((team, i) => {
    const y = ROW_Y[i] ?? 0;
    const start = 0.3 + i * 0.075;
    const p = final ? 1 : easeOutCubic(prog(time, start, 0.5));
    if (p <= 0) return;
    const count = final ? 1 : easeOutCubic(prog(time, start + 0.1, 0.7));
    const dx = (1 - p) * 70;
    ctx.save();
    ctx.globalAlpha = p;

    // logo
    const lp = final ? 1 : easeOutBack(prog(time, start + 0.05, 0.4));
    if (lp > 0) {
      drawCircleImage(ctx, img(team.logo), initials(team.name), LOGO_X, y, LOGO_R * Math.max(0.01, lp));
    }

    // name
    drawText(ctx, upper(team.name), NAME_X + dx, y + 1, {
      weight: 700,
      size: 27,
      color: WHITE,
      maxW: NAME_MAX,
      min: 14,
    });

    // numbers
    const n = (v: number) => String(Math.round(v * count));
    drawText(ctx, n(team.booyah), COL.booyah + dx, y + 1, {
      weight: 800,
      size: 30,
      color: GREEN,
      align: "center",
      maxW: COL_W,
    });
    drawText(ctx, n(team.kills), COL.kill + dx, y + 1, {
      weight: 800,
      size: 30,
      color: WHITE,
      align: "center",
      maxW: COL_W,
    });
    drawText(ctx, n(team.points), COL.points + dx, y + 1, {
      weight: 800,
      size: 31,
      color: GREEN,
      align: "center",
      maxW: COL_W,
      glow: i < 3 ? "rgba(56,255,18,0.55)" : undefined,
      glowBlur: 8,
    });
    ctx.restore();
  });

  /* ----- match booyah winners ----- */
  for (let j = 0; j < 4; j++) {
    const name = (data.matches[j] ?? "").trim();
    const y = MATCH_NAME.y[j] ?? 0;
    // hide the template dash
    ctx.fillStyle = INK;
    ctx.fillRect(MATCH_NAME.x - 2, y - 5, 20, 10);
    if (!name) continue;
    const start = 0.4 + j * 0.16;
    const p = final ? 1 : easeOutCubic(prog(time, start, 0.5));
    if (p <= 0) continue;
    ctx.save();
    ctx.globalAlpha = p;
    const lp = final ? 1 : easeOutBack(prog(time, start, 0.45));
    drawCircleImage(
      ctx,
      img(findLogo(data.teams, name)),
      initials(name),
      MATCH_CIRCLE.x,
      MATCH_CIRCLE.y[j] ?? 0,
      MATCH_CIRCLE.r * Math.max(0.01, lp),
    );
    drawText(ctx, upper(name), MATCH_NAME.x - (1 - p) * 30, y, {
      weight: 700,
      size: 19,
      color: WHITE,
      maxW: MATCH_NAME.maxW,
      min: 11,
    });
    ctx.restore();
  }

  /* ----- MVP / TOP 1 panel ----- */
  {
    const mvp = data.mvp;
    const champ = data.template === "top1" ? championOf(data.teams) : null;
    const start = 1.25;
    const ap = final ? 1 : easeOutBack(prog(time, start, 0.55));
    const avatar =
      data.template === "top1"
        ? img(champ?.logo ?? null)
        : (img(mvp.avatar) ?? img(findLogo(data.teams, mvp.team)));
    const label = data.template === "top1" ? initials(champ?.name ?? "") : initials(mvp.team || mvp.player);
    if ((avatar || label) && ap > 0) {
      const glowP = final ? 0.6 : 0.3 + 0.6 * pulseWave(time, 1.2);
      ctx.save();
      ctx.shadowColor = GREEN_GLOW;
      ctx.shadowBlur = 26 * glowP;
      ctx.beginPath();
      ctx.arc(MVP_CIRCLE.x, MVP_CIRCLE.y, MVP_CIRCLE.r * ap, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.restore();
      drawCircleImage(ctx, avatar, label, MVP_CIRCLE.x, MVP_CIRCLE.y, MVP_CIRCLE.r * Math.max(0.01, ap));
    }

    const vals: Array<{ text: string; size: number; color: string; num?: boolean }> =
      data.template === "top1"
        ? champ
          ? [
              { text: upper(champ.name), size: 22, color: WHITE },
              { text: String(champ.booyah), size: 26, color: GREEN, num: true },
              { text: String(champ.kills), size: 36, color: GREEN, num: true },
              { text: String(champ.points), size: 36, color: GREEN, num: true },
            ]
          : []
        : [
            { text: upper(mvp.player), size: 22, color: WHITE },
            { text: upper(mvp.team), size: 22, color: WHITE },
            { text: mvp.kills, size: 36, color: GREEN, num: true },
            { text: mvp.damage, size: 36, color: GREEN, num: true },
          ];
    vals.forEach((v, k) => {
      const y = MVP_DASH_Y[k] ?? 0;
      if (!v.text.trim()) return;
      ctx.fillStyle = INK;
      ctx.fillRect(276, y - 6, 34, 12);
      const p = final ? 1 : easeOutCubic(prog(time, start + 0.2 + k * 0.12, 0.5));
      if (p <= 0) return;
      let text = v.text;
      if (v.num && !final) {
        const num = Number(v.text.replace(/[^\d.]/g, ""));
        if (Number.isFinite(num) && num > 0) {
          const c = easeOutCubic(prog(time, start + 0.25 + k * 0.12, 0.9));
          text = String(Math.round(num * c));
        }
      }
      ctx.save();
      ctx.globalAlpha = p;
      drawText(ctx, text, MVP_VALUE_X + (1 - p) * 30, y + 1, {
        weight: v.num ? 800 : 700,
        size: v.size,
        color: v.color,
        maxW: MVP_VALUE_MAX,
        min: 11,
        glow: v.num ? "rgba(56,255,18,0.5)" : undefined,
        glowBlur: 8,
      });
      ctx.restore();
    });
  }

  /* ----- top-3 rows shine (repeats each half loop) ----- */
  if (!final) {
    for (const shineStart of [ANIM_INTRO + 0.1, ANIM_INTRO + 3.3]) {
      const rp = prog(time, shineStart, 1.0);
      if (rp <= 0 || rp >= 1) continue;
      const n = Math.min(3, data.teams.length);
      for (let i = 0; i < n; i++) {
        const y = ROW_Y[i] ?? 0;
        const lp = clamp01((rp - i * 0.12) / 0.76);
        if (lp <= 0 || lp >= 1) continue;
        const bx = 400 + easeOutCubic(lp) * 760;
        ctx.save();
        ctx.beginPath();
        ctx.rect(486, y - ROW_H / 2, 580, ROW_H);
        ctx.clip();
        const grad = ctx.createLinearGradient(bx - 70, 0, bx + 70, 0);
        grad.addColorStop(0, "rgba(120,255,90,0)");
        grad.addColorStop(0.5, "rgba(150,255,120,0.22)");
        grad.addColorStop(1, "rgba(120,255,90,0)");
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = grad;
        ctx.fillRect(bx - 70, y - ROW_H / 2, 140, ROW_H);
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

/* ---------------- assets ---------------- */

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("Không tải được ảnh"));
    im.src = src;
  });
}

export async function loadFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  const sample = "ĐẠI TRẬN Ưư 0123456789";
  await Promise.all(
    [600, 700, 800].map((w) => document.fonts.load(`${w} 24px ${FONT}`, sample).catch(() => undefined)),
  );
}

/** Collects every image (logos, avatar) referenced by the data. */
export function imageSources(data: ScoreboardData): string[] {
  const list = data.teams.map((t) => t.logo).filter(Boolean) as string[];
  if (data.mvp.avatar) list.push(data.mvp.avatar);
  return Array.from(new Set(list));
}
