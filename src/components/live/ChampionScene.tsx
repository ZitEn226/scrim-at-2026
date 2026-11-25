import type { CSSProperties } from "react";

import type { BoardView } from "@/lib/live-match/board";

import silA from "@/assets/live/silhouettes/silhouette-a.webp.asset.json";
import silB from "@/assets/live/silhouettes/silhouette-b.webp.asset.json";
import silC from "@/assets/live/silhouettes/silhouette-c.webp.asset.json";

import { Logo, Num, SpinLogo, d, type Vars } from "./board-parts";
import { SquadPlayer } from "./BooyahSplash";
import { Side } from "./ClassicBoard";
import { Brush, BrushX, MetaRow, ThornTitle } from "./ignite";

type Champion = NonNullable<BoardView["champion"]>;
const L = 56;
/** where the champion's players stand (feet line) */
const FLOOR = 930;
/** players by kill order: top two front and centre, the other two behind at the sides */
const SLOTS = [
  { cx: 1160, w: 420, h: 780, z: 4, dl: 1.25 },
  { cx: 1500, w: 420, h: 780, z: 3, dl: 1.35 },
  { cx: 890, w: 340, h: 640, z: 2, dl: 1.45 },
  { cx: 1770, w: 340, h: 640, z: 1, dl: 1.55 },
];

/** Three faceless, arms-crossed stand-ins (different hair and stance) for players without a photo. */
export const CHAMPION_SILHOUETTES = [silA.url, silB.url, silC.url] as const;

/**
 * Who stands on the CHAMPION stage: photographed members first, then the team's other players as
 * silhouettes in rotation (A, B, C) so two empty places never look the same. Max 4 people.
 */
export function championLineup(c: Pick<Champion, "squad"> & { extras?: Champion["extras"] }) {
  const people = c.squad.slice(0, 4).map((p) => ({ ...p, silhouette: false }));
  (c.extras ?? []).slice(0, 4 - people.length).forEach((p, i) => {
    people.push({ ...p, photo: CHAMPION_SILHOUETTES[i % 3]!, silhouette: true });
  });
  return people;
}

const rng = (seed: number) => {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
};

/** Fixed-seed confetti (BOOYAH yellow, red, chrome) so SSR and hydration draw the same pieces. */
const CONFETTI = (() => {
  const r = rng(20260);
  return Array.from({ length: 30 }, (_, i) => ({
    x: r() * 100,
    w: 8 + r() * 12,
    h: 14 + r() * 18,
    dur: 5 + r() * 5,
    delay: 1.4 + r() * 7,
    spin: (r() < 0.5 ? -1 : 1) * (360 + r() * 540),
    drift: (r() - 0.5) * 220,
    tone: i % 3,
  }));
})();
const SPARKS = (() => {
  const r = rng(777);
  return Array.from({ length: 12 }, () => ({ x: r() * 100, s: 3 + r() * 5, dur: 3 + r() * 4, delay: r() * 6 }));
})();

function Confetti() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ zIndex: 12 }}>
      {CONFETTI.map((c, i) => (
        <span
          key={i}
          className={`ch-confetti ch-confetti-${c.tone}`}
          style={{ left: `${c.x}%`, width: c.w, height: c.h, "--cd": `${c.delay}s`, "--cdur": `${c.dur}s`, "--spin": `${c.spin}deg`, "--drift": `${c.drift}px` } as CSSProperties}
        />
      ))}
      {SPARKS.map((c, i) => (
        <span key={`s${i}`} className="ch-spark" style={{ left: `${c.x}%`, width: c.s, height: c.s, "--cd": `${c.delay}s`, "--cdur": `${c.dur}s` } as CSSProperties} />
      ))}
    </div>
  );
}

/**
 * The CHAMPION word in the board's own title style: bone extended letters with thorns on a red
 * dry-brush bar, slamming in and then pumping on the beat like the BOOYAH! lettering.
 */
function ChampionWord({ size, delay = 0.1 }: { size: number; delay?: number }) {
  const w = Math.round(size * 8 * 0.86);
  return (
    <div className="relative" style={{ width: w, height: size * 1.05 }}>
      <Brush kind="bar" width={w * 1.08} height={size * 0.62} rotate={-2} delay={delay + 0.35} style={{ left: -w * 0.04, top: size * 0.3 }} />
      <div className="lb-a vs-slam absolute inset-0" style={d(delay)}>
        <div className="vs-beat" style={{ "--ph": "0s", "--d": `${delay}s` } as Vars}>
          <ThornTitle text="CHAMPION" size={size} thorns={1.1} />
        </div>
      </div>
    </div>
  );
}

/** Runner-ups under the champion: TOP 2 and TOP 3 of the overall table, as board rows. */
function RunnersUp({ view, delay, width }: { view: BoardView; delay: number; width: number }) {
  const rows = view.rows.slice(1, 3);
  if (!rows.length) return null;
  return (
    <div className="flex flex-col gap-2" style={{ width }}>
      {rows.map((r, i) => (
        <div key={r.key} className="lb-a lb-from-left ms-panel flex h-[62px] items-center gap-4 pl-4 pr-5" style={d(delay + i * 0.12)}>
          <span className="ms-head !text-brush w-[64px] shrink-0">Top {i + 2}</span>
          <Logo src={view.logos[r.key]} name={r.name} size={44} />
          <span className="ch-runner-name min-w-0 flex-1">{r.name}</span>
          <span className="ms-head !text-chrome shrink-0">{r.points} pts</span>
        </div>
      ))}
    </div>
  );
}

function Stats({ c, view, delay, className = "", style }: { c: Champion; view: BoardView; delay: number; className?: string; style?: CSSProperties }) {
  const second = view.rows[1]?.points;
  const stats = [
    { label: "Booyah", value: c.booyah },
    { label: "Kill", value: c.kills },
    { label: "Trận", value: view.played },
    second === undefined ? { label: "Tổng điểm", value: c.points, hl: true } : { label: "Hơn Top 2", value: Math.max(0, c.points - second), plus: true, hl: true },
  ];
  return (
    <div className={`grid grid-cols-4 ${className}`} style={style}>
      {stats.map((s, i) => (
        <div key={s.label} className={`lb-a lb-rise relative pl-6 ${i ? "border-l border-chrome/20" : ""}`} style={d(delay + i * 0.08)}>
          <div className={`ms-head ${s.hl ? "!text-brush" : ""}`}>{s.label}</div>
          <div className="ms-stat-v mt-2">
            {"plus" in s && "+"}
            <Num value={s.value} delay={delay + 0.1 + i * 0.08} />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Final CHAMPION ending (~1 minute) for the overall top 1 after the last match, in the same
 * broadcast language as every other scene: charcoal stage, staggered mono label strips, side
 * texts, spinning Custom AT logo, a bone thorn CHAMPION title on a red brush bar, the charcoal
 * hero plate with brush annotations, totals, TOP 2 / TOP 3 rows and confetti. Registered member
 * photos stand on the right when they matched; otherwise the team logo is the hero.
 */
export function ChampionScene({ view, champion: c }: { view: BoardView; champion: Champion }) {
  const games = String(view.played).padStart(2, "0");
  const squad = championLineup(c);
  const meta = (
    <div className="lb-a lb-fade absolute top-[14px]" style={{ ...d(0.05), left: L, right: L, zIndex: 14 }}>
      <MetaRow items={["Champion —", "Top 1|Overall", "Sau|" + games + " trận", "Free Fire —", "Custom AT|Season 2026", "|AT 26"]} />
    </div>
  );
  const footer = (
    <div className="lb-a lb-rise absolute bottom-[16px]" style={{ ...d(0.6), left: L, right: L, zIndex: 14 }}>
      <MetaRow tone="red" items={["Trực tiếp —", "YouTube|Custom AT", "TikTok|Custom AT", "Free Fire —", "Custom AT|Season 2026", "|Booyah esports"]} />
    </div>
  );
  const heat = (left?: number) => (
    <div className="lb-a lb-fade pointer-events-none absolute inset-0 overflow-hidden" style={d(0)}>
      <div className="vs-heat" style={left ? { left } : undefined} />
      {[0, 1, 2].map((i) => (
        <span key={i} className="vs-ring" style={{ "--e": `${i * 0.9}s`, ...(left ? { left: `calc(50% + ${left / 2}px)` } : {}) } as Vars} />
      ))}
      {squad.length > 0 && <div className="sq-floor" style={{ top: FLOOR - 60 }} />}
    </div>
  );

  if (squad.length) {
    const nameSize = Math.max(40, Math.min(84, 520 / Math.max(3, c.name.length * 0.82)));
    return (
      <>
        {heat(600)}
        {meta}
        <BrushX size={54} delay={1.5} style={{ right: 70, top: 120, zIndex: 6 }} />
        {squad.map((p, i) => (
          <SquadPlayer key={i} p={p} slot={SLOTS[i]!} i={i} floor={FLOOR} />
        ))}

        <div className="absolute" style={{ left: L, top: 70, width: 640, zIndex: 8 }}>
          <div className="flex items-center gap-5">
            <div className="lb-a lb-logo-in" style={d(0.08)}><SpinLogo size={104} /></div>
            <Side s={{ k: "Final", v: "TOP 1", n: view.date || "Custom AT room" }} align="left" delay={0.15} />
          </div>
        </div>
        <div className="absolute" style={{ left: L, top: 210, zIndex: 9 }}>
          <ChampionWord size={96} />
        </div>

        <div className="absolute flex flex-col" style={{ left: L, top: 352, width: 660, zIndex: 9 }}>
          <div className="lb-a lb-from-left ms-head flex items-center gap-3" style={d(0.6)}>
            <span className="ig-tag !h-[30px] !text-[18px]">Nhà vô địch</span> Custom AT <span className="ms-rule" /> Season 2026
          </div>
          <div className="lb-a vs-band-in relative mt-4" style={d(0.7)}>
            <div className="ms-panel flex items-center gap-6 px-7 py-6">
              <div className="ms-grain" />
              <div className="lb-a lb-pop relative shrink-0" style={d(0.85)}>
                <Brush kind="circle" width={250} rotate={-12} delay={1.1} style={{ left: -54, top: -34 }} />
                <Logo src={view.logos[c.key]} name={c.name} size={140} className="relative" />
              </div>
              <div className="lb-a cm-slam relative min-w-0" style={d(0.95)}>
                <ThornTitle text={c.name} size={nameSize} thorns={0.85} />
              </div>
            </div>
          </div>
          <Stats c={c} view={view} delay={1.15} className="mt-7" />
          <div className="mt-8">
            <RunnersUp view={view} delay={1.6} width={660} />
          </div>
        </div>
        {footer}
        <Confetti />
      </>
    );
  }

  // no member photos: the team logo is the hero of a full-width plate under the CHAMPION title
  const nameSize = Math.max(60, Math.min(120, 860 / Math.max(3, c.name.length * 0.82)));
  return (
    <>
      {heat()}
      {meta}
      <header className="absolute flex items-start justify-between" style={{ left: L, right: L, top: 70, zIndex: 9 }}>
        <div className="flex items-center gap-5">
          <div className="lb-a lb-logo-in" style={d(0.08)}><SpinLogo size={132} /></div>
          <Side s={{ k: "Final", v: "TOP 1", n: view.date || "Custom AT room" }} align="left" delay={0.15} />
        </div>
        <Side s={{ k: "Overall", v: `${c.points} PTS`, n: `Sau ${games} trận` }} align="right" delay={0.15} />
      </header>
      <div className="absolute inset-x-0 flex justify-center" style={{ top: 196, zIndex: 9 }}>
        <ChampionWord size={150} />
      </div>

      <div className="lb-a vs-band-in absolute" style={{ ...d(0.45), left: L, right: L, top: 392, height: 380, zIndex: 8 }}>
        <div className="ms-panel h-full">
          <div className="ms-grain" />
          <BrushX size={46} delay={1.3} style={{ right: 34, top: 28 }} />
          <div className="relative z-10 flex h-full items-center gap-14 pl-[110px] pr-[90px]">
            <div className="lb-a lb-pop relative grid size-[250px] shrink-0 place-items-center" style={d(0.65)}>
              <Brush kind="circle" width={460} rotate={-12} delay={0.9} style={{ left: -110, top: -40 }} />
              <Brush kind="arrow" width={110} rotate={8} delay={1.1} style={{ left: -70, top: -60 }} />
              <Logo src={view.logos[c.key]} name={c.name} size={212} className="relative" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="lb-a lb-from-left ms-head flex items-center gap-3" style={d(0.75)}>
                <span className="ig-tag !h-[30px] !text-[18px]">Nhà vô địch</span> Custom AT <span className="ms-rule" /> Season 2026
              </div>
              <div className="lb-a cm-slam mt-4" style={d(0.85)}>
                <ThornTitle text={c.name} size={nameSize} thorns={0.85} />
              </div>
              <div className="mt-6">
                <RunnersUp view={view} delay={1.5} width={620} />
              </div>
            </div>
            <div className="lb-a lb-from-right flex shrink-0 flex-col items-end" style={d(0.95)}>
              <div className="ms-head !text-brush">Points</div>
              <div className="relative mt-2">
                <Brush kind="bar" width={330} height={58} delay={1.35} style={{ right: -24, bottom: 6 }} />
                <span className="ms-stat-v relative !text-[170px]">
                  <Num value={c.points} delay={1.05} />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Stats c={c} view={view} delay={1.2} style={{ position: "absolute", left: L + 110, right: L + 90, top: 812, zIndex: 9 }} />
      {footer}
      <Confetti />
    </>
  );
}
