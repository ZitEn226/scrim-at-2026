import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { LOGO_URL, LiveBoard, opensWithFrame, sequenceFrom, type Scene } from "@/components/live/LiveBoard";
import { MapIntro } from "@/components/live/MapIntro";
import { GameHud, LiveTable, preloadHud } from "@/components/live/GameHud";
import { SceneWipe, STINGER_REVEAL, WIPE_REVEAL, WIPE_SWAP } from "@/components/live/Stinger";
import { WaitingScreen } from "@/components/live/WaitingScreen";
import type { BoardView } from "@/lib/live-match/board";
import { INTRO_TOTAL } from "@/lib/live/intro-timeline";
import { LIVE_TABLE_SHOW } from "@/lib/live/live-tally";
import { obsGame, startObsGameFromUrl } from "@/lib/live/obs-control";
import { preloadSfx, setSfxPrefs, sfxWipe } from "@/lib/live/sfx";
import { afterBoard, autoIntroAt, chainIntroMatch, obsSceneFor, sceneOnOpen, type ShowScene } from "@/lib/live/show-director";
import { mapOf, nextMatchNo, waitSeconds } from "@/lib/live/today-maps";
import { countdownEnd, useLiveFeed, useStageScale, useTransparentPage, type LiveFeedMeta } from "@/lib/live/use-live-feed";

export const Route = createFileRoute("/obs-show/$boardId")({
  head: () => ({
    meta: [
      { title: "OBS — Custom AT tất cả trong 1 (bảng điểm, màn chờ, intro)" },
      { name: "description", content: "Một link OBS duy nhất cho Custom AT: bảng điểm LIVE, màn chờ đếm ngược và intro map, điều khiển hoàn toàn từ web." },
      { property: "og:title", content: "OBS — Custom AT tất cả trong 1" },
      { property: "og:description", content: "Bảng điểm, màn chờ và intro map Custom AT trong một nguồn OBS, chuyển cảnh từ web." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ObsShow,
});

interface Stage {
  scene: ShowScene;
  /** bumps on every switch / replay so the scene restarts */
  key: number;
  /** board: play the stinger and the whole sequence (false = refresh the current scene) */
  boardIntro: boolean;
  from?: Scene | undefined;
  /** intro: which match */
  introMatch: number;
  /** wait: when the screen appeared (start of the default countdown) */
  waitStart: number;
  /** part of "phát trọn bộ": board → waiting screen → intro → game without further clicks */
  chain: boolean;
}

const matchSig = (v: BoardView) => `${v.played}:${v.match?.matchId ?? ""}`;
const nextNo = (v: BoardView) => nextMatchNo(v.played) ?? 4;

/**
 * One OBS Browser Source for the whole broadcast. The web editor decides what it shows — the live
 * board (with its stinger), the waiting screen, a map intro, or nothing — so the operator never
 * switches scenes in OBS. A newly added match replays the board by itself; an intro ends see-through
 * so the game shows; with "tự phát intro" the waiting screen hands over to the next intro at 0.
 */
function ObsShow() {
  const { boardId } = Route.useParams();
  const { view, missing, meta } = useLiveFeed(boardId, 1200);
  const scale = useStageScale();
  useTransparentPage();

  const [sound, setSound] = useState(true);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const on = q.get("sound") !== "0";
    setSound(on);
    if (!on) return;
    const vol = Number(q.get("vol"));
    setSfxPrefs(q.has("vol") && Number.isFinite(vol) ? { on: true, volume: Math.max(0, Math.min(100, vol)) / 100 } : { on: true });
    preloadSfx();
    preloadSfx(["intro", "slam", "wait"]);
  }, []);
  // the in-game overlay follows every intro: fetch its art early so its first frame is complete
  useEffect(() => preloadHud(), []);
  // BOOYAH frame: shrink the game source into the frame through OBS's WebSocket server (when on)
  useEffect(() => startObsGameFromUrl(), []);

  const [stage, setStage] = useState<Stage | null>(null);
  const [hudMatch, setHudMatchRaw] = useState<number | null>(null);
  // the in-game overlay keeps running under the live-table scene, so it has its own remount key
  const [hudKey, setHudKey] = useState(0);
  const setHudMatch = (m: number | null) => { setHudMatchRaw(m); if (m !== null) setHudKey((k) => k + 1); };
  const [wipeKey, setWipeKey] = useState(0);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const swapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // the scene left behind stays under the board's stinger until it covers the screen
  const [under, setUnder] = useState<Stage | null>(null);
  const underTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** switch scene; `wipe` covers the change with the board's paint band */
  const go = (next: Omit<Stage, "key">, wipe: boolean) => {
    // "phát bảng điểm live" plays over the game (and its overlay) without a wipe
    if (next.scene === "live") { clearTimeout(swapTimer.current); setStage((s) => ({ ...next, key: (s?.key ?? 0) + 1 })); return; }
    setHudMatch(null);
    clearTimeout(swapTimer.current);
    const cur = stageRef.current;
    // the scene left behind stays under the stinger; the BOOYAH frame opens on the game instead
    const frameFirst = !!view && opensWithFrame(sequenceFrom(view, next.from)[0], next.boardIntro);
    if (next.scene === "board" && cur && (cur.scene === "wait" || cur.scene === "intro") && !frameFirst) {
      clearTimeout(underTimer.current);
      setUnder(cur);
      underTimer.current = setTimeout(() => setUnder(null), (STINGER_REVEAL + 0.4) * 1000);
    }
    const apply = () => setStage((s) => ({ ...next, key: (s?.key ?? 0) + 1 }));
    if (!wipe) return apply();
    setWipeKey((k) => k + 1);
    if (soundRef.current) sfxWipe();
    swapTimer.current = setTimeout(apply, WIPE_SWAP * 1000);
  };
  useEffect(
    () => () => {
      clearTimeout(swapTimer.current);
      clearTimeout(underTimer.current);
    },
    [],
  );

  const base = (v: BoardView, m: LiveFeedMeta): Omit<Stage, "key" | "scene"> => ({
    boardIntro: true,
    from: undefined,
    introMatch: m.introMatch ?? nextNo(v),
    waitStart: Date.now(),
    chain: m.showChain,
  });

  // react to editor commands and new matches
  const seen = useRef<{ showAt: string | null; view: BoardView | null; sig: string } | null>(null);
  useEffect(() => {
    if (!view) return;
    const sig = matchSig(view);
    const prev = seen.current;
    seen.current = { showAt: meta.showAt, view, sig };
    if (!prev) {
      // OBS (re)opened the page: show the last commanded scene
      const scene = sceneOnOpen(meta.showScene, meta.showAtLocal, Date.now());
      if (meta.showScene === "intro" && scene === "off") setHudMatch(meta.introMatch ?? nextNo(view));
      setStage({ ...base(view, meta), scene, from: scene === "board" ? (meta.replayScene ?? undefined) : undefined, key: 1 });
      return;
    }
    const cur = stageRef.current;
    if (meta.showAt && meta.showAt !== prev.showAt) {
      const scene = meta.showScene ?? "board";
      if (scene === "board") go({ ...base(view, meta), scene, from: meta.replayScene ?? undefined }, false);
      else if (scene === "intro") go({ ...base(view, meta), scene }, false);
      else go({ ...base(view, meta), scene }, scene !== "live" && (cur?.scene !== "off" || scene === "wait"));
      return;
    }
    // a newly fetched match never switches scenes by itself: "Lấy" only loads the data, the
    // organiser starts the show with "Phát trọn bộ" / "Chuyển cảnh" (so a live game is never cut)
    void sig;
    // data edits refresh the board, but never restart a running "phát trọn bộ" (that would delay it)
    if (view !== prev.view && cur?.scene === "board" && !cur.chain) setStage((s) => (s ? { ...s, key: s.key + 1, boardIntro: false } : s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, meta]);

  // OBS follows by itself: overlays in the show scene, the game scene when everything is hidden
  // (only when the link names those scenes; one-scene setups never switch)
  useEffect(() => {
    if (!stage) return;
    void obsGame.switchTo(obsSceneFor(stage.scene));
  }, [stage?.scene, stage?.key]);

  // an intro ends see-through so OBS shows the game (MapIntro fades itself out just before)
  useEffect(() => {
    if (stage?.scene !== "intro") return;
    const t = setTimeout(() => {
      setHudMatch(stage.introMatch);
      setStage((s) => (s && s.key === stage.key ? { ...s, scene: "off", key: s.key + 1 } : s));
    }, INTRO_TOTAL * 1000);
    return () => clearTimeout(t);
  }, [stage?.scene, stage?.key]);

  // the live table stays out for LIVE_TABLE_SHOW seconds, then only the game (and its overlay) shows
  useEffect(() => {
    if (stage?.scene !== "live") return;
    const t = setTimeout(() => setStage((s) => (s && s.key === stage.key ? { ...s, scene: "off", key: s.key + 1 } : s)), LIVE_TABLE_SHOW * 1000);
    return () => clearTimeout(t);
  }, [stage?.scene, stage?.key]);

  const played = view?.played ?? 0;
  const endsAt = stage ? countdownEnd(meta.countdownEndsAt, stage.waitStart, waitSeconds(played)) : 0;

  // waiting screen at 0 → the next match's intro, when the editor left "tự phát intro" on
  useEffect(() => {
    if (!view || stage?.scene !== "wait") return;
    const introMatch = stage.chain ? chainIntroMatch(nextMatchNo(view.played)) : nextMatchNo(view.played);
    const at = autoIntroAt({ autoIntro: meta.autoIntro || stage.chain, endsAt, nextMatch: introMatch });
    if (at === null) return;
    const key = stage.key;
    const t = setTimeout(() => {
      if (stageRef.current?.key !== key || stageRef.current.scene !== "wait") return;
      go({ ...base(view, meta), scene: "intro", introMatch: introMatch ?? nextNo(view), chain: stage.chain }, false);
    }, Math.max(0, at - Date.now()));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage?.scene, stage?.key, stage?.chain, endsAt, meta.autoIntro, view?.played]);

  return (
    <div className="fixed inset-0 grid place-items-center overflow-hidden">
      {view && stage && (
        <div style={{ width: 1920 * scale, height: 1080 * scale }}>
          <div className="origin-top-left" style={{ transform: `scale(${scale})` }}>
            <div className="relative overflow-hidden" style={{ width: 1920, height: 1080 }} data-show-scene={stage.scene}>
              {under && stage.scene === "board" && (
                <div className="absolute inset-0" aria-hidden="true">
                  {under.scene === "wait" ? (
                    <WaitingScreen view={view} endsAt={endsAt} video={meta.waitVideo} />
                  ) : (
                    <MapIntro map={mapOf(under.introMatch)} date={view.date} slot={view.timeSlot} playKey={under.key} sound={false} still />
                  )}
                </div>
              )}
              {stage.scene === "board" && (
                <LiveBoard
                  view={view}
                  playKey={stage.key}
                  intro={stage.boardIntro}
                  from={stage.from}
                  sound={sound}
                  obs
                  onDone={() => {
                    const cur = stageRef.current;
                    if (!cur || cur.scene !== "board") return;
                    // "phát trọn bộ": the board hands over to the waiting screen (→ intro → game) by itself
                    if (afterBoard(cur.chain) === "wait") go({ ...base(view, meta), scene: "wait", chain: true, waitStart: Date.now() + WIPE_SWAP * 1000 }, true);
                    else setStage((s) => (s && s.scene === "board" ? { ...s, scene: "off", key: s.key + 1 } : s));
                  }}
                />
              )}
              {stage.scene === "wait" && (
                <div key={stage.key} className="absolute inset-0" style={{ "--t0": `${WIPE_REVEAL}s` } as CSSProperties}>
                  <WaitingScreen view={view} endsAt={endsAt} video={meta.waitVideo} sound={sound} />
                </div>
              )}
              {stage.scene === "intro" && <MapIntro map={mapOf(stage.introMatch)} date={view.date} slot={view.timeSlot} playKey={stage.key} sound={sound} />}
              {(stage.scene === "off" || stage.scene === "live") && hudMatch !== null && <GameHud key={hudKey} match={hudMatch} date={view.date} slot={view.timeSlot} boardId={boardId} view={view} tableNow={stage.scene === "live"} />}
              {stage.scene === "live" && hudMatch === null && (
                <SoloLiveTable key={stage.key} boardId={boardId} view={view} />
              )}
              {wipeKey > 0 && <SceneWipe key={wipeKey} logo={LOGO_URL} />}
            </div>
          </div>
        </div>
      )}
      {missing && <div className="absolute inset-0 grid place-items-center font-display text-3xl font-bold uppercase text-primary">Không tìm thấy bảng điểm — hãy tạo lại link OBS</div>}
    </div>
  );
}

/** "Phát bảng điểm live" before any intro ran: just the standings panel over the game, sliding in and out. */
function SoloLiveTable({ boardId, view }: { boardId: string; view: BoardView }) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setOut(true), 60);
    const b = setTimeout(() => setOut(false), (LIVE_TABLE_SHOW - 0.8) * 1000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  return <div className="game-hud hud-live-solo"><LiveTable boardId={boardId} view={view} out={out} match={Math.min(4, view.played + 1)} /></div>;
}
