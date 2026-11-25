/**
 * Landscape (1920×1080) scoreboard renderer for OBS live.
 *
 * Timeline (seconds):
 *   0.0 – 1.6  transition: energy gathers, lightning converges, the CUSTOM AT
 *              logo bursts in at the centre, the poster is revealed through an
 *              expanding shockwave, then the logo flies to its spot.
 *   1.6 – 4.0  the data fills in (rows, matches, MVP/champion slam).
 *   4.0 – ∞    finished board with looping effects.
 * `time = Infinity` draws the clean static board (PNG export).
 */
import {
  drawCircleImage,
  drawText,
  initials,
  roundRectPath,
  upper,
} from "@/lib/scoreboard-render";
import { TIME_SLOTS, championOf, findLogo, type ScoreboardData } from "@/lib/scoreboard-types";

import {
  L_LOOP,
  TAU,
  clamp01,
  cyc,
  drawBolt,
  drawForkedBolt,
  drawLandAmbient,
  drawLogo,
  drawSpotBack,
  drawSpotFront,
  drawSpotLabel,
  easeInOutCubic,
  easeOutCubic,
  mulberry32,
  prog,
  strikeEnv,
  wave,
  type LandFx,
} from "./fx";
import {
  CHIPS,
  CHIP_Y0,
  CHIP_Y1,
  COLS,
  COL_W,
  DATE_BOX,
  LH,
  LOGO_C,
  LW,
  MATCH_CIRCLES,
  MATCH_NAME_MAX,
  MATCH_NAME_X,
  MATCH_R,
  NAME_MAX,
  NAME_X,
  ROW_H,
  ROW_LOGO,
  ROW_Y,
  SPOT_CIRCLE,
  SPOT_VALUE_MAX,
  SPOT_VALUE_RIGHT,
  SPOT_VALUE_Y,
  TABLE,
  TEAM_CELL,
} from "./geometry";

export { LW, LH, L_LOOP };

/** End of the opening transition (logo has landed, data starts). */
export const L_DATA_START = 1.6;
/** After this the board is complete and only loops. */
export const L_INTRO = 4;
/** When a live update arrives, replay from here (skips the logo transition). */
export const L_UPDATE_REPLAY = L_DATA_START - 0.01;

const GREEN = "#38ff12";
const WHITE = "#ffffff";
const INK = "#030803";
const MVP_AT = L_DATA_START + 1.2;

export interface LandAssets {
  base: HTMLImageElement;
  images: Map<string, HTMLImageElement>;
  fx?: LandFx | undefined;
  /** Offscreen canvas used during the reveal. */
  scene?: HTMLCanvasElement | undefined;
}

const easeOutBack = (t: number) => {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export function renderLandscape(
  ctx: CanvasRenderingContext2D,
  data: ScoreboardData,
  assets: LandAssets,
  time = Infinity,
) {
  ctx.save();
  if (!Number.isFinite(time) || !assets.fx) {
    drawScene(ctx, data, assets, Infinity);
    ctx.restore();
    return;
  }
  const t = Math.max(0, time);
  if (t >= 1.5 || !assets.scene) {
    drawScene(ctx, data, assets, t);
  } else {
    drawTransition(ctx, data, assets, t);
  }
  // the flying logo (on top of everything until it lands)
  if (t < L_DATA_START) drawIntroLogo(ctx, assets.fx, t);
  ctx.restore();
}

/* ---------------- opening transition ---------------- */

const REVEAL_START = 0.7;
const REVEAL_DUR = 0.8;

function drawTransition(ctx: CanvasRenderingContext2D, data: ScoreboardData, assets: LandAssets, t: number) {
  const cx = LW / 2;
  const cy = LH / 2;
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, LW, LH);

  // charging: radial glow + bolts from the corners converging on the centre
  const charge = prog(t, 0, 0.7);
  {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const r = 120 + 500 * charge;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(160,255,120,${0.5 * charge})`);
    g.addColorStop(0.35, `rgba(56,255,18,${0.22 * charge})`);
    g.addColorStop(1, "rgba(56,255,18,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, LW, LH);
    ctx.restore();
    const corners: Array<[number, number]> = [
      [0, 0],
      [LW, 0],
      [0, LH],
      [LW, LH],
      [LW / 2, -20],
      [LW / 2, LH + 20],
    ];
    corners.forEach(([x, y], i) => {
      const start = 0.05 + i * 0.07;
      const p = (t - start) / 0.32;
      const env = strikeEnv(p);
      if (env <= 0) return;
      const rand = mulberry32(400 + i * 17 + Math.floor(t * 20));
      drawForkedBolt(ctx, rand, x, y, cx + (rand() - 0.5) * 40, cy + (rand() - 0.5) * 40, {
        disp: 260,
        width: 3,
        alpha: env,
        forks: 3,
      });
    });
  }

  // poster revealed through an expanding shockwave, with a slight zoom-out
  const rp = easeInOutCubic(prog(t, REVEAL_START, REVEAL_DUR));
  if (rp > 0 && assets.scene) {
    const sg = assets.scene.getContext("2d")!;
    drawScene(sg, data, assets, t);
    const R = rp * 1200;
    const zoom = 1.14 - 0.14 * easeOutCubic(rp);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.scale(zoom, zoom);
    ctx.drawImage(assets.scene, -cx, -cy);
    ctx.restore();
    // shockwave edge
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const [w, c] of [
      [70, "rgba(56,255,18,0.18)"],
      [24, "rgba(110,255,70,0.55)"],
      [6, "rgba(255,255,255,0.95)"],
    ] as const) {
      ctx.lineWidth = w * (1 - rp * 0.5);
      ctx.strokeStyle = c;
      ctx.globalAlpha = 1 - rp * 0.6;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    // glitch slices just after the burst
    if (t > REVEAL_START && t < REVEAL_START + 0.35) {
      const rand = mulberry32(Math.floor(t * 40));
      for (let i = 0; i < 7; i++) {
        const y = rand() * LH;
        const h = 8 + rand() * 40;
        const off = (rand() - 0.5) * 80;
        ctx.drawImage(ctx.canvas, 0, y, LW, h, off, y, LW, h);
      }
    }
  }

  // white-green flash at the burst
  const flash = t >= REVEAL_START - 0.05 ? Math.max(0, 1 - (t - (REVEAL_START - 0.05)) / 0.45) : 0;
  if (flash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(200,255,180,${0.6 * flash * flash})`;
    ctx.fillRect(0, 0, LW, LH);
    ctx.restore();
  }
}

/** Big logo that bursts in at the centre, spins, then flies to its place. */
function drawIntroLogo(ctx: CanvasRenderingContext2D, fx: LandFx, t: number) {
  const appear = prog(t, 0.25, 0.55);
  if (appear <= 0) return;
  const fly = easeInOutCubic(prog(t, 1.0, 0.6));
  const big = 2.3 * easeOutBack(appear);
  const scale = big + (1 - big) * fly;
  const x = LW / 2 + (LOGO_C.x - LW / 2) * fly;
  const y = LH / 2 + (LOGO_C.y - LH / 2) * fly;
  const angle = TAU * easeInOutCubic(prog(t, 0.25, 0.9));
  // halo behind
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const hr = 110 * scale;
  const g = ctx.createRadialGradient(x, y, 0, x, y, hr);
  g.addColorStop(0, `rgba(120,255,80,${0.55 * (1 - fly * 0.6)})`);
  g.addColorStop(1, "rgba(56,255,18,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - hr, y - hr, hr * 2, hr * 2);
  ctx.restore();
  drawLogo(ctx, fx, x, y, angle >= TAU - 0.001 ? 0 : angle, scale, null);
  // landing impact
  const land = prog(t, 1.55, 0.3);
  if (land > 0 && land < 1) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = `rgba(150,255,110,${0.8 * (1 - land)})`;
    ctx.lineWidth = 4 * (1 - land) + 1;
    ctx.beginPath();
    ctx.arc(LOGO_C.x, LOGO_C.y, 70 + land * 90, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

/* ---------------- the board ---------------- */

function drawScene(ctx: CanvasRenderingContext2D, data: ScoreboardData, assets: LandAssets, time: number) {
  const final = !Number.isFinite(time);
  const t = time;
  ctx.clearRect(0, 0, LW, LH);
  ctx.drawImage(assets.base, 0, 0, LW, LH);
  if (!final && assets.fx) drawLandAmbient(ctx, assets.fx, t, { hideLogo: t < L_DATA_START + 0.02 });

  const img = (src: string | null) => (src ? assets.images.get(src) : undefined);
  const P = (start: number, dur: number) => (final ? 1 : easeOutCubic(prog(t, start, dur)));
  const D = L_DATA_START;

  /* date */
  {
    const p = P(D, 0.4);
    if (data.date.trim() && p > 0) {
      ctx.save();
      ctx.globalAlpha = p;
      drawText(ctx, data.date.replace(/\s*\/\s*/g, " / "), (DATE_BOX.x0 + DATE_BOX.x1) / 2, (DATE_BOX.y0 + DATE_BOX.y1) / 2 + 1 + (1 - p) * 10, {
        weight: 700,
        size: 30,
        color: WHITE,
        align: "center",
        maxW: DATE_BOX.x1 - DATE_BOX.x0 - 16,
      });
      ctx.restore();
    }
  }

  /* time slot chip */
  if (data.timeSlot) {
    const chip = CHIPS[TIME_SLOTS.indexOf(data.timeSlot)];
    if (chip) {
      const [x0, x1] = chip;
      const p = P(D + 0.1, 0.4);
      const pulse = final ? 1 : 0.55 + 0.45 * wave(t, 1);
      const w = (x1 - x0 - 4) * (0.6 + 0.4 * p);
      const h = CHIP_Y1 - CHIP_Y0 - 4;
      const cx = (x0 + x1) / 2;
      ctx.save();
      ctx.globalAlpha = p;
      ctx.shadowColor = "rgba(56,255,18,0.9)";
      ctx.shadowBlur = 22 * pulse;
      roundRectPath(ctx, cx - w / 2, CHIP_Y0 + 2, w, h, h / 2);
      ctx.fillStyle = GREEN;
      ctx.fill();
      ctx.restore();
      if (p > 0.3) {
        ctx.save();
        ctx.globalAlpha = clamp01((p - 0.3) / 0.7);
        drawText(ctx, data.timeSlot, cx, (CHIP_Y0 + CHIP_Y1) / 2 + 1, { weight: 800, size: 25, color: INK, align: "center" });
        ctx.restore();
      }
    }
  }

  /* scan line down the table while it fills */
  if (!final) {
    const sp = prog(t, D, 1.5);
    if (sp > 0 && sp < 1) {
      const y = TABLE.y + easeOutCubic(sp) * TABLE.h;
      const a = Math.sin(sp * Math.PI);
      ctx.save();
      const grad = ctx.createLinearGradient(0, y - 60, 0, y + 4);
      grad.addColorStop(0, "rgba(56,255,18,0)");
      grad.addColorStop(1, `rgba(56,255,18,${0.3 * a})`);
      ctx.fillStyle = grad;
      ctx.fillRect(TABLE.x, y - 60, TABLE.w, 64);
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(200,255,180,${0.9 * a})`;
      ctx.fillRect(TABLE.x, y - 1, TABLE.w, 3);
      ctx.restore();
    }
  }

  /* rows */
  data.teams.slice(0, ROW_Y.length).forEach((team, i) => {
    const y = ROW_Y[i] ?? 0;
    const start = D + 0.2 + i * 0.065;
    const p = P(start, 0.5);
    if (p <= 0) return;
    const count = P(start + 0.1, 0.8);
    const dx = (1 - p) * 110;
    ctx.save();
    ctx.globalAlpha = p;
    const lp = final ? 1 : easeOutBack(prog(t, start + 0.05, 0.45));
    if (lp > 0) drawCircleImage(ctx, img(team.logo), initials(team.name), ROW_LOGO.x, y, ROW_LOGO.r * Math.max(0.01, lp));
    drawText(ctx, upper(team.name), NAME_X + dx, y + 1, { weight: 700, size: 28, color: WHITE, maxW: NAME_MAX, min: 14 });
    const n = (v: number) => String(Math.round(v * count));
    drawText(ctx, n(team.booyah), COLS.booyah + dx, y + 1, { weight: 800, size: 32, color: GREEN, align: "center", maxW: COL_W });
    drawText(ctx, n(team.kills), COLS.kill + dx, y + 1, { weight: 800, size: 32, color: WHITE, align: "center", maxW: COL_W });
    drawText(ctx, n(team.points), COLS.points + dx, y + 1, {
      weight: 800,
      size: 34,
      color: GREEN,
      align: "center",
      maxW: COL_W,
      glow: i < 3 ? "rgba(56,255,18,0.6)" : undefined,
      glowBlur: 10,
    });
    ctx.restore();
  });

  /* top-3 shine, twice per loop once the board is complete */
  if (!final && t > L_INTRO) {
    const lt = cyc(t - L_INTRO, L_LOOP);
    for (const s of [0.3, 4.3]) {
      const rp = prog(lt, s, 1.1);
      if (rp <= 0 || rp >= 1) continue;
      for (let i = 0; i < Math.min(3, data.teams.length); i++) {
        const y = ROW_Y[i] ?? 0;
        const lp = clamp01((rp - i * 0.12) / 0.76);
        if (lp <= 0 || lp >= 1) continue;
        const bx = TEAM_CELL.x0 - 100 + easeOutCubic(lp) * (TABLE.x + TABLE.w - TEAM_CELL.x0 + 200);
        ctx.save();
        ctx.beginPath();
        ctx.rect(TEAM_CELL.x0, y - ROW_H / 2, TABLE.x + TABLE.w - TEAM_CELL.x0, ROW_H);
        ctx.clip();
        const grad = ctx.createLinearGradient(bx - 90, 0, bx + 90, 0);
        grad.addColorStop(0, "rgba(120,255,90,0)");
        grad.addColorStop(0.5, "rgba(160,255,130,0.25)");
        grad.addColorStop(1, "rgba(120,255,90,0)");
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = grad;
        ctx.fillRect(bx - 90, y - ROW_H / 2, 180, ROW_H);
        ctx.restore();
      }
    }
  }

  /* match winners */
  for (let j = 0; j < 4; j++) {
    const name = (data.matches[j] ?? "").trim();
    const c = MATCH_CIRCLES[j]!;
    if (!name) continue;
    const start = D + 0.5 + j * 0.14;
    const p = P(start, 0.5);
    if (p <= 0) continue;
    ctx.save();
    ctx.globalAlpha = p;
    const lp = final ? 1 : easeOutBack(prog(t, start, 0.45));
    drawCircleImage(ctx, img(findLogo(data.teams, name)), initials(name), c.x, c.y, MATCH_R * Math.max(0.01, lp));
    drawText(ctx, upper(name), (MATCH_NAME_X[j] ?? 0) - (1 - p) * 30, c.y + 1, {
      weight: 700,
      size: 21,
      color: WHITE,
      maxW: MATCH_NAME_MAX,
      min: 11,
    });
    ctx.restore();
  }

  drawSpotlight(ctx, data, assets, t, final);
}

/* ---------------- MVP / champion ---------------- */

function drawSpotlight(ctx: CanvasRenderingContext2D, data: ScoreboardData, assets: LandAssets, t: number, final: boolean) {
  const img = (src: string | null) => (src ? assets.images.get(src) : undefined);
  const champMode = data.template === "top1";
  const champ = champMode ? championOf(data.teams) : null;
  const mvp = data.mvp;
  const avatar = champMode ? img(champ?.logo ?? null) : (img(mvp.avatar) ?? img(findLogo(data.teams, mvp.team)));
  const label = champMode ? initials(champ?.name ?? "") : initials(mvp.team || mvp.player);
  const has = Boolean(avatar || label);
  const fx = assets.fx;
  const { x, y, r } = SPOT_CIRCLE;

  const slam = final ? 1 : prog(t, MVP_AT, 0.5);
  const power = final ? 0 : has ? easeOutCubic(prog(t, MVP_AT, 0.6)) : 0.4 * prog(t, MVP_AT, 0.6);

  if (!final) {
    drawSpotLabel(ctx, assets.base, t);
    drawSpotBack(ctx, t, power);
    if (!has) {
      ctx.beginPath();
      ctx.arc(x, y, r - 3, 0, TAU);
      ctx.fillStyle = INK;
      ctx.fill();
    }
  }

  if (has && slam > 0) {
    const s = final ? 1 : easeOutBack(slam) * (1 + 0.6 * (1 - slam));
    ctx.save();
    ctx.shadowColor = "rgba(56,255,18,0.85)";
    ctx.shadowBlur = final ? 18 : 18 + 14 * wave(t, 1);
    ctx.beginPath();
    ctx.arc(x, y, (r - 3) * Math.min(s, 1.4), 0, TAU);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.restore();
    drawCircleImage(ctx, avatar, label, x, y, (r - 4) * Math.max(0.01, Math.min(s, 1.4)));
  }

  if (!final) {
    drawSpotFront(ctx, fx, t, power);
    // the strike that brings the MVP in
    const sp = (t - (MVP_AT - 0.12)) / 0.42;
    const env = strikeEnv(sp);
    if (env > 0) {
      const rand = mulberry32(77 + Math.floor(t * 25));
      drawForkedBolt(ctx, rand, x + (rand() - 0.5) * 60, -30, x, y - r, { disp: 180, width: 3.4, alpha: env, forks: 3 });
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(x, y, 0, x, y, 260);
      g.addColorStop(0, `rgba(230,255,220,${0.8 * env})`);
      g.addColorStop(0.4, `rgba(80,255,40,${0.3 * env})`);
      g.addColorStop(1, "rgba(56,255,18,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - 260, y - 260, 520, 520);
      ctx.restore();
    }
    // periodic re-strike on the avatar every loop
    if (t > L_INTRO) {
      const lt = cyc(t - L_INTRO, L_LOOP);
      const e2 = strikeEnv((lt - 3.6) / 0.34);
      if (e2 > 0) {
        const rand = mulberry32(991 + Math.floor((t - L_INTRO) / L_LOOP));
        const a = -Math.PI / 2 + (rand() - 0.5) * 1.2;
        const pts = [] as number[];
        const from = { x: x + Math.cos(a) * (r + 120), y: y + Math.sin(a) * (r + 80) };
        drawBolt(ctx, pts.concat(lightningLine(rand, from.x, Math.max(616, from.y), x + Math.cos(a) * r, y + Math.sin(a) * r)), 2.2, e2);
      }
    }
  }

  /* stats */
  const vals: Array<{ text: string; size: number; color: string; num?: boolean }> = champMode
    ? champ
      ? [
          { text: upper(champ.name), size: 24, color: WHITE },
          { text: String(champ.booyah), size: 26, color: GREEN, num: true },
          { text: String(champ.kills), size: 38, color: GREEN, num: true },
          { text: String(champ.points), size: 38, color: GREEN, num: true },
        ]
      : []
    : [
        { text: upper(mvp.player), size: 24, color: WHITE },
        { text: upper(mvp.team), size: 24, color: WHITE },
        { text: mvp.kills, size: 38, color: GREEN, num: true },
        { text: mvp.damage, size: 38, color: GREEN, num: true },
      ];
  vals.forEach((v, k) => {
    const vy = SPOT_VALUE_Y[k] ?? 0;
    if (!v.text.trim()) return;
    ctx.fillStyle = INK;
    ctx.fillRect(SPOT_VALUE_RIGHT - 24, vy - 7, 28, 14);
    const start = MVP_AT + 0.2 + k * 0.12;
    const p = final ? 1 : easeOutCubic(prog(t, start, 0.5));
    if (p <= 0) return;
    let text = v.text;
    if (v.num && !final) {
      const num = Number(v.text.replace(/[^\d.]/g, ""));
      if (Number.isFinite(num) && num > 0) text = String(Math.round(num * easeOutCubic(prog(t, start + 0.05, 0.9))));
    }
    const beat = !final && v.num && t > L_INTRO ? Math.pow(Math.max(0, Math.sin((TAU * t) / 2 - k)), 8) : 0;
    ctx.save();
    ctx.globalAlpha = p;
    ctx.translate(SPOT_VALUE_RIGHT + (1 - p) * 40, vy + 1);
    ctx.scale(1 + 0.08 * beat, 1 + 0.08 * beat);
    drawText(ctx, text, 0, 0, {
      weight: v.num ? 800 : 700,
      size: v.size,
      color: v.color,
      align: "right",
      maxW: SPOT_VALUE_MAX,
      min: 12,
      glow: v.num ? `rgba(56,255,18,${0.55 + 0.4 * beat})` : final ? undefined : "rgba(56,255,18,0.35)",
      glowBlur: 10 + 14 * beat,
    });
    ctx.restore();
  });
}

function lightningLine(rand: () => number, ax: number, ay: number, bx: number, by: number) {
  const pts: number[] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const j = i === 0 || i === n ? 0 : (rand() - 0.5) * 22;
    pts.push(ax + (bx - ax) * k + j, ay + (by - ay) * k + j * 0.6);
  }
  return pts;
}
