import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";

import type { BoardView, MatchView } from "@/lib/live-match/board";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";
import { FRAME_EASE, FRAME_SHRINK, GAME_WIN, STAGE, fitTransform, holePath } from "@/lib/live/booyah-frame";
import { obsGame } from "@/lib/live/obs-control";
import { mapName, mapOf } from "@/lib/live/today-maps";
import { marqueeWith } from "@/lib/slogan";

import { Logo, Num, SceneT0, SpinLogo, d, useLogoFit, type Vars } from "./board-parts";
import { Side } from "./ClassicBoard";
import { BOOYAH_URL, BooyahMark, Brush, IgniteBackdrop, ThornTitle } from "./ignite";

const L = 56;

/**
 * Big BOOYAH! lettering: slams in from huge, then keeps pumping (zoom beat + wiggle), jolts
 * every few seconds and throws light zoom echoes outward.
 */
function BigBooyah({ y, delay, phase, w = 900 }: { y: number; delay: number; phase: number; w?: number }) {
  return (
    <div className="absolute left-1/2" style={{ top: y }}>
      <div className="lb-a vs-slam" style={d(delay)}>
        <div className="vs-beat" style={{ "--ph": `${phase}s`, "--d": `${delay}s` } as Vars}>
          <div className="vs-mark-box" style={{ "--booyah-mask": `url("${BOOYAH_URL}")` } as Vars}>
            {[0, 1].map((i) => (
              <BooyahMark key={i} width={w} tone="yellow" className="vs-echo" style={{ "--e": `${i * 0.8 + phase}s` } as Vars} />
            ))}
            <BooyahMark width={w} tone="yellow" className="vs-front" />
            <span className="vs-shine" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * BOOYAH frame of the latest match's winner, the board's first scene after a match: the game picture
 * shrinks into a window on the right (OBS scales the game source into it; previews show a stand-in),
 * while the Custom AT frame fills the rest in the board language — slogan banners running top and
 * bottom, spinning logo, pumping BOOYAH!, the winner's plate and stats, today's time slots, and under
 * the window either the members' photos or the line-up with match points.
 */
export function BooyahSplash({ view, match, opening = false, obs = false, still = false }: { view: BoardView; match: MatchView; opening?: boolean; obs?: boolean; still?: boolean }) {
  const b = match.booyah;
  if (!b) return null;
  return <BooyahFrame view={view} match={match} b={b} opening={opening && !still} hole={obs && !still} />;
}

type Booyah = NonNullable<MatchView["booyah"]>;

/** Where each squad member stands (index = kill order): top two front and centre, the others behind. */
export const SQUAD_SLOTS = [
  { cx: 1090, w: 440, h: 820, z: 4, dl: 0.7 },
  { cx: 1460, w: 440, h: 820, z: 3, dl: 0.8 },
  { cx: 820, w: 350, h: 650, z: 2, dl: 0.9 },
  { cx: 1720, w: 350, h: 650, z: 1, dl: 1.0 },
];
export const FLOOR = 930;

/** Player name that shrinks its font until it fits the chip on one line, so long names show in full. */
function FitName({ text, max = 22, min = 11 }: { text: string; max?: number; min?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(max);
  useLayoutEffect(() => {
    let alive = true;
    const fit = () => {
      const el = ref.current;
      if (!alive || !el) return;
      let s = max;
      el.style.fontSize = `${s}px`;
      while (s > min && el.scrollWidth > el.clientWidth) el.style.fontSize = `${--s}px`;
      setSize(s);
    };
    fit();
    document.fonts?.ready.then(fit).catch(() => {});
    return () => {
      alive = false;
    };
  }, [text, max, min]);
  return <span ref={ref} className="sq-chip-name" style={{ fontSize: size }}>{text}</span>;
}

/** One member: cut-out photo standing on the floor, or a framed card when the photo kept its background. */
export function SquadPlayer({ p, slot, i, floor = FLOOR }: { p: Booyah["squad"][number]; slot: (typeof SQUAD_SLOTS)[number]; i: number; floor?: number }) {
  const framed = useLogoFit(p.photo).solid;
  return (
    <>
      <div className="absolute" style={{ left: slot.cx - slot.w / 2, top: floor - slot.h, width: slot.w, height: slot.h, zIndex: slot.z }}>
        <div className="lb-a sq-rise absolute inset-0" style={d(slot.dl)}>
          {framed ? (
            <div className="sq-frame absolute inset-x-[8%] bottom-0 top-[10%]">
              <img src={p.photo} alt="" className="absolute inset-0 h-full w-full object-cover object-top" />
            </div>
          ) : (
            <img src={p.photo} alt="" className="sq-cut absolute inset-0 h-full w-full object-contain object-bottom" />
          )}
        </div>
      </div>
      <div className="lb-a lb-rise absolute" style={{ ...d(slot.dl + 0.35), left: slot.cx - 125, top: floor + 6, width: 250, zIndex: 10 }}>
        <div className={`sq-chip ${i === 0 ? "sq-chip-top" : ""}`}>
          <FitName text={p.name} />
          <span className="sq-chip-k">{p.kills} kill</span>
        </div>
      </div>
    </>
  );
}

/** Slogan banner like the admin login page's, sized for the 1920×1080 stage. */
function FrameMarquee({ position, delay }: { position: "top" | "bottom"; delay: number }) {
  const lines = marqueeWith(useSlotCodes());
  const run = [...lines, ...lines];
  const items = [...run, ...run];
  return (
    <div className={`lb-a ${position === "top" ? "bf-drop" : "bf-up"} bf-marquee rg-marquee-${position}`} style={d(delay)} aria-label={lines.join(" · ")}>
      <div className="rg-track" aria-hidden="true">
        {items.map((text, i) => (
          <span key={i} className={`rg-item ${i % 2 ? "rg-item-alt" : ""}`}>
            {text}
            <span className="rg-diamond" />
          </span>
        ))}
      </div>
    </div>
  );
}

/** Stand-in for the game picture in the editor preview / image export (OBS shows the real game). */
function GameStandIn({ game, map }: { game: string; map: string }) {
  return (
    <div className="bf-standin" aria-label="Màn hình game">
      <div className="bf-standin-grid" />
      <div className="relative text-center">
        <div className="ms-head !text-[34px]">Game {game} · {map}</div>
        <div className="ms-side-v !text-[150px]">MÀN HÌNH GAME</div>
        <div className="ms-head !text-[30px] !text-chrome/70">OBS thu nhỏ game vào khung này</div>
      </div>
    </div>
  );
}

/** One squad member under the game window: photo cropped to the upper body, name + kills chip. */
function MemberCard({ p, i, delay, width }: { p: Booyah["squad"][number]; i: number; delay: number; width: number }) {
  const framed = useLogoFit(p.photo).solid;
  return (
    <div className="lb-a sq-rise bf-card" style={{ ...d(delay), width }}>
      <div className="bf-card-glow" />
      <img src={p.photo} alt="" className={`bf-card-img ${framed ? "bf-card-img-framed" : ""}`} decoding="async" />
      <div className={`sq-chip bf-card-chip ${i === 0 ? "sq-chip-top" : ""}`}>
        <FitName text={p.name} max={22} />
        <span className="sq-chip-k">{p.kills} kill</span>
      </div>
    </div>
  );
}

function BooyahFrame({ view, match, b, opening, hole }: { view: BoardView; match: MatchView; b: Booyah; opening: boolean; hole: boolean }) {
  const LIVE_TIME_SLOTS = useSlotCodes();
  const t0 = useContext(SceneT0);
  const bg = useRef<HTMLDivElement>(null);
  const standIn = useRef<HTMLDivElement>(null);
  const game = String(match.no).padStart(2, "0");
  const map = mapOf(match.no);
  const squad = b.squad.slice(0, 4);
  const nameSize = Math.max(28, Math.min(64, 380 / Math.max(3, b.name.length * 0.82)));
  const start = (t0 + FRAME_SHRINK.delay) * 1000;
  const dur = FRAME_SHRINK.dur * 1000;
  const holeFrom = holePath(STAGE);
  const holeTo = holePath(GAME_WIN);

  // the frame closes in around the game: see-through hole + stand-in shrink together
  useLayoutEffect(() => {
    if (!opening) return;
    const timing: KeyframeAnimationOptions = { duration: dur, delay: start, easing: FRAME_EASE, fill: "both" };
    const anims = [
      bg.current?.animate([{ clipPath: holeFrom }, { clipPath: holeTo }], timing),
      standIn.current?.animate([{ transform: fitTransform(STAGE) }, { transform: fitTransform(GAME_WIN) }], timing),
    ];
    return () => anims.forEach((a) => a?.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // OBS page: the game source itself shrinks into the window, and goes back when the scene leaves
  useEffect(() => {
    if (!hole) return;
    void obsGame.frame(GAME_WIN, opening ? start : 0, opening ? dur : 0);
    return () => obsGame.release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const W = GAME_WIN;
  const under = W.y + W.h + 26;
  const cardGap = 18;
  const cardW = Math.floor((W.w - cardGap * 3) / 4);
  const leftStats = [
    { label: "Kill", value: b.kills },
    { label: "Damage", value: b.damage },
    { label: "Điểm trận", value: b.points, hl: true },
  ];
  const lineup = b.players.slice(0, 4);

  return (
    <>
      {!hole && (
        <div ref={standIn} className="bf-standin-box" style={{ transform: fitTransform(opening ? STAGE : GAME_WIN) }}>
          <GameStandIn game={game} map={mapName(map)} />
        </div>
      )}
      <div ref={bg} className="bf-bg" style={{ clipPath: opening ? holeFrom : holeTo }}>
        <IgniteBackdrop />
        <div className="cx-vignette" />
        <div className="bf-heat" />
      </div>

      {/* window border, corner brackets and the light running round it */}
      <div className="lb-a lb-fade bf-win" style={{ ...d(FRAME_SHRINK.delay + FRAME_SHRINK.dur - 0.15), left: W.x, top: W.y, width: W.w, height: W.h }}>
        <span className="bf-win-ring" />
        {(["tl", "tr", "bl", "br"] as const).map((c) => <span key={c} className={`bf-corner bf-corner-${c}`} />)}
      </div>
      <div className="lb-a lb-from-left bf-live" style={{ ...d(1.1), left: W.x + 36, top: W.y - 38 }}>
        <span className="bf-dot" /> LIVE <i>·</i> GAME {game} <i>·</i> {map.en}
      </div>
      <div className="lb-a lb-from-right bf-live bf-live-r" style={{ ...d(1.15), right: STAGE.w - W.x - W.w + 36, top: W.y - 38 }}>
        {view.date || "Custom AT"} <i>·</i> Free Fire
      </div>

      <FrameMarquee position="top" delay={0.2} />
      <FrameMarquee position="bottom" delay={0.25} />

      {/* left column: logo, BOOYAH!, winner plate, stats, time slots */}
      <div className="absolute" style={{ left: L, top: 70, width: 600 }}>
        <div className="flex items-center gap-5">
          <div className="lb-a lb-logo-in" style={d(0.9)}><SpinLogo size={112} /></div>
          <Side s={{ k: "Winner", v: `GAME ${game}`, n: view.date || "Custom AT room" }} align="left" delay={0.95} />
        </div>
      </div>
      <div className="absolute" style={{ left: L - 10, top: 0, width: 620, height: 1 }}>
        <BigBooyah y={268} delay={1} phase={0} w={580} />
      </div>
      <div className="absolute flex flex-col justify-between" style={{ left: L, top: 362, width: 604, height: 1004 - 362 }}>
        <div className="lb-a vs-band-in relative" style={d(1.2)}>
          <div className="ms-panel flex items-center gap-5 px-6 py-5">
            <div className="ms-grain" />
            <div className="lb-a lb-pop relative shrink-0" style={d(1.35)}>
              <Brush kind="circle" width={210} rotate={-12} delay={1.6} style={{ left: -46, top: -30 }} />
              <Logo src={view.logos[b.key]} name={b.name} size={112} className="relative" />
            </div>
            <div className="min-w-0">
              <div className="ms-head !text-[15px] !text-brush">Team of the game</div>
              <div className="lb-a cm-slam relative mt-2 min-w-0" style={d(1.45)}>
                <ThornTitle text={b.name} size={nameSize} thorns={0.85} />
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {leftStats.map((s, i) => (
            <div key={s.label} className="lb-a lb-rise sq-stat" style={d(1.6 + i * 0.08)}>
              <div className={`ms-head !text-[15px] ${s.hl ? "!text-brush" : ""}`}>{s.label}</div>
              <div className="ms-stat-v mt-1 !text-[48px]"><Num value={s.value} delay={1.7 + i * 0.08} /></div>
            </div>
          ))}
        </div>
        <div className="lb-a lb-from-left" style={d(1.9)}>
          <div className="ms-head flex items-center gap-3 !text-[15px]">Khung giờ Custom AT <span className="ms-rule" /></div>
          <div className="mt-3 flex gap-2">
            {LIVE_TIME_SLOTS.map((s, i) => (
              <span key={s} className={`lb-a lb-pop bf-slot ${s === view.timeSlot ? "bf-slot-on" : ""}`} style={d(2 + i * 0.06)}>{s}</span>
            ))}
          </div>
        </div>
        <div className="lb-a lb-rise bf-slogan" style={d(2.3)}>
          <span>Muốn có tương lai</span>
          <b>Đăng ký ngay <em>Custom AT</em></b>
        </div>
      </div>

      {/* under the window: members' photos, or the line-up with this match's points */}
      {squad.length ? (
        <div className="absolute flex" style={{ left: W.x, top: under, width: W.w, height: 1004 - under, gap: cardGap }}>
          {squad.map((p, i) => <MemberCard key={i} p={p} i={i} delay={1.5 + i * 0.1} width={cardW} />)}
        </div>
      ) : (
        <div className="absolute flex flex-col" style={{ left: W.x, top: under, width: W.w }}>
          <div className="lb-a lb-from-left ms-head flex items-center gap-3 !text-[15px]" style={d(1.5)}>Đội hình <span className="ms-rule" /> Game {game}</div>
          <div className="mt-3 grid grid-cols-4" style={{ gap: cardGap }}>
            {(lineup.length ? lineup : [b.name]).map((n, i) => (
              <div key={i} className="lb-a lb-rise" style={d(1.55 + i * 0.08)}>
                <div className={`sq-chip ${i === 0 ? "sq-chip-top" : ""}`}><FitName text={n} max={22} /></div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3" style={{ gap: cardGap }}>
            {[
              { label: "Kill pts", value: b.killPts ?? b.kills },
              { label: "Top pts", value: b.placePts ?? 0 },
              { label: `Overall · ${b.overallPoints} pts`, value: b.overallRank ? `#${b.overallRank}` : "–" },
            ].map((s, i) => (
              <div key={s.label} className="lb-a lb-rise sq-stat flex items-center justify-between" style={d(1.8 + i * 0.08)}>
                <div className="ms-head !text-[15px]">{s.label}</div>
                <div className="ms-stat-v !text-[44px]">{typeof s.value === "number" ? <Num value={s.value} delay={1.9 + i * 0.08} /> : s.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

