import scoreboardTitle from "@/assets/live/scoreboard-title.png.asset.json";
import type { CSSProperties, ReactNode } from "react";

import bgAsset from "@/assets/live/bg-msi-charcoal.jpg";
import brushArrow from "@/assets/live/brush-arrow.png";
import brushBar from "@/assets/live/brush-bar.png";
import brushCircle from "@/assets/live/brush-circle.png";
import booyahSvg from "@/assets/live/booyah-mark.svg";

import type { Vars } from "./board-parts";

/**
 * "Ignite" broadcast kit (MSI 2025 key-art look): the BOOYAH! lettering as an exact
 * vector mask, light-grey extended titles, staggered mono meta rows, red
 * dry-brush annotations (circle / arrow / bar) and the charcoal stage with red claws. Every random shape uses a fixed seed (SSR = hydration).
 */

export const BG_URL = bgAsset;
export const BOOYAH_URL = booyahSvg;
/** width / height of the BOOYAH! lettering */
export const BOOYAH_RATIO = 4816.3 / 863.68;

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type MarkTone = "yellow" | "black" | "bone" | "red";

/** The BOOYAH! lettering of the brand sheet, filled with one tone (vector, sharp at any size). */
export function BooyahMark({ width, tone = "yellow", className = "", style }: { width: number; tone?: MarkTone; className?: string; style?: CSSProperties }) {
  return (
    <span
      role="img"
      aria-label="BOOYAH!"
      className={`ig-mark ig-mark-${tone} ${className}`}
      style={{ width, height: width / BOOYAH_RATIO, WebkitMaskImage: `url("${booyahSvg}")`, maskImage: `url("${booyahSvg}")`, ...style }}
    />
  );
}

/**
 * Bone-white extended black title with a worn print texture. (It used to sprout thorns; they were
 * removed because they looked messy, the name stays so every scene keeps working.) `thorns` is ignored.
 */
export function ThornTitle({
  text,
  size,
  thorns: _thorns = 1,
  className = "",
  tone = "bone",
  style,
}: {
  text: string;
  size: number;
  thorns?: number;
  className?: string;
  tone?: "bone" | "red" | "ink";
  style?: CSSProperties;
}) {
  return (
    <span className={`ig-thorn ig-thorn-${tone} ${className}`} style={{ fontSize: size, ...style }}>
      <span className="ig-thorn-text">{text}</span>
    </span>
  );
}

/**
 * Staggered monospace label strip (MSI key art): each item is one or two lines —
 * "A|B" puts B on the second line, a leading "|" sits the item on the second line only,
 * a trailing " —" draws the long rule after the word.
 */
export function MetaRow({ items, tone = "violet", className = "", style }: { items: string[]; tone?: "violet" | "red"; className?: string; style?: CSSProperties }) {
  return (
    <div className={`ig-meta ig-meta-${tone} ${className}`} style={style}>
      {items.map((it, i) => {
        const [a = "", b = ""] = it.split("|");
        const rule = (t: string) =>
          t.endsWith(" —") ? (
            <>
              {t.slice(0, -2)}
              <span className="ig-meta-rule" />
            </>
          ) : (
            t || "\u00a0"
          );
        return (
          <span key={i} className="ig-meta-item">
            <span className="ig-meta-line">{rule(a)}</span>
            <span className="ig-meta-line">{rule(b)}</span>
          </span>
        );
      })}
    </div>
  );
}

const BRUSH = {
  circle: { url: brushCircle, ratio: 900 / 506 },
  arrow: { url: brushArrow, ratio: 900 / 896 },
  bar: { url: brushBar, ratio: 900 / 96 },
} as const;

/**
 * Hand-painted red dry-brush annotation (MSI 25 square: circles, arrows, X, underline bars).
 * The arrow points to the bottom-right; rotate / flip it to aim. It paints itself on after `delay`.
 */
export function Brush({
  kind,
  width,
  height,
  rotate = 0,
  flip = false,
  delay = 0,
  className = "",
  style,
}: {
  kind: keyof typeof BRUSH;
  width: number;
  height?: number;
  rotate?: number;
  flip?: boolean;
  delay?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const b = BRUSH[kind];
  const h = height ?? width / b.ratio;
  return (
    <div
      aria-hidden="true"
      className={`ig-brush-pos pointer-events-none absolute ${className}`}
      style={{ width, height: h, transform: `rotate(${rotate}deg) scaleX(${flip ? -1 : 1})`, ...style }}
    >
      <div className={`lb-a ${kind === "circle" ? "ig-brush-ring" : "ig-brush-paint"} h-full w-full`} style={{ "--d": `${delay}s` } as Vars}>
        <span className="ig-brush" style={{ WebkitMaskImage: `url("${b.url}")`, maskImage: `url("${b.url}")` }} />
      </div>
    </div>
  );
}

/** Brush X mark: two short bars crossed. */
export function BrushX({ size, delay = 0, style }: { size: number; delay?: number; style?: CSSProperties }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute" style={{ width: size, height: size, ...style }}>
      <Brush kind="bar" width={size * 1.2} height={size * 0.16} rotate={35} delay={delay} style={{ left: -size * 0.1, top: size * 0.42 }} />
      <Brush kind="bar" width={size} height={size * 0.12} rotate={-38} flip delay={delay + 0.12} style={{ left: 0, top: size * 0.44 }} />
    </div>
  );
}

const EMBERS = Array.from({ length: 18 }, (_, i) => {
  const r = rng(1200 + i);
  return { x: r() < 0.5 ? r() * 22 : 78 + r() * 22, s: 2 + r() * 4, dur: 7 + r() * 7, delay: -r() * 12, drift: (r() - 0.5) * 200 };
});

/** Persistent stage: flat charcoal key art with red claws from the edges (pulsing glow), embers, grain. */
export function IgniteBackdrop() {
  return (
    <div className="ig-bg" aria-hidden="true">
      <img src={bgAsset} alt="" className="ig-bg-img" />
      <img src={bgAsset} alt="" className="ig-bg-img ig-bg-glow" />
      {EMBERS.map((e, i) => (
        <span
          key={i}
          className="ig-ember"
          style={{ left: `${e.x}%`, width: e.s, height: e.s, "--dur": `${e.dur}s`, "--delay": `${e.delay}s`, "--drift": `${e.drift}px` } as Vars}
        />
      ))}
      <div className="ig-scratch" />
    </div>
  );
}

/** Aspect ratio (w/h) of the uploaded SCOREBOARD wordmark; its letters fill roughly the middle third vertically. */
export const SCOREBOARD_TITLE_RATIO = 1906 / 618;
export const SCOREBOARD_TITLE_URL = scoreboardTitle.url;

/** The organiser's own jagged SCOREBOARD wordmark with a looping light sweep across the letters. */
export function ScoreboardTitle({ height, className = "", style }: { height: number; className?: string; style?: CSSProperties }) {
  const width = Math.round(height * SCOREBOARD_TITLE_RATIO);
  return (
    <div className={`ms-sb ${className}`} style={{ width, height, ...style }}>
      <img src={SCOREBOARD_TITLE_URL} alt="SCOREBOARD" className="ms-sb-img" draggable={false} />
      <div className="ms-sb-shine" style={{ "--sb-mask": `url(${SCOREBOARD_TITLE_URL})` } as CSSProperties} />
    </div>
  );
}
