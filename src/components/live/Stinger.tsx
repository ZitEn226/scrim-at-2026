import type { CSSProperties } from "react";

import brushBar from "@/assets/live/brush-bar.png";

import type { Vars } from "./board-parts";
import { BG_URL, Brush, MetaRow, ScoreboardTitle, ThornTitle } from "./ignite";

/** Seconds until the board underneath starts revealing (the paint band is passing). */
export const STINGER_REVEAL = 2.05;
/** Seconds after which the stinger can be unmounted. */
export const STINGER_TOTAL = 2.9;

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Thin red / grey scan lines over the previous OBS scene (seeded, so SSR = hydration). */
const BARS = (() => {
  const r = rng(77);
  const tones = ["ff-bar-red", "ff-bar-bone", "ff-bar-red", "ff-bar-ink"];
  return Array.from({ length: 10 }, (_, i) => ({
    top: r() * 100,
    h: 2 + r() * 14,
    x: (r() - 0.5) * 240,
    w: 30 + r() * 70,
    left: r() * 60,
    tone: tones[i % tones.length]!,
    d: r() * 0.25,
  }));
})();

/** Red embers drifting up inside the stinger world. */
const SPARKS = Array.from({ length: 26 }, (_, i) => {
  const r = rng(400 + i);
  return { x: r() * 100, y: 30 + r() * 70, s: 3 + r() * 5, d: 0.3 + r() * 0.8, dx: (r() - 0.5) * 260 };
});

/** One vertical dry-brush stroke of the paint band (brush mask stood upright). */
function Stroke({ x, w, tone, tilt = 6 }: { x: number; w: number; tone: "red" | "bone" | "deep"; tilt?: number }) {
  return (
    <div className="ff-stroke" style={{ left: x - w / 2, width: w, "--tilt": `${tilt}deg`, "--w": `${w}px` } as Vars}>
      <span className={`ff-stroke-paint ff-stroke-${tone}`} style={{ WebkitMaskImage: `url("${brushBar}")`, maskImage: `url("${brushBar}")` }} />
    </div>
  );
}

/**
 * Charcoal paint band with dry-brush edges: it sweeps left → right and fully covers the
 * screen in the middle of its run (used by the intro and by the wipes between scenes).
 */
function PaintBand({ className, style }: { className: string; style?: CSSProperties | undefined }) {
  return (
    <div className={`ff-band ${className}`} style={style}>
      <div className="ff-band-core">
        <div className="ff-band-grain" />
      </div>
      <Stroke x={300} w={420} tone="red" tilt={5} />
      <Stroke x={170} w={110} tone="bone" tilt={8} />
      <Stroke x={470} w={160} tone="deep" tilt={3} />
      <Stroke x={3900} w={420} tone="red" tilt={-5} />
      <Stroke x={4040} w={110} tone="bone" tilt={-7} />
      <Stroke x={3730} w={160} tone="deep" tilt={-3} />
    </div>
  );
}

/**
 * Custom AT broadcast stinger, FFWS structure in the MSI 25 key-art language: the previous
 * scene glitches with an RGB-split logo, a red tear opens onto the charcoal stage with red
 * claws, the logo slams in, red brush circle + arrows paint around it while the grey
 * extended titles slide past, then a charcoal paint band with red dry-brush edges wipes
 * onto the board.
 */
export function Stinger({ logo, top = "CUSTOM AT", bottom = "SCOREBOARD" }: { logo: string; top?: string; bottom?: string }) {
  const titleSize = (t: string) => Math.round(Math.min(190, 1500 / (Math.max(4, t.length) * 0.86)));
  return (
    <div className="st-root ff-root" style={{ "--t0": "0s" } as Vars} aria-hidden="true">
      {/* 1 — glitch over the previous scene */}
      <div className="ff-glitch">
        {BARS.map((b, i) => (
          <div
            key={i}
            className={`ff-bar ${b.tone}`}
            style={{ top: `${b.top}%`, height: b.h, left: `${b.left}%`, width: `${b.w}%`, "--x": `${b.x}px`, "--d": `${b.d}s` } as Vars}
          />
        ))}
        <div className="ff-gl-logo">
          <img src={logo} alt="" className="ff-gl ff-gl-r" />
          <img src={logo} alt="" className="ff-gl ff-gl-c" />
          <img src={logo} alt="" className="ff-gl ff-gl-w" />
        </div>
      </div>

      {/* 2 — red tear line, then the charcoal stage opens from it */}
      <div className="ff-tear" />
      <div className="ff-world">
        <div className="ff-open">
          <div className="ff-shake">
            <img src={BG_URL} alt="" className="ff-stage" />
            <img src={BG_URL} alt="" className="ff-stage ff-stage-glow" />
            {SPARKS.map((s, i) => (
              <span key={i} className="ff-spark" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, "--d": `${s.d}s`, "--dx": `${s.dx}px` } as Vars} />
            ))}

            <div className="ff-meta ff-meta-top">
              <MetaRow items={["Custom —", "AT room|Free Fire", "Live|Standings", "Season|2026", "Booyah|Esports", "|AT 26"]} />
            </div>
            <div className="ff-meta ff-meta-bot">
              <MetaRow tone="red" items={["Trực tiếp —", "YouTube|Custom AT", "TikTok|Custom AT", "Free Fire —", "Custom AT|Season 2026", "|Booyah esports"]} />
            </div>

            <div className="ff-title ff-title-top">
              <ThornTitle text={top} size={titleSize(top)} thorns={0.9} />
            </div>
            <div className="ff-title ff-title-bot">
              {bottom.toUpperCase() === "SCOREBOARD" ? (
                <ScoreboardTitle height={380} style={{ marginBottom: -80 }} />
              ) : (
                <ThornTitle text={bottom} size={titleSize(bottom)} thorns={0.9} />
              )}
            </div>

            <Brush kind="circle" width={820} rotate={-10} delay={0.62} style={{ left: 960 - 410, top: 540 - 236 }} />
            <Brush kind="arrow" width={190} rotate={0} delay={0.82} style={{ left: 470, top: 250 }} />
            <Brush kind="arrow" width={170} rotate={180} delay={0.92} style={{ left: 1280, top: 640 }} />
            <Brush kind="bar" width={520} height={56} rotate={-4} delay={1.0} style={{ left: 700, top: 760 }} />

            <div className="ff-logo">
              <div className="ff-logo-glow" />
              <img src={logo} alt="" className="ff-logo-img" />
              <div className="ff-logo-shine" style={{ WebkitMaskImage: `url(${logo})`, maskImage: `url(${logo})` }} />
            </div>
          </div>
          <div className="ff-flash" />
        </div>
      </div>

      {/* 3 — paint band wipe onto the board */}
      <PaintBand className="ff-band-intro" />
      <img src={logo} alt="" className="ff-wipe-logo ff-wipe-logo-intro" />
    </div>
  );
}

/** Scene wipe (between boards): the screen is fully covered at this point, so the scene swaps. */
export const WIPE_SWAP = 0.55;
/** The next scene starts revealing this long after the swap. */
export const WIPE_REVEAL = 0.12;

/** Charcoal paint band with red dry-brush edges and the logo, used between scenes. */
export function SceneWipe({ logo, delay = 0 }: { logo?: string; /** seconds before the band starts its run */ delay?: number }) {
  const late = delay ? { animationDelay: `${delay}s` } : undefined;
  return (
    <div className="st-root" aria-hidden="true">
      <PaintBand className="ff-band-wipe" style={late} />
      {logo ? <img src={logo} alt="" className="ff-wipe-logo" style={late} /> : null}
    </div>
  );
}
