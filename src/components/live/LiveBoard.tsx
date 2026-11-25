import { useEffect, useRef, useState, type ReactNode } from "react";

import { isFinal, overallMvpMatch, type BoardView } from "@/lib/live-match/board";

import { LOGO_URL, SceneT0, d, type Vars } from "./board-parts";
import { BooyahSplash } from "./BooyahSplash";
import { ChampionScene } from "./ChampionScene";
import { RecapScene } from "./RecapScene";
import { IgniteBackdrop } from "./ignite";
import { MatchScene } from "./MatchScene";
import { MvpScene } from "./MvpScene";
import { MvpRaceScene } from "./MvpRaceScene";
import { SceneWipe, STINGER_REVEAL, STINGER_TOTAL, Stinger, WIPE_REVEAL, WIPE_SWAP } from "./Stinger";
import { TotalScene } from "./TotalScene";
import { useLiteMode } from "@/lib/live/perf";
import { FRAME_T0 } from "@/lib/live/booyah-frame";
import { sfxScene, sfxStinger, sfxStopScene, sfxWipe } from "@/lib/live/sfx";

export const BOARD_W = 1920;
export const BOARD_H = 1080;
export { LOGO_URL };

/** a start time far in the past, so every reveal animation has already finished */
const STILL_T0 = -60;

/** `mvpTotal` (overall MVP) is never in the OBS sequence; it is only pinned for preview and image export. */
export type Scene = "booyah" | "mvp" | "match" | "total" | "mvpRace" | "mvpTotal" | "recap" | "champion";

/** How long each scene stays before the wipe to the next one (seconds). */
export const SCENE_HOLD: Record<Scene, number> = { booyah: 12, mvp: 9, match: 22, total: 25, mvpRace: 14, mvpTotal: 12, recap: 12.5, champion: 60 };
/** The overall table before the overall MVP / CHAMPION ending. */
export const TOTAL_BEFORE_CHAMPION = 25;

/**
 * Scenes played in order: booyah celebration → match MVP → that match's table → overall table →
 * the top-5 MVP race;
 * after the last match the overall table hands over to the overall MVP, the BOOYAH team of each
 * match one by one, and the CHAMPION ending (~1 min), then the overall table comes back before
 * the board hides (`onDone`).
 */
export function sceneOrder(view: BoardView): Scene[] {
  const out: Scene[] = [];
  if (view.match?.booyah) out.push("booyah");
  if (view.match?.mvp) out.push("mvp");
  if (view.match) out.push("match");
  out.push("total");
  if (view.mvpRace.length) out.push("mvpRace");
  if (isFinal(view)) {
    if (view.mvp.player) out.push("mvpTotal");
    if (view.recap.length) out.push("recap");
    out.push("champion", "total");
  }
  return out;
}

/** Seconds a scene at `i` of `seq` stays on screen; after the last one the board hands over to `onDone`. */
export function holdAt(seq: Scene[], i: number): number {
  const s = seq[i]!;
  if (s === "total" && i < seq.length - 1) return TOTAL_BEFORE_CHAMPION;
  return SCENE_HOLD[s];
}

/** The sequence a replay plays: the whole show, or from one scene on (e.g. only the CHAMPION ending). */
export function sequenceFrom(view: BoardView, from?: Scene): Scene[] {
  const seq = sceneOrder(view);
  const i = from ? seq.indexOf(from) : -1;
  return i > 0 ? seq.slice(i) : seq;
}

/**
 * A replay that starts on BOOYAH opens without the stinger: the BOOYAH frame closing in around the
 * shrinking game is the transition itself.
 */
export const opensWithFrame = (first: Scene | undefined, intro: boolean) => intro && first === "booyah";

/** Seconds a full board replay lasts on OBS (stinger unless it opens on the BOOYAH frame, then every hold). */
export function sequenceSeconds(view: BoardView, from?: Scene): number {
  const seq = sequenceFrom(view, from);
  const holds = seq.reduce((n, _, i) => n + holdAt(seq, i), 0);
  return holds + (opensWithFrame(seq[0], true) ? 0 : 2.9);
}


/**
 * The 1920×1080 live board. Changing `playKey` replays: with `intro` the stinger
 * plays and the whole scene sequence starts over; without it the current scene
 * re-animates its rows and the rest of the sequence continues. `only` pins one scene.
 */
export function LiveBoard({
  view,
  playKey = 0,
  intro = true,
  only,
  from,
  still = false,
  sound = true,
  obs = false,
  onDone,
}: {
  view: BoardView;
  playKey?: number;
  intro?: boolean;
  only?: Scene | undefined;
  /** start the sequence at this scene instead of the beginning (replay of one part) */
  from?: Scene | undefined;
  /** render the finished state instantly (for image export): every reveal is already over */
  still?: boolean;
  /** play the broadcast sound design (stinger, wipes, scene music) */
  sound?: boolean;
  /** on the OBS page: the BOOYAH frame's game window is see-through and OBS scales the game into it */
  obs?: boolean;
  /** fired once the last scene's hold elapses (OBS hides the board so the game shows) */
  onDone?: (() => void) | undefined;
}) {
  const firstScene = only ?? sequenceFrom(view, from)[0]!;
  const frameFirst = opensWithFrame(firstScene, intro) && !still;
  const [shown, setShown] = useState<{ scene: Scene; t0: number; key: number; idx: number; open: boolean }>({
    scene: firstScene,
    t0: still ? STILL_T0 : frameFirst ? FRAME_T0 : intro ? STINGER_REVEAL : 0.05,
    key: 0,
    idx: 0,
    open: frameFirst,
  });
  const [wipeKey, setWipeKey] = useState(0);
  const [showStinger, setShowStinger] = useState(intro && !still && !frameFirst);
  const viewRef = useRef(view);
  viewRef.current = view;
  const idxRef = useRef(shown.idx);
  idxRef.current = shown.idx;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (still) return;
    const seq = only ? [only] : sequenceFrom(viewRef.current, from);
    // a refresh keeps the scene on screen (by position, since "total" can appear twice)
    let idx = intro ? 0 : Math.min(seq.length - 1, Math.max(0, idxRef.current));
    const timers: ReturnType<typeof setTimeout>[] = [];
    const show = (scene: Scene, t0: number, i: number, open = false) => setShown((s) => ({ scene, t0, key: s.key + 1, idx: i, open }));
    const hold = (i: number) => (only ? Infinity : holdAt(seq, i));

    setWipeKey(0);
    const frame = opensWithFrame(seq[idx], intro);
    const t0 = frame ? FRAME_T0 : intro ? STINGER_REVEAL : 0.05;
    show(seq[idx]!, t0, idx, frame);
    setShowStinger(intro && !frame);
    if (frame && sound) sfxWipe();
    const stopStinger = intro && !frame && sound ? sfxStinger() : null;
    if (intro && !frame) timers.push(setTimeout(() => setShowStinger(false), STINGER_TOTAL * 1000));

    let at = (intro ? t0 : 0) + hold(idx);
    for (idx += 1; idx < seq.length && Number.isFinite(at); idx++) {
      const next = seq[idx]!;
      const i = idx;
      timers.push(setTimeout(() => setWipeKey((k) => k + 1), at * 1000));
      timers.push(setTimeout(() => show(next, WIPE_REVEAL, i), (at + WIPE_SWAP) * 1000));
      at += WIPE_SWAP + WIPE_REVEAL + hold(idx);
    }
    if (Number.isFinite(at)) timers.push(setTimeout(() => onDoneRef.current?.(), at * 1000));
    return () => {
      timers.forEach(clearTimeout);
      stopStinger?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, intro, only, still, from]);

  const audible = sound && !still;
  useEffect(() => {
    if (audible && wipeKey > 0) sfxWipe();
  }, [wipeKey, audible]);
  useEffect(() => () => sfxStopScene(), []);

  // if the pinned/ordered scene has no data any more, fall back to the overall table
  const overallMvp = overallMvpMatch(view);
  const scene: Scene =
    shown.scene === "mvpRace"
      ? view.mvpRace.length
        ? "mvpRace"
        : "total"
      : shown.scene === "mvpTotal"
      ? overallMvp
        ? "mvpTotal"
        : "total"
      : shown.scene === "recap"
      ? view.recap.length
        ? "recap"
        : "total"
      : shown.scene === "champion"
      ? view.champion
        ? "champion"
        : "total"
      : shown.scene !== "total" && !view.match
      ? "total"
      : (shown.scene === "booyah" && !view.match?.booyah) || (shown.scene === "mvp" && !view.match?.mvp)
        ? "match"
        : shown.scene;
  const rowStart = shown.t0 > 0.5 ? 0.6 : 0.45;
  const lite = useLiteMode(!still);

  useEffect(() => {
    if (!audible || shown.key === 0) return;
    sfxScene(scene, shown.t0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.key, audible]);

  return (
    <div className={`sb-stage relative overflow-hidden font-display text-foreground ${still ? "sb-still" : ""} ${lite ? "sb-lite" : ""} sb-on-${scene}`} style={{ width: BOARD_W, height: BOARD_H }}>
      {/* background + storm stay put across scenes so the overlay never turns transparent mid-sequence */}
      <div key={`bg-${playKey}`} className="absolute inset-0 -z-10" style={{ "--t0": `${still ? STILL_T0 : intro ? STINGER_REVEAL : 0.05}s` } as Vars}>
        <div className="cx-bg lb-a lb-fade" style={{ ...d(intro && !still ? -1 : -0.05), animationDuration: "0.6s" }}>
          <IgniteBackdrop />
          <div className="cx-vignette" />
          <div className="cx-grain" />
        </div>
      </div>

      <SceneT0.Provider value={shown.t0}>
      <div key={shown.key} className="absolute inset-0" style={{ "--t0": `${shown.t0}s` } as Vars}>
        {scene === "mvpRace" ? (
          <MvpRaceScene view={view} rowStart={rowStart} />
        ) : scene === "recap" ? (
          <RecapScene view={view} />
        ) : scene === "champion" && view.champion ? (
          <ChampionScene view={view} champion={view.champion} />
        ) : scene === "mvpTotal" && overallMvp ? (
          <MvpScene view={view} match={overallMvp} overall fit={view.mvpPhoto ? view.mvpPhotoFit : undefined} />
        ) : scene === "booyah" && view.match ? (
          <BooyahSplash view={view} match={view.match} opening={shown.open} obs={obs} still={still} />
        ) : scene === "mvp" && view.match ? (
          <MvpScene view={view} match={view.match} />
        ) : scene === "match" && view.match ? (
          <MatchScene view={view} match={view.match} rowStart={rowStart} />
        ) : (
          <TotalScene view={view} rowStart={rowStart} />
        )}
      </div>
      </SceneT0.Provider>

      {wipeKey > 0 && <SceneWipe key={wipeKey} logo={LOGO_URL} />}
      {showStinger && <Stinger key={`st-${playKey}`} logo={LOGO_URL} />}
    </div>
  );
}

/** Scales the fixed 1920×1080 board to the width of its container. */
export function ScaledBoard({ children, className = "" }: { children: ReactNode; className?: string }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    if (!el) return;
    const fit = () => setScale(el.clientWidth / BOARD_W);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return (
    <div ref={setEl} className={`relative w-full overflow-hidden ${className}`} style={{ height: BOARD_H * scale }}>
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}
