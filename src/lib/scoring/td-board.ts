/**
 * Vertical (1408×1920, the size the organiser asked for) "/td" standings as self-contained SVG, drawn
 * in the live board's own kit (ClassicBoard / TotalScene): charcoal MSI backdrop with red ink, staggered
 * violet mono label strips, Side texts (BẢNG TỔNG / OVERALL · FREE FIRE / TOP 15), Custom AT logo +
 * SCOREBOARD wordmark, "CUSTOM AT 26" tag, NGÀY + KHUNG GIỜ row with the slot ringed in red brush,
 * LEADER TEAM feature box, the comic table (rank 1 on the red brush bar, 02/03 in red, POINTS plate,
 * initials in the logo disc), the live board's four map cards (TRẬN 01–04, BOOYAH! + the winning
 * team of each map), the live footer strip — no flames — and one compact Custom AT plate: the slogan
 * on a red brush bar and the Zalo / TikTok contacts in a single row.
 *
 * The picture comes in two layers so the Zalo bot can answer fast: `base` (backdrop, header, frames,
 * advert — only changes when the admin edits the scoring slot list) is drawn once and kept; `top` (date, slot
 * ring, map winners, leader, the 15 rows) is drawn per request over it. `tdBoardSvg` is both in one SVG (admin page
 * preview, older bots). Everything is drawn by resvg (bot) and the browser alike, so no CSS and no
 * variable font axes: fonts are static instances of the live faces (Archivo 125/900 → "AT Black",
 * Archivo 115/800 → "AT Wide", JetBrains Mono 700 → "AT Mono Bold"); images are absolute URLs.
 */
import bgAsset from "@/assets/live/bg-msi-charcoal.jpg.asset.json";
import brushAsset from "@/assets/live/brush-bar-red.png.asset.json";
import logoAsset from "@/assets/live/custom-at-logo.png.asset.json";
import titleAsset from "@/assets/live/scoreboard-title.png.asset.json";
import fontBlack from "@/assets/fonts/at-black.ttf.asset.json";
import fontWide from "@/assets/fonts/at-wide.ttf.asset.json";
import fontMono from "@/assets/fonts/at-mono-bold.ttf.asset.json";
import map1 from "@/assets/live/map1.jpg.asset.json";
import map2 from "@/assets/live/map2.jpg.asset.json";
import map3 from "@/assets/live/map3.jpg.asset.json";
import map4 from "@/assets/live/map4.jpg.asset.json";

import { BOOYAH_D, BOOYAH_G, BOOYAH_RATIO, BOOYAH_VIEW } from "./booyah-mark-path";

export const TDB_W = 1408;
export const TDB_H = 1920;
export const TDB_ROWS = 15;
/** map cards on the picture (every Custom AT room plays 4 maps) */
export const TDB_MAPS = 4;
const MAP_ART = [map1.url, map2.url, map3.url, map4.url];
/** href the `top` layer uses for the drawn `base` layer (the bot swaps in its cached picture) */
export const TDB_BASE_HREF = "https://at-base.invalid/td-base.png";

/** The three faces the picture uses: [family, url] (relative; make absolute before handing out). */
export const TDB_FONTS: [string, string][] = [["AT Black", fontBlack.url], ["AT Wide", fontWide.url], ["AT Mono Bold", fontMono.url]];

/** Live-board design tokens (src/styles.css, oklch) converted to sRGB for the picture renderer. */
const C = {
  ink: "#070707",
  row: "#0b0b0b",
  row2: "#161616",
  chrome: "#ebebeb",
  dim: "#a8a8a8",
  white: "#ffffff",
  violet: "#a190ff",
  brush: "#e7422c",
  violetBrush: "#5a3df2",
  arrow: "#ff3b26",
  top: "#ff4834",
  neon: "#ff3b2f",
  booyah: "#ffb21e",
  flame1: "#ffe27a",
  flame2: "#ffb217",
  flame3: "#ff5a1f",
  flame4: "#c8100f",
} as const;

export type TdCrown = "active" | "champion";
export interface TdBoardRow { name: string; booyah: number; kills: number; points: number; logo?: string | null | undefined; cpr?: TdCrown | undefined }
export interface TdBoardCpr { target: number; championMatch: number | null }
/** One room type in the advert: fee, prizes, slots as the organiser writes them ("10H", "1H CPR"). */
export interface TdPromoRoom { fee: string; price: number; prizes: readonly string[]; slots: readonly string[] }
export interface TdPromo { giai: TdPromoRoom; thuong: TdPromoRoom }
/** One map card: its BOOYAH team, or null when not played (yet). Dropped matches are not cards. */
export type TdMapCard = { booyah: { name: string; logo?: string | null | undefined } } | null;
export interface TdBoardInput {
  rows: TdBoardRow[];
  /** counted matches 1..4 in play order (dropped ones already left out); missing = not played */
  maps?: TdMapCard[];
  label: string;
  day: string;
  matches: number;
  /** site origin, so every picture link is absolute for the bot's renderer */
  origin: string;
  /** match numbers left out ("/td ID xoa2") — shown under OVERALL */
  dropped?: number[];
  /** legacy room advert data from existing callers; no longer drawn on the picture */
  promo?: TdPromo;
  /** the admin's slot list for the KHUNG GIỜ row (the scored slot gets the red ring) */
  slots?: readonly string[];
  /** Champion Rush target and the match that crowned the champion, when enabled */
  cpr?: TdBoardCpr;
}

export const DEFAULT_TD_PROMO: TdPromo = {
  giai: { fee: "25K/TEAM", price: 25, prizes: ["130K", "50K", "25K"], slots: ["10H", "13H", "15H", "18H", "20H", "22H"] },
  thuong: { fee: "8K/TEAM", price: 8, prizes: ["50K", "16K", "8K"], slots: ["10H", "13H", "15H", "20H", "23H40", "1H"] },
};
const DEFAULT_SLOTS = ["10H", "13H", "15H", "18H", "20H", "22H", "23H40", "1H"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const abs = (u: string, origin: string) => new URL(u, origin).toString();
const f1 = (n: number) => (Math.round(n * 10) / 10).toString();

/** Characters the picture's faces (AT Black / AT Wide) really contain — read from the font files. */
const DRAWABLE = /[^\u0020-\u007E\u00A0-\u00AC\u00AE-\u017F\u018F\u0192\u019D\u01A0-\u01A1\u01AF-\u01B0\u01C4-\u01DC\u01E6-\u01E7\u01EA-\u01EB\u01FA-\u021B\u022A-\u022D\u0230-\u0233\u0237\u0259\u0272\u02B9-\u02BA\u02BC\u02C6-\u02C7\u02C9\u02D8-\u02DD\u0300-\u0304\u0306-\u030C\u030F\u0311-\u0313\u031B\u0323-\u0324\u0326-\u0328\u032E\u0331\u0335-\u0338\u0394\u03A9\u03BC\u03C0\u1E24-\u1E25\u1E62-\u1E63\u1E6C-\u1E6D\u1E80-\u1E85\u1E9E\u1EA0-\u1EF9\u2009\u2010-\u2011\u2013-\u2015\u2017-\u201A\u201C-\u201E\u2020-\u2022\u2026\u2030\u2032-\u2033\u2039-\u203A\u203E\u2044\u2052\u2070\u2074-\u2079\u207F-\u2089\u2099\u20A1\u20A3-\u20A4\u20A6-\u20A7\u20A9\u20AB-\u20AD\u20B1-\u20B2\u20B5\u20B9-\u20BA\u20BC-\u20BD\u2105\u2113\u2116-\u2117\u2122\u2126\u212E\u2190-\u2195\u21A8\u2202\u2205-\u2206\u220F\u2211-\u2212\u2215\u2219-\u221A\u221E-\u221F\u2229\u222B\u2248\u2260-\u2261\u2264-\u2265\u2302\u2310\u2320-\u2321\u25CA\u27E8-\u27E9\uFB01-\uFB02]/gu;
/** Decorative letters players use in in-game names (small caps, IPA, Greek/Cyrillic look-alikes) → plain Latin. */
const LOOKALIKE: Record<string, string> = Object.fromEntries(
  [..."ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ"].map((c, i) => [c, String.fromCharCode(65 + i)])
    .concat([["ɴ", "N"], ["ʀ", "R"], ["ʟ", "L"], ["ɪ", "I"], ["ʏ", "Y"], ["ʜ", "H"], ["ɢ", "G"], ["ʙ", "B"], ["ᴇ", "E"], ["ɑ", "A"], ["ɛ", "E"], ["ɔ", "O"], ["ʊ", "U"], ["ɩ", "I"], ["ʋ", "V"], ["ɱ", "M"], ["ƙ", "K"], ["ƈ", "C"], ["ɗ", "D"], ["ƒ", "F"], ["ɠ", "G"], ["ɦ", "H"], ["ʝ", "J"], ["ɭ", "L"], ["ɲ", "N"], ["ρ", "P"], ["ʂ", "S"], ["ƚ", "T"], ["ʋ", "V"], ["ɯ", "W"], ["ҳ", "X"], ["ყ", "Y"], ["ȥ", "Z"],
      ["α", "A"], ["β", "B"], ["ε", "E"], ["η", "N"], ["ι", "I"], ["κ", "K"], ["ν", "V"], ["ο", "O"], ["τ", "T"], ["υ", "U"], ["χ", "X"], ["ω", "W"], ["ѕ", "S"], ["а", "A"], ["в", "B"], ["е", "E"], ["к", "K"], ["м", "M"], ["н", "H"], ["о", "O"], ["р", "P"], ["с", "C"], ["т", "T"], ["у", "Y"], ["х", "X"], ["я", "R"], ["И", "N"], ["Я", "R"], ["Д", "D"], ["Л", "L"], ["Ш", "W"], ["ʌ", "A"], ["ꓘ", "K"], ["ı", "I"], ["İ", "I"]] as [string, string][]),
);

/** Long names are cut so they never run into the number columns (AT Wide caps ≈ 0.86em each). */
export function fitName(name: string, max = 26): string {
  // fancy letters → plain ones; anything else the faces cannot draw (丶, ツ, ꧁…) is dropped, never a box
  const plain = [...name.normalize("NFKC")].map((c) => LOOKALIKE[c] ?? c).join("").normalize("NFC");
  const s = plain.toUpperCase().replace(DRAWABLE, " ").trim().replace(/\s+/g, " ") || "?";
  return [...s].length > max ? `${[...s].slice(0, max - 1).join("")}…` : s;
}
const clean = (s: string, max: number) => fitName(s, max);
/** What the live board's logo disc shows for a team without a logo: the first 3 letters. */
export const initials = (name: string) => fitName(name).slice(0, 3).trim() || "?";

// rough advance widths of the three faces (enough to place things; nothing is measured at runtime)
const blackW = (t: string, size: number) => [...t].reduce((w, ch) => w + size * (ch === " " ? 0.32 : ch === "/" || ch === "." || ch === "·" ? 0.42 : /[0-9]/.test(ch) ? 0.8 : 0.86), 0);
const wideW = (t: string, size: number) => [...t].length * size * 0.8;
const monoW = (t: string, size: number, ls = 0) => [...t].length * (size * 0.6 + ls);

/** Staggered two-line mono label strip (MetaRow): "A|B" = two lines, "X —" = word + long rule. */
function metaRow(items: string[], y: number, color: string, size = 16): string {
  const ch = size * 0.6 + size * 0.02;
  const lineW = (t: string) => (t.endsWith(" —") ? [...t.slice(0, -2)].length * ch + 8 + 72 : [...t].length * ch);
  const parts = items.map((it) => { const [a = "", b = ""] = it.split("|"); return { a, b, w: Math.max(lineW(a), lineW(b)) }; });
  const free = (TDB_W - 80 - parts.reduce((s, p) => s + p.w, 0)) / Math.max(1, parts.length - 1);
  let x = 40;
  let out = "";
  const line = (t: string, lx: number, ly: number) => {
    if (!t) return "";
    const rule = t.endsWith(" —");
    const word = rule ? t.slice(0, -2) : t;
    const ww = [...word].length * ch;
    return `<text x="${f1(lx)}" y="${ly}" font-family="AT Mono Bold" font-size="${size}" letter-spacing="${(size * 0.02).toFixed(2)}" fill="${color}">${esc(word.toUpperCase())}</text>${rule ? `<rect x="${f1(lx + ww + 8)}" y="${ly - size * 0.33}" width="72" height="1.5" fill="${color}"/>` : ""}`;
  };
  parts.forEach((p, i) => {
    // the second line of a pair sits right-aligned under the last item, like the live strip
    const last = i === parts.length - 1 && !p.b.includes(" —");
    const lx = last ? TDB_W - 40 - p.w : x;
    out += line(p.a, lx, y) + line(p.b, lx, Math.round(y + size * 1.22));
    x += p.w + free;
  });
  return `<g filter="url(#tsh)">${out}</g>`;
}

/** Tiny deterministic random so every picture of the same board is identical. */
function rand(seed: number): () => number {
  let v = (seed >>> 0) || 1;
  return () => (v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296;
}

type Pt = [number, number];

/**
 * One dry-brush stroke along `pts` (MSI25 hand-drawn look): a tapered, slightly wobbly body,
 * dark bristle scratches cut through it and a few frayed hairs along the edges.
 */
function brushPath(pts: Pt[], width: number, color: string, seed: number, taperStart = 0.08, dry = 5, hairs = 2): string {
  const r = rand(seed);
  const n = pts.length;
  const left: Pt[] = [];
  const right: Pt[] = [];
  const nrm: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(n - 1, i + 1)]!;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    nrm.push([nx, ny]);
    const u = i / (n - 1);
    const head = taperStart > 0 ? Math.min(1, u / taperStart) : 1;
    const tail = Math.min(1, (1 - u) / 0.22);
    const w = (width / 2) * (0.35 + 0.65 * Math.sqrt(head)) * (0.12 + 0.88 * Math.pow(tail, 0.7)) * (0.88 + r() * 0.24);
    const p = pts[i]!;
    left.push([p[0] + nx * w, p[1] + ny * w]);
    right.push([p[0] - nx * w, p[1] - ny * w]);
  }
  const poly = (l: Pt[]) => l.map((q, i) => `${i ? "L" : "M"}${f1(q[0])} ${f1(q[1])}`).join("");
  let out = `<path d="${poly(left)}${right.reverse().map((q) => `L${f1(q[0])} ${f1(q[1])}`).join("")}Z" fill="${color}"/>`;
  const strand = (o: number) => poly(pts.map((p, i) => [p[0] + nrm[i]![0] * o, p[1] + nrm[i]![1] * o] as Pt));
  const dash = () => Array.from({ length: 6 }, () => f1(width * (0.4 + r() * 3.2))).join(" ");
  // dry bristle gaps
  for (let k = 0; k < dry; k++) {
    out += `<path d="${strand((r() - 0.5) * width * 0.7)}" fill="none" stroke="#0a0a0a" stroke-opacity="${f1(0.35 + r() * 0.35)}" stroke-width="${f1(Math.max(0.6, width * (0.04 + r() * 0.06)))}" stroke-dasharray="${dash()}" stroke-dashoffset="${f1(r() * width * 6)}"/>`;
  }
  // frayed hairs on the edges
  const longDash = () => Array.from({ length: 4 }, (_, i) => f1(width * (i % 2 ? 1 + r() * 3 : 4 + r() * 9))).join(" ");
  for (let k = 0; k < hairs; k++) {
    const side = k % 2 ? 1 : -1;
    out += `<path d="${strand(side * width * (0.42 + r() * 0.08))}" fill="none" stroke="${color}" stroke-opacity="0.8" stroke-width="${f1(Math.max(0.6, width * 0.06))}" stroke-dasharray="${longDash()}" stroke-linecap="round"/>`;
  }
  return out;
}

/** Hand-drawn brush loop (MSI25: one fast pass that overshoots its start, slightly tilted). */
function brushRing(cx: number, cy: number, rx: number, ry: number, w = 5, color: string = C.brush, seed = 7): string {
  const r = rand(seed * 31 + 5);
  const tilt = -0.06;
  const a0 = Math.PI * 0.92;
  const turn = Math.PI * 2 * 1.13;
  const steps = 96;
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = a0 + turn * u;
    const grow = 1 - 0.07 + 0.14 * u; // spiral, so the overshoot sits outside the start
    const wob = 1 + Math.sin(t * 2.3 + r() * 0.2) * 0.025;
    const ex = Math.cos(t) * rx * grow * wob;
    const ey = Math.sin(t) * ry * grow * wob;
    pts.push([cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), cy + ex * Math.sin(tilt) + ey * Math.cos(tilt)]);
  }
  return `<g>${brushPath(pts, w * 1.9, color, seed)}</g>`;
}

/** Red brush arrow stabbing toward (tx, ty) from (fx, fy) — the MSI25 arrow. */
function brushArrow(fx: number, fy: number, tx: number, ty: number, w: number, color: string = C.brush): string {
  const dx = tx - fx, dy = ty - fy;
  const len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const shaft: Pt[] = Array.from({ length: 24 }, (_, i) => {
    const u = i / 23;
    const bend = Math.sin(u * Math.PI) * len * 0.035;
    return [fx + dx * u - uy * bend, fy + dy * u + ux * bend] as Pt;
  });
  const wing = (ang: number, seed: number) => {
    const c = Math.cos(ang), s = Math.sin(ang);
    const bx = -(ux * c - uy * s), by = -(ux * s + uy * c);
    const hl = len * 0.46;
    const pts: Pt[] = Array.from({ length: 14 }, (_, i) => {
      const u = i / 13;
      return [tx + bx * hl * (1 - u), ty + by * hl * (1 - u)] as Pt;
    });
    return brushPath(pts, w * 0.82, color, seed, 0, 1, 1);
  };
  const body = (c: string) => `${brushPath(shaft, w, c, 11, 0.3, c === color ? 2 : 0, c === color ? 1 : 0)}${wing(0.62, 12).replace(new RegExp(color, "g"), c)}${wing(-0.55, 13).replace(new RegExp(color, "g"), c)}`;
  // dark drop shadow so the arrow reads on top of the red thorns
  return `<g transform="translate(5 6)" opacity="0.7">${body("#050505")}</g><g>${body(color)}</g>`;
}

/** Red brush X (the live feature box's corner mark). */
const brushX = (x: number, y: number, s: number) => `<g stroke="${C.brush}" stroke-linecap="round" fill="none"><path d="M${x} ${y + s * 0.1} L${x + s} ${y + s * 0.85}" stroke-width="${f1(s * 0.13)}"/><path d="M${x + s * 0.92} ${y} L${x + s * 0.06} ${y + s * 0.95}" stroke-width="${f1(s * 0.11)}"/></g>`;

// ---- geometry shared by both layers ----
const L = 40;
const W = TDB_W - L * 2;
const R = L + W;
/** header (live ClassicBoard proportions, scaled to the 1408 width) */
const LOGO = 132;
const SB_H = 176;
const SB_W = Math.round((SB_H * 1906) / 618);
const HEAD_X = Math.round((TDB_W - (LOGO + 18 + SB_W)) / 2);
const SIDE_Y = 108;
const DATE_Y = 318;
const SLOT_Y = 382;
const HAIR_Y = 408;
/** map cards (live ClassicBoard ms-card: picture, TRẬN label, BOOYAH strip with a yellow edge) */
const MAP_Y = 428;
const CARD_GAP = 16;
const CARD_W = (W - CARD_GAP * (TDB_MAPS - 1)) / TDB_MAPS;
const CARD_IMG = 104;
const CARD_STRIP = 54;
const CARD_H = CARD_IMG + CARD_STRIP;
const cardX = (i: number) => L + i * (CARD_W + CARD_GAP);
const stripMid = MAP_Y + CARD_IMG + (CARD_STRIP - 4) / 2;
const MARK_W = 92;
const MARK_H = MARK_W / BOOYAH_RATIO;
const CARD_NAME_X = 160;
/** leader feature box */
const FB_Y = MAP_Y + CARD_H + 18;
const FB_H = 214;
/** table */
const colW = { rank: 92, booyah: 150, kill: 150, pts: 184 };
const ptsX = R - colW.pts;
const killX = ptsX - colW.kill;
const booyahX = killX - colW.booyah;
const HEAD_Y = FB_Y + FB_H + 22;
const ROWS_TOP = HEAD_Y + 38;
const ROW_H = 50;
const TABLE_END = ROWS_TOP + TDB_ROWS * ROW_H;
const cx = { rank: L + colW.rank / 2, name: L + colW.rank + 6, booyah: booyahX + colW.booyah / 2, kill: killX + colW.kill / 2, pts: ptsX + colW.pts / 2 };
/** advert */
const AD_Y = TABLE_END + 18;
const AD_H = 170;

/** Where each slot of the KHUNG GIỜ row sits (same in both layers, so the ring lands on its slot). */
function slotRow(slots: readonly string[]) {
  const list = slots.map((s) => clean(s, 8)).slice(0, 12);
  const labelW = monoW("KHUNG GIỜ", 15, 0.3) + 10 + 72 + 20;
  const x0 = L + labelW;
  const avail = R - x0;
  let size = 34;
  const gap = (sz: number) => sz * 0.9;
  const total = (sz: number) => list.reduce((s, t) => s + blackW(t, sz), 0) + gap(sz) * Math.max(0, list.length - 1);
  while (size > 18 && total(size) > avail) size -= 1;
  let x = x0;
  const items = list.map((t) => { const w = blackW(t, size); const it = { t, x, w }; x += w + gap(size); return it; });
  return { size, items };
}

const DEFS = `<defs>
<filter id="tsh" x="-5%" y="-30%" width="110%" height="160%"><feDropShadow dx="0" dy="1" stdDeviation="1.5" flood-color="#000" flood-opacity="0.85"/></filter>
<filter id="vsh" x="-5%" y="-30%" width="110%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="5" flood-color="#000" flood-opacity="0.7"/></filter>
<filter id="thorn" x="-5%" y="-30%" width="110%" height="170%"><feDropShadow dx="0" dy="4" stdDeviation="0" flood-color="#030303" flood-opacity="0.85"/><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000" flood-opacity="0.55"/></filter>
<filter id="sbglow" x="-10%" y="-20%" width="120%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#000" flood-opacity="0.75"/><feDropShadow dx="0" dy="0" stdDeviation="14" flood-color="#ff3a1c" flood-opacity="0.6"/></filter>
<filter id="hot" x="-5%" y="-40%" width="110%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="10" flood-color="#ff5a1f" flood-opacity="0.75"/><feDropShadow dx="0" dy="3" stdDeviation="0" flood-color="#030303" flood-opacity="0.9"/></filter>
<filter id="soft" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0"/></filter>
<radialGradient id="glowT" cx="0.5" cy="0.1" r="0.6"><stop offset="0" stop-color="#ff2a14" stop-opacity="0.34"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<radialGradient id="calm" cx="0.5" cy="0.47" r="0.62"><stop offset="0" stop-color="#050505" stop-opacity="0.9"/><stop offset="0.55" stop-color="#050505" stop-opacity="0.62"/><stop offset="1" stop-color="#050505" stop-opacity="0"/></radialGradient>
<linearGradient id="cshade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.3" stop-color="#0d0d0d" stop-opacity="0"/><stop offset="1" stop-color="#0d0d0d" stop-opacity="0.8"/></linearGradient>
<linearGradient id="bygrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd257"/><stop offset="0.55" stop-color="#ffb21e"/><stop offset="1" stop-color="#f0960c"/></linearGradient>
<symbol id="bym" viewBox="${BOOYAH_VIEW}" preserveAspectRatio="none"><g transform="${BOOYAH_G}" fill="url(#bygrad)"><path d="${BOOYAH_D}"/></g></symbol>
<linearGradient id="vig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.15"/><stop offset="0.5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></linearGradient>
</defs>`;

/** Side text block (ms-side-k / ms-side-v / ms-side-n). */
function sideK(t: string, x: number, y: number, align: "left" | "right") {
  const w = monoW(t, 15, 0.3);
  const tx = align === "left" ? x : x - w;
  const rx = align === "left" ? x + w + 8 : x - w - 8 - 64;
  return `<text x="${f1(tx)}" y="${y}" font-family="AT Mono Bold" font-size="15" letter-spacing="0.3" fill="${C.violet}">${esc(t.toUpperCase())}</text><rect x="${f1(rx)}" y="${y - 5}" width="64" height="1.2" fill="${C.violet}"/>`;
}
const sideV = (t: string, x: number, y: number, anchor: "start" | "end") =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="AT Black" font-size="46" letter-spacing="-1.6" fill="${C.chrome}" filter="url(#vsh)">${esc(t)}</text>`;
const sideN = (t: string, x: number, y: number, anchor: "start" | "end", color: string = C.dim) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="AT Mono Bold" font-size="15" letter-spacing="0.3" fill="${color}">${esc(t.toUpperCase())}</text>`;

/** Kicker with a long rule ("NGÀY ———", "KHUNG GIỜ ——"). */
const kicker = (t: string, x: number, y: number, color: string = C.violet, rule = 72) =>
  `<text x="${x}" y="${y}" font-family="AT Mono Bold" font-size="15" letter-spacing="0.3" fill="${color}">${esc(t.toUpperCase())}</text><rect x="${f1(x + monoW(t, 15, 0.3) + 10)}" y="${y - 5}" width="${rule}" height="1.2" fill="${color}"/>`;

/** Small vector badges, so the bot needs no extra icon downloads. */
function contactIcon(kind: "zalo" | "tiktok", x: number, y: number): string {
  if (kind === "zalo") return `<g transform="translate(${x} ${y})"><rect width="58" height="58" rx="15" fill="#0068ff"/><text x="29" y="37" text-anchor="middle" font-family="AT Black" font-size="19" letter-spacing="-0.8" fill="#fff">Zalo</text></g>`;
  const note = `<path d="M35 12v25.5a8 8 0 1 1-5-7.4M35 12c2 6 6 9 11 9" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<g transform="translate(${x} ${y})"><circle cx="29" cy="29" r="29" fill="#101010" stroke="#fff" stroke-opacity="0.22"/><g transform="translate(-1.5 0)" stroke="#25f4ee">${note}</g><g transform="translate(1.5 0)" stroke="#fe2c55">${note}</g><g stroke="#fff">${note}</g></g>`;
}

export const TD_SLOGAN = "MUỐN CÓ TƯƠNG LAI - ĐĂNG KÝ CUSTOM AT";

/** One compact plate: the Custom AT slogan on a red brush bar, then Zalo + 2 TikTok in one row. */
function contactPanel(x: number, y: number, w: number, h: number, brush: string): string {
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0b0b0b" fill-opacity="0.92"/>`;
  out += `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" fill="none" stroke="${C.white}" stroke-opacity="0.18"/>`;
  out += `<rect x="${x}" y="${y + h - 4}" width="${w}" height="4" fill="${C.brush}"/>`;
  out += `<rect x="${x + 80}" y="${y + 18}" width="${w - 160}" height="52" fill="${C.flame3}" opacity="0.5" filter="url(#soft)"/>`;
  out += `<image href="${esc(brush)}" x="${x - 18}" y="${y + 10}" width="${w + 36}" height="70" preserveAspectRatio="none"/>`;
  let size = 40;
  while (size > 26 && blackW(TD_SLOGAN, size) > w - 80) size -= 1;
  out += `<text x="${x + w / 2}" y="${f1(y + 45 + size * 0.36)}" text-anchor="middle" font-family="AT Black" font-size="${size}" letter-spacing="-1.3" fill="${C.white}" filter="url(#thorn)">${esc(TD_SLOGAN)}</text>`;
  const rowMid = y + 80 + (h - 84) / 2;
  out += `<text x="${x + 28}" y="${f1(rowMid - 4)}" font-family="AT Mono Bold" font-size="15" letter-spacing="0.3" fill="${C.violet}">ĐĂNG KÝ</text>`;
  out += kicker("tại", x + 28, rowMid + 18, C.violet, 64);
  const contacts: { kind: "zalo" | "tiktok"; text: string }[] = [
    { kind: "zalo", text: "0374477155" },
    { kind: "tiktok", text: "@GRAYY0205" },
    { kind: "tiktok", text: "@CUSTOM.AT" },
  ];
  const x0 = x + 172;
  const col = (x + w - 16 - x0) / contacts.length;
  contacts.forEach((c, i) => {
    const cx = x0 + i * col;
    out += `<rect x="${f1(cx - 14)}" y="${f1(rowMid - 30)}" width="1" height="60" fill="${C.white}" fill-opacity="0.14"/>`;
    out += `<g transform="translate(${f1(cx + 4)} ${f1(rowMid - 26)}) scale(0.9)">${contactIcon(c.kind, 0, 0)}</g>`;
    out += `<text x="${f1(cx + 68)}" y="${f1(rowMid + 11)}" font-family="AT Black" font-size="30" letter-spacing="-1.1" fill="${C.chrome}" filter="url(#vsh)">${c.text}</text>`;
  });
  return out;
}

/** Map card frames as played (yellow edge, BOOYAH!); the top layer dims cards nobody won. */
function mapCards(origin: string): string {
  let out = "";
  for (let i = 0; i < TDB_MAPS; i++) {
    const x = cardX(i);
    out += `<rect x="${f1(x + 20)}" y="${MAP_Y + 20}" width="${f1(CARD_W - 40)}" height="${CARD_H - 30}" fill="${C.booyah}" opacity="0.28" filter="url(#soft)"/>`;
    out += `<rect x="${f1(x)}" y="${MAP_Y}" width="${f1(CARD_W)}" height="${CARD_H}" fill="#0d0d0d" fill-opacity="0.97"/>`;
    out += `<image href="${esc(abs(MAP_ART[i]!, origin))}" x="${f1(x)}" y="${MAP_Y}" width="${f1(CARD_W)}" height="${CARD_IMG}" preserveAspectRatio="xMidYMid slice"/>`;
    out += `<rect x="${f1(x)}" y="${MAP_Y}" width="${f1(CARD_W)}" height="${CARD_IMG}" fill="url(#cshade)"/>`;
    out += `<rect x="${f1(x + 0.5)}" y="${MAP_Y + 0.5}" width="${f1(CARD_W - 1)}" height="${CARD_H - 1}" fill="none" stroke="${C.white}" stroke-opacity="0.3"/>`;
    out += `<rect x="${f1(x)}" y="${MAP_Y + CARD_H - 4}" width="${f1(CARD_W)}" height="4" fill="${C.booyah}"/>`;
    out += `<g filter="url(#tsh)">${cardLabel(i, x)}</g>`;
    out += `<use href="#bym" x="${f1(x + 54)}" y="${f1(stripMid - MARK_H / 2)}" width="${MARK_W}" height="${f1(MARK_H)}"/>`;
  }
  return out;
}
/** "TRẬN —— 01" on the card picture (ms-card-label). */
const cardLabel = (i: number, x: number) =>
  `<text x="${f1(x + 14)}" y="${MAP_Y + 27}" font-family="AT Mono Bold" font-size="16" letter-spacing="0.3" fill="${C.white}">TRẬN</text><rect x="${f1(x + 14 + monoW("TRẬN", 16, 0.3) + 8)}" y="${MAP_Y + 22}" width="40" height="1.5" fill="${C.white}"/><text x="${f1(x + 14 + monoW("TRẬN", 16, 0.3) + 56)}" y="${MAP_Y + 27}" font-family="AT Mono Bold" font-size="16" letter-spacing="0.3" fill="${C.white}">${String(i + 1).padStart(2, "0")}</text>`;

/** Backdrop, header, frames, table plates and advert — the layer the bot draws once and keeps. */
function baseContent(origin: string, _promo: TdPromo, slots: readonly string[]): string {
  const brush = abs(brushAsset.url, origin);
  const brandLogo = abs(logoAsset.url, origin);
  let out = "";
  // MSI charcoal key art only: red thorns and ink grain, no flame pictures.
  out += `<rect width="${TDB_W}" height="${TDB_H}" fill="${C.ink}"/>`;
  out += `<image href="${esc(abs(bgAsset.url, origin))}" x="0" y="0" width="${TDB_H}" height="${TDB_W}" preserveAspectRatio="none" transform="translate(${TDB_W} 0) rotate(90)"/>`;
  out += `<rect width="${TDB_W}" height="${TDB_H}" fill="url(#calm)"/>`;
  out += `<rect width="${TDB_W}" height="${TDB_H}" fill="url(#vig)"/>`;
  out += `<rect width="${TDB_W}" height="${TDB_H}" filter="url(#grain)" opacity="0.06"/>`;
  out += `<rect width="${TDB_W}" height="760" fill="url(#glowT)"/>`;
  out += `<rect x="0" y="${TDB_H - 76}" width="${TDB_W}" height="76" fill="#050505" fill-opacity="0.78"/>`;

  // top strip + header (ClassicBoard)
  out += metaRow(["Custom —", "", "Live|Standings", "Custom AT —", "Season|2026", "Booyah|Esports", "|AT 26"], 26, C.violet);
  out += sideK("Bảng tổng", L, SIDE_Y, "left") + sideV("OVERALL", L, SIDE_Y + 50, "start");
  out += sideK("Free Fire", R, SIDE_Y, "right") + sideV("TOP 15", R, SIDE_Y + 50, "end") + sideN("Custom AT · 2026", R, SIDE_Y + 80, "end");
  // MSI25 look: violet brush ring around the wordmark with a red arrow stabbing in
  out += brushRing(TDB_W / 2 + 14, 154, 388, 104, 15, C.violetBrush, 3);
  out += brushArrow(150, -40, 398, 70, 26, C.arrow);
  out += `<image href="${esc(brandLogo)}" x="${HEAD_X}" y="64" width="${LOGO}" height="${LOGO}" preserveAspectRatio="xMidYMid meet"/>`;
  out += `<image href="${esc(abs(titleAsset.url, origin))}" x="${HEAD_X + LOGO + 18}" y="38" width="${SB_W}" height="${SB_H}" preserveAspectRatio="xMidYMid meet" filter="url(#sbglow)"/>`;
  const tagX = HEAD_X + LOGO + 18 + 26;
  out += `<text x="${tagX}" y="246" font-family="AT Black" font-size="28" letter-spacing="-0.9" fill="${C.neon}" filter="url(#hot)">CUSTOM AT 26</text>`;
  const tx = tagX + blackW("CUSTOM AT 26", 28) + 16;
  out += `<text x="${f1(tx)}" y="243" font-family="AT Mono Bold" font-size="13" letter-spacing="0.3" fill="${C.violet}">FREE FIRE</text><rect x="${f1(tx + monoW("FREE FIRE", 13, 0.3) + 8)}" y="238" width="40" height="1.2" fill="${C.violet}"/><text x="${f1(tx + monoW("FREE FIRE", 13, 0.3) + 56)}" y="243" font-family="AT Mono Bold" font-size="13" letter-spacing="0.3" fill="${C.violet}">LIVE STANDINGS</text>`;

  // NGÀY + KHUNG GIỜ rows
  out += kicker("Ngày", L, DATE_Y - 12, C.violet, 96);
  out += kicker("Khung giờ", L, SLOT_Y - 12, C.violet, 72);
  const sr = slotRow(slots);
  for (const it of sr.items) out += `<text x="${f1(it.x)}" y="${SLOT_Y}" font-family="AT Black" font-size="${sr.size}" letter-spacing="-1" fill="${C.white}" fill-opacity="0.5">${esc(it.t)}</text>`;
  out += `<rect x="${L}" y="${HAIR_Y}" width="${W}" height="1" fill="${C.white}" fill-opacity="0.18"/>`;
  out += mapCards(origin);

  // LEADER TEAM feature box (ms-panel)
  out += `<rect x="${L + 60}" y="${FB_Y + 20}" width="${W - 120}" height="${FB_H - 40}" fill="${C.flame3}" opacity="0.35" filter="url(#soft)"/>`;
  out += `<rect x="${L}" y="${FB_Y}" width="${W}" height="${FB_H}" fill="#0d0d0d" fill-opacity="0.95"/>`;
  out += `<rect x="${L + 0.5}" y="${FB_Y + 0.5}" width="${W - 1}" height="${FB_H - 1}" fill="none" stroke="${C.white}" stroke-opacity="0.14"/>`;
  out += `<rect x="${L}" y="${FB_Y + FB_H - 4}" width="${W}" height="4" fill="${C.brush}"/>`;
  out += kicker("Top 1", L + 26, FB_Y + 36, C.violet, 64);
  out += `<text x="${f1(L + 26 + monoW("Top 1", 15, 0.3) + 84)}" y="${FB_Y + 36}" font-family="AT Mono Bold" font-size="15" letter-spacing="0.3" fill="${C.violet}">OVERALL</text>`;
  out += brushX(R - 60, FB_Y + 18, 34);
  out += `<circle cx="${L + 112}" cy="${FB_Y + 126}" r="66" fill="#121212" stroke="${C.white}" stroke-opacity="0.5" stroke-width="2"/>`;
  out += brushRing(L + 112, FB_Y + 126, 92, 74, 6);
  out += `<text x="${L + 230}" y="${FB_Y + 104}" font-family="AT Black" font-size="46" letter-spacing="-1.6" fill="${C.chrome}" filter="url(#vsh)">LEADER TEAM</text>`;
  const statX = R - 3 * 150 - 10;
  ["BOOYAH", "KILL", "POINTS"].forEach((t, i) => {
    const x = statX + i * 150;
    if (i) out += `<rect x="${x - 16}" y="${FB_Y + 122}" width="1" height="${FB_H - 146}" fill="${C.white}" fill-opacity="0.14"/>`;
    out += `<text x="${x}" y="${FB_Y + 146}" font-family="AT Mono Bold" font-size="16" letter-spacing="0.6" fill="${i === 2 ? C.top : C.violet}">${t}</text>`;
  });
  out += `<image href="${esc(brush)}" x="${statX + 300 - 10}" y="${FB_Y + 166}" width="150" height="30" preserveAspectRatio="none"/>`;
  out += `<rect x="${L + 230}" y="${FB_Y + 122}" width="${statX - 40 - (L + 230)}" height="1" fill="${C.white}" fill-opacity="0.14"/>`;

  // table: header, plates, rank numbers (rank 1 on the brush bar, 02/03 red)
  const head = (x: number, t: string, anchor: string, color: string = C.violet) =>
    `<text x="${x}" y="${HEAD_Y + 24}" text-anchor="${anchor}" font-family="AT Mono Bold" font-size="18" letter-spacing="1.1" fill="${color}">${t}</text>`;
  out += `<g filter="url(#tsh)">${head(cx.rank, "RANK", "middle")}${head(cx.name + 4, "TEAM", "start")}<rect x="${f1(cx.name + 4 + monoW("TEAM", 18, 1.1) + 10)}" y="${HEAD_Y + 18}" width="40" height="1.5" fill="${C.violet}"/>${head(cx.booyah, "BOOYAH", "middle")}${head(cx.kill, "KILL", "middle")}${head(cx.pts, "POINTS", "middle", C.top)}</g>`;
  out += `<rect x="${L}" y="${ROWS_TOP - 4}" width="${W}" height="1" fill="${C.white}" fill-opacity="0.18"/>`;
  for (let i = 0; i < TDB_ROWS; i++) {
    const y = ROWS_TOP + i * ROW_H;
    out += `<rect x="${L}" y="${y}" width="${W}" height="${ROW_H}" fill="${i % 2 ? C.row2 : C.row}" fill-opacity="0.95"/>`;
    out += `<rect x="${L}" y="${y + ROW_H - 1}" width="${W}" height="1" fill="${C.white}" fill-opacity="0.07"/>`;
    if (i === 0) out += `<rect x="${L + 40}" y="${y - 4}" width="${W - 80}" height="${ROW_H + 8}" fill="${C.flame3}" opacity="0.6" filter="url(#soft)"/><image href="${esc(brush)}" x="${L - 34}" y="${y - 7}" width="${W + 160}" height="${ROW_H + 14}" preserveAspectRatio="none"/>`;
    else out += `<rect x="${ptsX}" y="${y}" width="${colW.pts}" height="${ROW_H - 1}" fill="${C.white}" fill-opacity="0.06"/>`;
    const col = i === 0 ? C.ink : i < 3 ? C.top : C.chrome;
    out += `<text x="${cx.rank}" y="${y + ROW_H / 2 + 10}" text-anchor="middle" font-family="AT Black" font-size="28" letter-spacing="-1.1" fill="${col}">${String(i + 1).padStart(2, "0")}</text>`;
  }

  // Custom AT slogan + contacts, one compact plate
  out += contactPanel(L, AD_Y, W, AD_H, brush);
  // live footer strip
  out += metaRow(["Trực tiếp —", "Youtube|Custom AT", "Tiktok|Custom AT", "Inbox admin|giữ slot", "Custom AT|Season 2026", "|Booyah Esports"], TDB_H - 38, C.white, 15);
  return out;
}

/** Shadowed text without a filter (the per-request layer stays filter-free so it draws fast). */
const shText = (attrs: string, body: string, dy = 2) => `<text ${attrs.replace(/fill="[^"]*"/, 'fill="#000" fill-opacity="0.85"').replace(/ y="([\d.]+)"/, (_, y) => ` y="${f1(Number(y) + dy)}"`)}>${body}</text><text ${attrs}>${body}</text>`;

/** Small vector crown: chrome while Champion Rush is active, gold for the champion. */
export function crownSvg(x: number, y: number, size: number, kind: TdCrown): string {
  const gold = kind === "champion";
  const fill = gold ? "#ffc62e" : "#ebebeb";
  const edge = gold ? "#fff0a6" : "#a190ff";
  const s = size / 32;
  return `<g data-cpr="${kind}" transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s)})" stroke-linejoin="round"><path d="M3 10 8 16 16 5 24 16 29 10 27 25H5Z" fill="${fill}" stroke="${edge}" stroke-width="1.6"/><path d="M6 28H26" stroke="${fill}" stroke-width="3"/><circle cx="3" cy="9" r="2.5" fill="${fill}"/><circle cx="16" cy="4" r="2.5" fill="${fill}"/><circle cx="29" cy="9" r="2.5" fill="${fill}"/></g>`;
}

/** Logo disc of the live board: the team's logo, or its first letters. */
function disc(id: string, x: number, y: number, r: number, name: string, logo: string | null | undefined, lead: boolean, size: number): string {
  let out = `<circle cx="${x}" cy="${y}" r="${r}" fill="#121212" stroke="${lead ? C.ink : C.white}" stroke-opacity="${lead ? 1 : 0.5}" stroke-width="1.5"/>`;
  if (logo) {
    out += `<clipPath id="${id}"><circle cx="${x}" cy="${y}" r="${r - 1.5}"/></clipPath>`;
    out += `<image href="${esc(logo)}" x="${f1(x - r + 2)}" y="${f1(y - r + 2)}" width="${(r - 2) * 2}" height="${(r - 2) * 2}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${id})"/>`;
  } else {
    out += `<text x="${x}" y="${f1(y + size * 0.36)}" text-anchor="middle" font-family="AT Wide" font-size="${size}" fill="${C.chrome}">${esc(initials(name))}</text>`;
  }
  return out;
}

/** Date, slot ring, leader and the 15 rows — drawn per request. */
function topContent(input: TdBoardInput, slots: readonly string[]): string {
  const { rows, label, day, matches } = input;
  let out = "";
  // OVERALL note: after N matches (+ dropped)
  out += shText(`x="${L}" y="${SIDE_Y + 80}" font-family="AT Mono Bold" font-size="15" letter-spacing="0.3" fill="${C.dim}"`, esc(`SAU ${String(matches).padStart(2, "0")} TRẬN`));
  if (input.dropped?.length) out += shText(`x="${L}" y="${SIDE_Y + 102}" font-family="AT Mono Bold" font-size="15" letter-spacing="0.3" fill="${C.top}"`, esc(`BỎ TRẬN ${input.dropped.join(", ")}`));
  if (input.cpr) out += shText(`x="${R}" y="${SIDE_Y + 102}" text-anchor="end" font-family="AT Mono Bold" font-size="15" letter-spacing="0.3" fill="${C.booyah}"`, esc(input.cpr.championMatch ? `CPR ${input.cpr.target} · VÔ ĐỊCH TRẬN ${input.cpr.championMatch}` : `CHAMPION RUSH · MỐC ${input.cpr.target}`));
  // date
  const d = (day || "").split("/").map((s) => s.trim()).join(" / ") || "HÔM NAY";
  out += shText(`x="${L + 150}" y="${DATE_Y + 6}" font-family="AT Black" font-size="46" letter-spacing="-1.6" fill="${C.chrome}"`, esc(d.toUpperCase()), 3);
  // scored slot: bright, ringed (or written after the list when it is not one of the admin slots)
  const sr = slotRow(slots);
  const want = clean(label, 12);
  const hit = sr.items.find((it) => it.t === want || clean(it.t, 12) === want.replace(/\s+/g, ""));
  if (hit) {
    out += `<text x="${f1(hit.x)}" y="${SLOT_Y}" font-family="AT Black" font-size="${sr.size}" letter-spacing="-1" fill="${C.white}">${esc(hit.t)}</text>`;
    out += brushRing(hit.x + hit.w / 2, SLOT_Y - sr.size * 0.36, hit.w / 2 + 14, sr.size * 0.74, 4);
  } else if (want) {
    const w = blackW(want, 30);
    out += `<text x="${f1(R - w)}" y="${DATE_Y + 4}" font-family="AT Black" font-size="30" letter-spacing="-1" fill="${C.white}">${esc(want)}</text>`;
    out += brushRing(R - w / 2, DATE_Y - 8, w / 2 + 22, 26, 4);
  }

  // map cards: BOOYAH team, or dimmed when not played
  for (let i = 0; i < TDB_MAPS; i++) {
    const card = input.maps?.[i] ?? null;
    const x = cardX(i);
    if (card) {
      out += disc(`mp${i}`, x + 30, stripMid, 16, card.booyah.name, card.booyah.logo, false, 10);
      const name = fitName(card.booyah.name, 14);
      let size = 21;
      while (size > 13 && wideW(name, size) > CARD_W - CARD_NAME_X - 10) size -= 1;
      out += shText(`x="${f1(x + CARD_NAME_X)}" y="${f1(stripMid + size * 0.36)}" font-family="AT Wide" font-size="${size}" fill="${C.white}"`, esc(name));
      continue;
    }
    out += `<rect x="${f1(x)}" y="${MAP_Y}" width="${f1(CARD_W)}" height="${CARD_IMG}" fill="#050505" fill-opacity="0.7"/>`;
    out += `<rect x="${f1(x)}" y="${MAP_Y + CARD_IMG}" width="${f1(CARD_W)}" height="${CARD_STRIP}" fill="#0d0d0d"/>`;
    out += `<rect x="${f1(x + 0.5)}" y="${MAP_Y + 0.5}" width="${f1(CARD_W - 1)}" height="${CARD_H - 1}" fill="none" stroke="${C.white}" stroke-opacity="0.14"/>`;
    out += `<g opacity="0.75">${cardLabel(i, x)}</g>`;
    out += `<text x="${f1(x + 16)}" y="${f1(stripMid + 6)}" font-family="AT Mono Bold" font-size="16" letter-spacing="0.8" fill="${C.dim}">CHƯA THI ĐẤU</text>`;
  }

  // leader
  const lead = rows[0];
  if (lead) {
    out += disc("lead", L + 112, FB_Y + 126, 64, lead.name, lead.logo, false, 46);
    if (lead.cpr) out += crownSvg(L + 146, FB_Y + 40, 54, lead.cpr);
    const name = fitName(lead.name, 20);
    let size = 46;
    const maxW = R - 3 * 150 - 50 - (L + 230);
    while (size > 26 && wideW(name, size) > maxW) size -= 1;
    out += shText(`x="${L + 230}" y="${FB_Y + 164}" font-family="AT Black" font-size="${size}" letter-spacing="-1.2" fill="${lead.cpr === "champion" ? C.booyah : C.white}"`, esc(name), 3);
    const statX = R - 3 * 150 - 10;
    [lead.booyah, lead.kills, lead.points].forEach((v, i) => {
      out += shText(`x="${statX + i * 150}" y="${FB_Y + 196}" font-family="AT Black" font-size="54" letter-spacing="-2" fill="${C.chrome}"`, String(v), 3);
    });
  }

  // rows
  for (let i = 0; i < TDB_ROWS; i++) {
    const r = rows[i];
    const y = ROWS_TOP + i * ROW_H;
    const mid = y + ROW_H / 2;
    if (!r) { out += `<rect x="${L}" y="${y}" width="${W}" height="${ROW_H}" fill="#000" fill-opacity="0.6"/>`; continue; }
    const leadRow = i === 0;
    const lr = 16;
    const lx = cx.name + lr;
    out += disc(`lg${i}`, lx, mid, lr, r.name, r.logo, leadRow, 11);
    if (r.cpr) out += crownSvg(lx + 9, mid - 24, 25, r.cpr);
    const ink = leadRow ? C.ink : C.white;
    out += `<text x="${cx.name + lr * 2 + 14}" y="${mid + 9}" font-family="AT Wide" font-size="25" fill="${ink}">${esc(fitName(r.name))}</text>`;
    const num = leadRow ? C.ink : C.chrome;
    out += `<text x="${cx.booyah}" y="${mid + 10}" text-anchor="middle" font-family="AT Black" font-size="27" letter-spacing="-0.9" fill="${num}">${r.booyah}</text>`;
    out += `<text x="${cx.kill}" y="${mid + 10}" text-anchor="middle" font-family="AT Black" font-size="27" letter-spacing="-0.9" fill="${num}">${r.kills}</text>`;
    out += `<text x="${cx.pts}" y="${mid + 12}" text-anchor="middle" font-family="AT Black" font-size="33" letter-spacing="-1.1" fill="${leadRow ? C.ink : C.white}">${r.points}</text>`;
  }
  return out;
}

const open = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${TDB_W}" height="${TDB_H}" viewBox="0 0 ${TDB_W} ${TDB_H}">`;
const slotsOf = (input: TdBoardInput) => (input.slots?.length ? input.slots : DEFAULT_SLOTS);

/** The whole picture in one SVG. */
export function tdBoardSvg(input: TdBoardInput): string {
  const slots = slotsOf(input);
  return `${open}\n${DEFS}\n${baseContent(input.origin, input.promo ?? DEFAULT_TD_PROMO, slots)}\n${topContent(input, slots)}\n</svg>`;
}

/**
 * The same picture as two SVGs: `base` (fixed background/contact and scoring slots) and `top`, whose
 * first element is the drawn base (href TDB_BASE_HREF).
 */
export function tdBoardLayers(input: TdBoardInput): { base: string; top: string; baseHref: string } {
  const slots = slotsOf(input);
  const base = `${open}\n${DEFS}\n${baseContent(input.origin, input.promo ?? DEFAULT_TD_PROMO, slots)}\n</svg>`;
  const top = `${open}\n<image href="${TDB_BASE_HREF}" x="0" y="0" width="${TDB_W}" height="${TDB_H}"/>\n${topContent(input, slots)}\n</svg>`;
  return { base, top, baseHref: TDB_BASE_HREF };
}
