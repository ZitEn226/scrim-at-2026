import { useId, type CSSProperties, type ReactNode } from "react";

import fireAsset from "@/assets/live/green-fire.webp.asset.json";

import type { Vars } from "./board-parts";

/**
 * Comic / anime VFX kit for the live board: jagged layered frames, starbursts,
 * cel-shaded lightning, cartoon flames and the comic background. Every shape is
 * generated from a fixed seed so SSR and hydration draw identical paths, and every
 * looping motion is CSS (stepped "boil" frames for the hand-drawn look).
 */

export const FIRE_URL = fireAsset.url;

type Pt = readonly [number, number];

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const pts = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** [edge, from, to, count, length]: a cluster of spikes along one edge (0 top, 1 right, 2 BR chamfer, 3 bottom, 4 left, 5 TL chamfer). */
export type Spikes = readonly (readonly [number, number, number, number, number])[];

/**
 * Clean esports energy frame: chamfered panel with a soft outer glow, a teal print-offset
 * echo, gradient neon border, solid corner accents and a few crisp energy shards on the
 * sides (horizontal only, so they never reach neighbouring panels above or below).
 */
export function ComicFrame({
  w,
  h,
  chamfer = 24,
  tone = "neon",
  shards = true,
  className = "",
  style,
  children,
}: {
  w: number;
  h: number;
  /** kept for call-site compatibility */
  seed?: number;
  spikes?: Spikes;
  chamfer?: number;
  tone?: "neon" | "chrome";
  shards?: boolean;
  fill?: "dark" | "glass";
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const id = useId().replace(/:/g, "");
  const c = chamfer;
  const body = pts([
    [c, 0],
    [w, 0],
    [w, h - c],
    [w - c, h],
    [0, h],
    [0, c],
  ]);
  const edge = tone === "neon" ? "var(--neon)" : "var(--chrome)";
  const hot = tone === "neon" ? "var(--hl)" : "oklch(1 0 0)";
  return (
    <div className={`cm-frame relative ${className}`} style={{ width: w, height: h, ...style }}>
      <svg className="cm-frame-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor="var(--fw-row)" stopOpacity="0.96" />
            <stop offset="0.5" stopColor="var(--ink)" stopOpacity="0.95" />
            <stop offset="1" stopColor="var(--fw-deep)" stopOpacity="0.97" />
          </linearGradient>
          <linearGradient id={`b${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={hot} />
            <stop offset="0.28" stopColor={edge} />
            <stop offset="0.55" stopColor={edge} stopOpacity="0.25" />
            <stop offset="0.8" stopColor={edge} />
            <stop offset="1" stopColor={hot} />
          </linearGradient>
          <pattern id={`d${id}`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
            <circle cx="5" cy="5" r="1.6" fill="var(--neon)" />
          </pattern>
          <radialGradient id={`mg${id}`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id={`m${id}`}>
            <ellipse cx={w} cy={0} rx={w * 0.45} ry={h * 0.5} fill={`url(#mg${id})`} />
          </mask>
          <clipPath id={`c${id}`}>
            <polygon points={body} />
          </clipPath>
        </defs>
        <polygon points={body} className="cm-fr-glow" style={{ stroke: edge }} />
        <polygon points={body} transform="translate(7 7)" className="cm-fr-echo" />
        <polygon points={body} fill={`url(#g${id})`} />
        <g clipPath={`url(#c${id})`}>
          <rect width={w} height={h} fill={`url(#d${id})`} mask={`url(#m${id})`} opacity="0.22" />
          <path d={`M${w * 0.58} 0 L${w * 0.66} 0 L${w * 0.44} ${h} L${w * 0.36} ${h} Z`} className="cm-f-sheen" />
        </g>
        <polygon points={body} fill="none" stroke={`url(#b${id})`} strokeWidth="2" />
        {/* corner accents */}
        <path d={`M0 ${c + 34} L0 ${c} L${c} 0 L${c + 34} 0`} className="cm-fr-corner" style={{ stroke: hot }} />
        <path d={`M${w} ${h - c - 34} L${w} ${h - c} L${w - c} ${h} L${w - c - 34} ${h}`} className="cm-fr-corner" style={{ stroke: hot }} />
        <polygon points={`${w - 120},-5 ${w},-5 ${w},-1 ${w - 116},-1`} style={{ fill: edge }} />
        <polygon points={`0,${h + 1} 116,${h + 1} 120,${h + 5} 0,${h + 5}`} style={{ fill: edge }} />
        {shards ? (
          <g className="cm-fr-shards" style={{ fill: hot }}>
            <polygon points={`0,${c + 52} -22,${c + 60} 0,${c + 64}`} />
            <polygon points={`0,${c + 72} -14,${c + 77} 0,${c + 80}`} />
            <polygon points={`${w},${h - c - 64} ${w + 22},${h - c - 58} ${w},${h - c - 52}`} />
            <polygon points={`${w},${h - c - 44} ${w + 14},${h - c - 40} ${w},${h - c - 36}`} />
          </g>
        ) : null}
      </svg>
      <div className="relative h-full w-full">{children}</div>
    </div>
  );
}

/** Soft energy burst behind a logo: thin tapered rays + a glow core, slowly rotating. */
export function Starburst({ size, seed = 3, points = 28, className = "", style }: { size: number; seed?: number; points?: number; className?: string; style?: CSSProperties }) {
  const r = rng(seed);
  const c = size / 2;
  const R = size / 2;
  const rays = Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2 + (r() - 0.5) * 0.08;
    const len = R * (0.55 + r() * 0.45);
    const wd = 0.035 + r() * 0.03;
    const r0 = R * 0.3;
    const p: Pt[] = [
      [c + Math.cos(a - wd) * r0, c + Math.sin(a - wd) * r0],
      [c + Math.cos(a) * len, c + Math.sin(a) * len],
      [c + Math.cos(a + wd) * r0, c + Math.sin(a + wd) * r0],
    ];
    return { p: pts(p), o: 0.25 + r() * 0.55 };
  });
  const id = useId().replace(/:/g, "");
  return (
    <svg className={`cm-burst ${className}`} style={style} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <defs>
        <radialGradient id={`rg${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--hl)" stopOpacity="0.55" />
          <stop offset="0.4" stopColor="var(--neon)" stopOpacity="0.18" />
          <stop offset="1" stopColor="var(--neon)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={c} cy={c} r={R} fill={`url(#rg${id})`} />
      <g className="cm-burst-spin" style={{ transformOrigin: `${c}px ${c}px` }}>
        {rays.map((ray, i) => (
          <polygon key={i} points={ray.p} fill="var(--neon)" opacity={ray.o} />
        ))}
      </g>
      <circle cx={c} cy={c} r={R * 0.42} fill="none" stroke="var(--neon)" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="4 10" className="cm-burst-spin-rev" style={{ transformOrigin: `${c}px ${c}px` }} />
    </svg>
  );
}

/** Tapered, kinked ribbon along a polyline (cel-shaded anime lightning / flame stroke). */
function ribbon(line: Pt[], width: number, seed: number, taperStart = 0.25): string {
  const r = rng(seed);
  const n = line.length;
  const left: Pt[] = [];
  const right: Pt[] = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(n - 1, i + 1)]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    const t = i / (n - 1);
    const profile = t < taperStart ? 0.35 + (t / taperStart) * 0.65 : Math.pow(1 - (t - taperStart) / (1 - taperStart), 0.8);
    const wv = (width / 2) * profile * (0.65 + r() * 0.5);
    left.push([p[0] - (dy / l) * wv, p[1] + (dx / l) * wv]);
    right.push([p[0] + (dy / l) * wv, p[1] - (dx / l) * wv]);
  });
  return `M${pts(left).replace(/ /g, " L")} L${pts(right.reverse()).replace(/ /g, " L")} Z`;
}

/** Jagged polyline from a to b with sharp kinks (anime lightning). */
function zig(a: Pt, b: Pt, seg: number, amp: number, seed: number): Pt[] {
  const r = rng(seed);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const out: Pt[] = [a];
  for (let i = 1; i < seg; i++) {
    const t = i / seg;
    const o = (i % 2 ? 1 : -1) * amp * (0.4 + r() * 0.8);
    out.push([a[0] + dx * t - (dy / l) * o, a[1] + dy * t + (dx / l) * o]);
  }
  out.push(b);
  return out;
}

/** Cel-shaded anime lightning bolt with a branch, flashing on a loop. */
export function AnimeBolt({
  from,
  to,
  width = 34,
  seed = 1,
  className = "",
  style,
}: {
  from: Pt;
  to: Pt;
  width?: number;
  seed?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const main = zig(from, to, 9, width * 1.4, seed);
  const k = main[3]!;
  const bEnd: Pt = [k[0] + (to[0] - from[0]) * 0.32 + width * 3, k[1] + (to[1] - from[1]) * 0.36];
  const branch = zig(k, bEnd, 5, width * 0.9, seed + 5);
  const main2 = zig(from, to, 9, width * 1.4, seed + 50);
  return (
    <g className={`cm-abolt ${className}`} style={style}>
      <g className="cm-boil-a">
        <path d={ribbon(main, width, seed)} className="cm-f-bolt" />
        <path d={ribbon(branch, width * 0.55, seed + 3)} className="cm-f-bolt" />
        <path d={ribbon(main, width * 0.32, seed + 1)} className="cm-f-white" />
      </g>
      <g className="cm-boil-b">
        <path d={ribbon(main2, width, seed + 51)} className="cm-f-bolt" />
        <path d={ribbon(branch, width * 0.5, seed + 4)} className="cm-f-bolt" />
        <path d={ribbon(main2, width * 0.3, seed + 52)} className="cm-f-white" />
      </g>
    </g>
  );
}

/** Cartoon flame tongue: three nested tapered strokes (dark → neon → lime core). */
export function Flame({ x, y, h, lean = 0, seed = 1, delay = 0 }: { x: number; y: number; h: number; lean?: number; seed?: number; delay?: number }) {
  const line = (sd: number): Pt[] => {
    const r = rng(sd);
    const out: Pt[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      out.push([x + Math.sin(t * 6.5 + r() * 0.8) * h * 0.11 * (1 - t * 0.6) + lean * t * t * h, y - t * h]);
    }
    return out;
  };
  const a = line(seed);
  const b = line(seed + 31);
  const W = h * 0.5;
  return (
    <g className="cm-flame" style={{ "--d": `${delay}s`, transformOrigin: `${x}px ${y}px` } as Vars}>
      <g className="cm-boil-a">
        <path d={ribbon(a, W, seed, 0.18)} className="cm-f-flame0" />
        <path d={ribbon(a, W * 0.62, seed + 1, 0.18)} className="cm-f-flame1" />
        <path d={ribbon(a, W * 0.28, seed + 2, 0.2)} className="cm-f-flame2" />
      </g>
      <g className="cm-boil-b">
        <path d={ribbon(b, W * 1.05, seed + 3, 0.18)} className="cm-f-flame0" />
        <path d={ribbon(b, W * 0.6, seed + 4, 0.18)} className="cm-f-flame1" />
        <path d={ribbon(b, W * 0.26, seed + 5, 0.2)} className="cm-f-flame2" />
      </g>
    </g>
  );
}

/** A row of cartoon flames rising from a baseline (SVG, sized w×h). */
export function FlameRow({ w, h, count = 9, seed = 1, className = "" }: { w: number; h: number; count?: number; seed?: number; className?: string }) {
  const r = rng(seed);
  const flames = Array.from({ length: count }, (_, i) => ({
    x: (w / count) * (i + 0.5) + (r() - 0.5) * (w / count) * 0.6,
    hh: h * (0.5 + r() * 0.5),
    lean: (r() - 0.5) * 0.5,
    d: -r() * 2,
  }));
  return (
    <svg className={`cm-flames ${className}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {flames.map((f, i) => (
        <Flame key={i} x={f.x} y={h + 6} h={f.hh} lean={f.lean} seed={seed * 13 + i} delay={f.d} />
      ))}
    </svg>
  );
}

/** Classic fat comic lightning glyph (pow-style) with offset print layers. */
export function ZapGlyph({ size, className = "", style }: { size: number; className?: string; style?: CSSProperties }) {
  const P = "56,0 18,58 44,58 26,100 84,36 58,36 74,0";
  return (
    <svg className={`cm-zap ${className}`} style={style} width={size * 0.84} height={size} viewBox="0 0 84 100" aria-hidden="true">
      <polygon points={P} transform="translate(5 4)" className="cm-f-teal" />
      <polygon points={P} className="cm-f-lime cm-f-ink-stroke" />
      <polyline points="54,8 30,52" className="cm-f-hi" />
    </svg>
  );
}

const EMBERS = Array.from({ length: 26 }, (_, i) => {
  const r = rng(900 + i);
  return { x: r() * 100, s: 5 + r() * 9, dur: 5 + r() * 6, delay: -r() * 10, drift: (r() - 0.5) * 160 };
});

/**
 * Persistent comic VFX background: speed rays, halftone fields, green fire and cartoon
 * flames along the bottom, anime lightning flashes, pow glyphs and rising embers.
 */
export function ComicBackdrop() {
  return (
    <div className="cm-bg" aria-hidden="true">
      <div className="cm-rays" />
      <div className="cm-halftone cm-ht-tl" />
      <div className="cm-halftone cm-ht-br" />
      <img src={FIRE_URL} alt="" className="cm-fire-img" />
      <svg className="cm-bolts" viewBox="0 0 1920 1080" preserveAspectRatio="none">
        <AnimeBolt from={[-10, 330]} to={[-60, 620]} width={22} seed={3} className="cm-flash-1" />
        <AnimeBolt from={[1935, 330]} to={[1990, 640]} width={22} seed={8} className="cm-flash-2" />
        <AnimeBolt from={[-40, 760]} to={[110, 1120]} width={20} seed={12} className="cm-flash-3" />
        <AnimeBolt from={[1960, 740]} to={[1830, 1120]} width={20} seed={17} className="cm-flash-4" />
      </svg>
      {EMBERS.map((e, i) => (
        <span
          key={i}
          className="cm-ember"
          style={{ left: `${e.x}%`, width: e.s, height: e.s, "--dur": `${e.dur}s`, "--delay": `${e.delay}s`, "--drift": `${e.drift}px` } as Vars}
        />
      ))}
    </div>
  );
}
