import type { CSSProperties } from "react";

import { COUNT, DROP, LINEUP, RUNDOWN } from "@/lib/live/intro-timeline";
import type { MapArea } from "@/lib/live/intro-areas";
import type { TodayMap } from "@/lib/live/today-maps";

import { Brush, BrushX, ThornTitle } from "./ignite";

/**
 * Shots 2–5 of the map intro (see `intro-timeline.ts`), built from the live board kit (charcoal
 * stage, bone hairlines, mono violet labels, bone titles, red dry-brush marks, charcoal
 * plates): the drop-zone dive onto the overhead map card, today's four maps, the lineup with
 * "TRẬN" and the match number on a red brush bar, and the 3 · 2 · 1 countdown. CSS animations on transform/opacity only, so OBS keeps up.
 */

const v = (vars: Record<string, string | number>, extra?: CSSProperties) => ({ ...vars, ...extra }) as CSSProperties;
const s = (n: number) => `${n.toFixed(2)}s`;

/** Fixed sparks so SSR and hydration match: x (px), size, start offset, rise duration, drift. */
const SPARKS = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 389 + 70) % 1880,
  r: 3 + ((i * 7) % 6),
  o: (i * 0.29) % 1.6,
  dur: 1.8 + (i % 5) * 0.35,
  dx: ((i * 53) % 160) - 80,
}));

/**
 * Shot 2: on the charcoal stage the overhead map card tilts flat and zooms in like a falling camera;
 * a HUD (grid, radar sweep, altitude counter, corner brackets) scans it, a red brush circle paints
 * itself around the drop point with a shockwave, the drop tag slams in, then the screen flashes.
 */
export function DropZone({ overview, top, bottom, no, area = null }: { overview: string; top: string; bottom: string; no: string; area?: MapArea | null }) {
  const { start, lock, flash } = DROP;
  // with the organiser's area pack the drop locks onto one area of the map, otherwise the map itself
  const name = area ? area.name.toUpperCase() : `${top} ${bottom}`;
  const nameSize = Math.min(92, Math.floor(680 / (Math.max(4, [...name].length) * 0.9)));
  return (
    <div className="in-shot" style={v({ "--in": s(start), "--out": s(flash) })}>
      {/* the island below: the board's map card, tilted, zooming in as the camera falls */}
      <div className="dz-ground" style={v({ "--d": s(start), "--dur": s(flash - start + 0.1) })}>
        <div className="ms-card mi-map-card" style={{ position: "absolute", inset: 0 }}>
          <div className="dz-map" style={{ backgroundImage: `url(${overview})` }} />
          <div className="dz-grid" />
          <div className="dz-sweep" style={v({ "--d": s(start + 0.2) })} />
          <div className="ms-grain" />
        </div>
      </div>
      {Array.from({ length: 7 }, (_, i) => (
        <i key={i} className="in-cloud dz-smoke" style={v({ "--d": s(start - ((i * 0.37) % 1.6)), "--x": `${((i * 263) % 1920) - 200}px`, "--w": `${560 + (i % 4) * 180}px`, "--sp": `${1.5 + (i % 3) * 0.45}s` })} />
      ))}
      <div className="in-speedlines dz-lines" />
      <div className="mi-vignette" />

      {/* HUD */}
      <div className="dz-hud">
        {[0, 1, 2, 3].map((k) => (
          <i key={k} className={`dz-corner dz-c${k}`} style={v({ "--d": s(start + 0.15 + k * 0.05) })} />
        ))}
        <div className="dz-rings" style={v({ "--d": s(start + 0.35) })}>
          <i className="dz-ring dz-r1" />
          <i className="dz-ring dz-r3" />
          <i className="dz-cross" />
        </div>
        <Brush kind="circle" width={420} delay={lock - 0.05} style={{ left: 960 - 210, top: 560 - 118 }} />
        <div className="dz-dot" style={v({ "--d": s(lock) })} />
        <div className="dz-shock" style={v({ "--d": s(lock) })} />
        <div className="dz-streak" style={v({ "--d": s(lock) })} />

        <div className="mi-a lb-rise dz-alt" style={v({ "--d": s(start + 0.3) })}>
          <span className="ms-side-k">
            Độ cao <span className="ms-rule !w-10" />
          </span>
          <div className="flex items-baseline gap-2">
            <b className="dz-alt-n ms-xt" style={v({ "--d": s(start + 0.3), "--dur": s(lock - start - 0.3) })} />
            <span className="ms-side-k">m</span>
          </div>
        </div>
        <div className="mi-a lb-rise dz-alt dz-alt-r" style={v({ "--d": s(start + 0.4) })}>
          <span className="ms-side-k">
            Trận <span className="ms-rule !w-10" />
          </span>
          <b className="ms-xt text-[64px] leading-none">{no}</b>
        </div>

        <Brush kind="arrow" width={120} flip rotate={6} delay={lock + 0.1} style={{ left: 990, top: 440 }} />
        {/* the plate pops in with its text at the lock, so no empty charcoal box hangs over the map before */}
        <div className="dz-tag mi-a cm-pop ms-panel" style={v({ "--d": s(lock - 0.05) }, { left: 1110, top: 350, padding: "18px 34px 26px" })}>
          <div className="mi-a lb-from-left ms-head flex items-center gap-3" style={v({ "--d": s(lock + 0.05) })}>
            Điểm nhảy <span className="ms-rule" />{area ? <> {top} {bottom}</> : null}
          </div>
          <div className="relative mt-3">
            <Brush kind="bar" width={[...name].length * nameSize * 0.82 + 80} height={nameSize * 0.6} delay={lock + 0.25} style={{ left: -30, top: nameSize * 0.36, zIndex: 0 }} />
            <div className="mi-a cm-slam relative" style={v({ "--d": s(lock + 0.12) })}>
              <ThornTitle text={name} size={nameSize} thorns={0.7} />
            </div>
          </div>
        </div>
      </div>
      {area && (
        <div className="dz-area mi-a cm-pop ms-card" style={v({ "--d": s(lock + 0.35) }, { left: 1110, top: 600 })}>
          <img src={area.zoom} alt="" />
          <div className="ms-card-shade" />
          <div className="ms-card-label !text-[18px]">Khu vực <span className="ms-rule !w-8" /> {area.name}</div>
        </div>
      )}
      <div className="in-flash" style={v({ "--d": s(flash - 0.12) })} />
    </div>
  );
}

/** Rising sparks and a light sweep over the TRẬN title (the stage keeps its own embers and claws). */
export function LineupFx() {
  return (
    <>
      <div className="lx-sparks">
        {SPARKS.map((p, i) => (
          <i key={i} style={v({ "--d": s(LINEUP.start + p.o), "--dur": s(p.dur), "--dx": `${p.dx}px` }, { left: p.x, width: p.r, height: p.r })} />
        ))}
      </div>
      <div className="lx-sweep" style={v({ "--d": s(LINEUP.word + 0.2) })} />
    </>
  );
}

/** Thorned "TRẬN" in bone and the match number in ink on a red brush bar (the board's rank-1 look). */
export function TranTitle({ no }: { no: string }) {
  const size = 210;
  return (
    <div className="flex items-end justify-center gap-10">
      <div className="mi-a cm-slam" style={v({ "--d": s(LINEUP.word) })}>
        <ThornTitle text="TRẬN" size={size} thorns={1} />
      </div>
      <div className="relative" style={{ paddingInline: 30 }}>
        <Brush kind="bar" width={[...no].length * size * 0.86 + 110} height={size * 0.78} delay={LINEUP.num - 0.1} style={{ left: -25, top: size * 0.08, zIndex: 0 }} />
        <div className="mi-a cm-slam relative" style={v({ "--d": s(LINEUP.num) })}>
          <ThornTitle text={no} size={size} thorns={0.6} tone="ink" />
        </div>
      </div>
    </div>
  );
}

/** where each lineup slot stands (left edge, image height); official cover art is 220×394 */
const SLOTS = [
  { left: 300, h: 640, z: 2 },
  { left: 765, h: 720, z: 3 },
  { left: 1270, h: 640, z: 2 },
] as const;
const ART_RATIO = 220 / 394;

/** Lineup characters: each slams down onto a red dry-brush bar with a bone shockwave. */
export function LineupChars({ chars }: { chars: (string | undefined)[] }) {
  return (
    <>
      {SLOTS.map((slot, i) => {
        const src = chars[i];
        if (!src) return null;
        const w = Math.round(slot.h * ART_RATIO);
        const at = LINEUP.chars[i === 1 ? 2 : i === 0 ? 0 : 1];
        return (
          <div key={i} className="in-slot" style={{ left: slot.left, width: w, height: slot.h, zIndex: slot.z }}>
            <Brush kind="bar" width={w * 1.5} height={54} rotate={i === 1 ? 0 : i === 0 ? -3 : 3} delay={at + 0.4} style={{ left: -w * 0.25, bottom: -6 }} />
            <div className="in-wave" style={v({ "--d": s(at + 0.45) })} />
            <img src={src} alt="" className="in-char" style={v({ "--d": s(at) })} />
          </div>
        );
      })}
    </>
  );
}

/** Shot 3: today's four maps dealt as board cards; this match's card lifts and gets a red brush circle. */
export function Rundown({ maps, current, date, slot }: { maps: TodayMap[]; current: number; date?: string | undefined; slot?: string | null | undefined }) {
  const W = 380;
  const gap = 44;
  const left0 = (1920 - (maps.length * W + (maps.length - 1) * gap)) / 2;
  const two = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="in-shot" style={v({ "--in": s(RUNDOWN.start), "--out": s(RUNDOWN.out) })}>
      <div className="mi-vignette" />
      <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: 120 }}>
        <div className="mi-a lb-fade ms-head flex items-center gap-3 !text-[22px]" style={v({ "--d": s(RUNDOWN.start + 0.1) })}>
          <span className="ms-rule" /> Custom AT <span className="ms-rule" /> {[date, slot ? `Khung ${slot}` : ""].filter(Boolean).join(" · ") || "Season 2026"} <span className="ms-rule" />
        </div>
        <div className="relative mt-4">
          <Brush kind="bar" width={900} height={74} delay={RUNDOWN.start + 0.35} style={{ left: -20, top: 72, zIndex: 0 }} />
          <div className="mi-a cm-slam relative" style={v({ "--d": s(RUNDOWN.start + 0.2) })}>
            <ThornTitle text="LỊCH HÔM NAY" size={128} thorns={0.8} />
          </div>
        </div>
      </div>
      {maps.map((m, i) => {
        const pick = m.no === current;
        const at = RUNDOWN.cards[i] ?? RUNDOWN.cards[RUNDOWN.cards.length - 1]!;
        return (
          <div key={m.no} className={`rd-card ${pick ? "rd-pick" : "rd-dim"}`} style={v({ "--p": s(RUNDOWN.pick) }, { left: left0 + i * (W + gap), top: 466, width: W, height: W + 120, zIndex: pick ? 2 : 1 })}>
            <div className="mi-a cm-pop h-full w-full" style={v({ "--d": s(at) })}>
              <div className="ms-card mi-map-card" style={{ position: "absolute", inset: 0 }}>
                <img src={m.overview} alt="" className="h-full w-full object-cover" style={{ height: W }} />
                <div className="ms-card-shade" />
                <div className="ms-grain" />
                <div className="ms-card-label !text-[18px]">
                  Trận <span className="ms-rule !w-8" /> {two(m.no)}
                </div>
                <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 px-5 pb-5">
                  <span className="ms-side-k">{m.en}</span>
                  <span className="ms-xt whitespace-nowrap leading-none" style={{ fontSize: Math.min(34, Math.floor((W - 48) / ([...`${m.top} ${m.bottom}`].length * 0.8))) }}>{`${m.top} ${m.bottom}`}</span>
                </div>
              </div>
            </div>
            {pick ? (
              <>
                <Brush kind="circle" width={W + 190} delay={RUNDOWN.pick + 0.1} style={{ left: -95, top: (W + 120) / 2 - (W + 190) / 1.78 / 2 }} />
                <div className="mi-a cm-slam absolute" style={v({ "--d": s(RUNDOWN.pick + 0.3) }, { left: 24, top: -62 })}>
                  <div className="relative">
                    <Brush kind="bar" width={250} height={48} delay={RUNDOWN.pick + 0.3} style={{ left: -16, top: 4, zIndex: 0 }} />
                    <span className="ms-xt relative text-[30px] leading-none" style={{ color: "var(--ink)" }}>Trận này</span>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        );
      })}
      <div className="in-flash" style={v({ "--d": s(RUNDOWN.out - 0.12) })} />
    </div>
  );
}

/** Shot 5: 3 · 2 · 1 slam in over a red brush circle, then "BẮT ĐẦU!" on a red brush bar. */
export function Countdown({ no, en }: { no: string; en: string }) {
  return (
    <div className="in-shot" style={v({ "--in": s(COUNT.start), "--out": s(COUNT.go + 3) })}>
      <div className="mi-vignette" />
      <div className="cd-ring" style={v({ "--o": s(COUNT.go) })}>
        <Brush kind="circle" width={820} delay={COUNT.start + 0.05} style={{ left: 960 - 410, top: 540 - 230 }} />
        <BrushX size={70} delay={COUNT.start + 0.3} style={{ left: 1420, top: 250 }} />
      </div>
      {COUNT.ticks.map((at, i) => (
        <div key={i} className="cd-num" style={v({ "--d": s(at) })}>
          <ThornTitle text={String(3 - i)} size={420} thorns={0.9} />
        </div>
      ))}
      <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: 300 }}>
        <div className="mi-a lb-fade ms-head flex items-center gap-3 !text-[24px]" style={v({ "--d": s(COUNT.go + 0.2) })}>
          <span className="ms-rule" /> Trận {no} <span className="ms-rule" /> {en} <span className="ms-rule" />
        </div>
        {/* room for the stacked marks of Ắ / Ầ above the letters, so they never touch the label */}
        <div className="relative mt-[104px]">
          <Brush kind="bar" width={1180} height={150} delay={COUNT.go + 0.05} style={{ left: -60, top: 80, zIndex: 0 }} />
          <div className="mi-a cm-slam relative" style={v({ "--d": s(COUNT.go) })}>
            <ThornTitle text="BẮT ĐẦU!" size={230} thorns={1.1} />
          </div>
        </div>
      </div>
      <div className="in-flash" style={v({ "--d": s(COUNT.go - 0.08) })} />
    </div>
  );
}
