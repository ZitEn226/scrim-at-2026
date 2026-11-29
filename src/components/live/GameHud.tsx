import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";

import "./game-hud.css";
import logoSmall from "@/assets/reg/logo-400.webp";
import { mapName, mapOf } from "@/lib/live/today-maps";
import { LIVE_TABLE, LIVE_TABLE_POLL_MS, killGains, liveTableLocal, liveTally, rankMoves } from "@/lib/live/live-tally";
import { POSTER_BOARD, POSTER_GROUND, POSTER_MASCOT_H, POSTER_SCRIPT, posterBoardX, posterLocal } from "@/lib/live/poster-cart";
import type { BoardView } from "@/lib/live-match/board";
import { getLiveTallyFn } from "@/lib/live-match/live-standings.functions";
import { listPublicPromosFn } from "@/lib/promo/promo.functions";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";
import {
  HUD_LAYOUT as L,
  ROOM_CUES as C,
  ROOM_SCRIPT,
  evalActor,
  gameScript,
  type ActorFrame,
  type Pose,
} from "@/lib/live/mascot-motion";
import carry from "@/assets/mascot/carry.webp";
import cheer from "@/assets/mascot/cheer.webp";
import crate from "@/assets/mascot/crate.webp";
import curious from "@/assets/mascot/curious.webp";
import dazzled from "@/assets/mascot/dazzled.webp";
import dodge from "@/assets/mascot/dodge.webp";
import fall from "@/assets/mascot/fall.webp";
import gaming from "@/assets/mascot/gaming.webp";
import idle from "@/assets/mascot/idle.webp";
import lean from "@/assets/mascot/lean.webp";
import like from "@/assets/mascot/like.webp";
import pant from "@/assets/mascot/pant.webp";
import point from "@/assets/mascot/point.webp";
import pull from "@/assets/mascot/pull.webp";
import push from "@/assets/mascot/push.webp";
import run from "@/assets/mascot/run.webp";
import trophy from "@/assets/mascot/trophy.webp";
import wave from "@/assets/mascot/wave.webp";

/** Pose art and the height of each original render (all drawn at one scale on a 480 px canvas). */
const POSES: Record<Pose, { src: string; h: number }> = {
  idle: { src: idle, h: 480 }, run: { src: run, h: 398 }, pant: { src: pant, h: 480 }, dodge: { src: dodge, h: 480 },
  curious: { src: curious, h: 453 }, dazzled: { src: dazzled, h: 480 }, pull: { src: pull, h: 445 }, like: { src: like, h: 480 },
  gaming: { src: gaming, h: 480 }, trophy: { src: trophy, h: 480 }, carry: { src: carry, h: 480 }, cheer: { src: cheer, h: 480 },
  push: { src: push, h: 405 }, fall: { src: fall, h: 473 }, point: { src: point, h: 480 }, wave: { src: wave, h: 480 },
  lean: { src: lean, h: 480 },
};
const ALL_ART = [...Object.values(POSES).map((p) => p.src), crate, logoSmall];

/** Warm the browser cache during the intro so the overlay's first frame already has its art. */
export function preloadHud() {
  for (const src of ALL_ART) { const img = new Image(); img.decoding = "async"; img.src = src; }
}

interface ActorHandle { apply: (f: ActorFrame) => void }

/** One mascot: poses stacked in a 3D turn layer; every frame only transforms + one visible pose change. */
const Actor = forwardRef<ActorHandle, { ground: number; height: number; poses: Pose[]; label: string }>(function Actor({ ground, height, poses, label }, ref) {
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const imgs = useRef<Partial<Record<Pose, HTMLImageElement | null>>>({});
  const last = useRef<{ pose: Pose | null; say: string | null }>({ pose: null, say: null });
  useImperativeHandle(ref, () => ({
    apply(f) {
      if (!root.current || !body.current || !turn.current || !shadow.current || !bubble.current) return;
      root.current.style.transform = `translate3d(${f.x.toFixed(1)}px, ${ground}px, 0)`;
      body.current.style.transform = `translate3d(-50%, ${(-f.y).toFixed(1)}px, 0) rotate(${f.lean.toFixed(2)}deg) scale(${f.sx.toFixed(3)}, ${f.sy.toFixed(3)})`;
      turn.current.style.transform = `rotateY(${f.turn.toFixed(1)}deg)`;
      shadow.current.style.transform = `translate3d(-50%, -50%, 0) scale(${f.shadow.toFixed(3)})`;
      shadow.current.style.opacity = (0.55 * f.shadow).toFixed(2);
      bubble.current.style.transform = `translate3d(-50%, ${(-f.y).toFixed(1)}px, 0)`;
      if (f.pose !== last.current.pose) {
        const prev = last.current.pose && imgs.current[last.current.pose];
        if (prev) prev.dataset["on"] = "0";
        const next = imgs.current[f.pose];
        if (next) next.dataset["on"] = "1";
        last.current.pose = f.pose;
      }
      if (f.say !== last.current.say) {
        last.current.say = f.say;
        const span = bubble.current.firstElementChild as HTMLElement | null;
        if (f.say && span) span.textContent = f.say;
        bubble.current.dataset["on"] = f.say ? "1" : "0";
      }
    },
  }), [ground]);
  return (
    <div ref={root} className="hud-actor" style={{ "--h": `${height}px` } as CSSProperties} aria-label={label}>
      <div ref={shadow} className="hud-shadow" />
      <div ref={bubble} className="hud-say" data-on="0"><span /></div>
      <div ref={body} className="hud-body">
        <div ref={turn} className="hud-turn">
          {poses.map((p) => (
            <img key={p} ref={(el) => { imgs.current[p] = el; }} src={POSES[p].src} alt="" data-on="0" decoding="async" draggable={false} style={{ height: Math.round((height * POSES[p].h) / 480) }} />
          ))}
        </div>
      </div>
    </div>
  );
});

/** Custom AT logo that turns a full 360° (pre-flipped back face, so it never reads mirrored). */
const SpinLogo = forwardRef<HTMLDivElement, { className: string; turn: "a" | "b"; hidden?: boolean }>(function SpinLogo({ className, turn, hidden }, ref) {
  return (
    <div ref={ref} className={`hud-logo ${className}`} style={hidden ? { opacity: 0 } : undefined}>
      <div className={`hud-logo-spin hud-logo-spin-${turn}`}>
        <img src={logoSmall} alt="Custom AT" className="hud-logo-face" draggable={false} />
        <img src={logoSmall} alt="" aria-hidden className="hud-logo-face hud-logo-back" draggable={false} />
      </div>
    </div>
  );
});

const ROOM_POSES: Pose[] = ["run", "pant", "dodge", "curious", "dazzled", "pull", "like", "idle", "carry", "gaming", "cheer", "trophy", "wave", "point"];
const POSTER_POSES: Pose[] = ["push", "run", "lean"];
const GAME_POSES: Pose[] = ["carry", "point", "fall", "dodge", "pant", "run", "dazzled", "pull", "cheer", "like", "wave", "idle", "push"];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
const easeIn = (k: number) => k * k;

/**
 * Transparent in-game overlay shown on the all-in-one OBS link once the map intro ends: the room
 * panel where the old Custom AT time-slot board sat (left, under the minimap) and the GAME panel in
 * the bottom-right corner, each with the raccoon mascot acting out a short story and then living on
 * the panel. One requestAnimationFrame loop drives everything; React renders once.
 */
/** `tableNow` = the editor pressed "Phát bảng điểm live": the standings panel slides out right away. */
export function GameHud({ match, slot, date, boardId, view, tableNow = false }: { match: number; slot: string | null; date: string; boardId?: string; view?: BoardView; tableNow?: boolean }) {
  const slots = useSlotCodes();
  const promos = useQuery({ queryKey: ["hud-promos"], queryFn: () => listPublicPromosFn(), staleTime: 5 * 60_000, retry: 1 });
  const posters = (promos.data ?? []).filter((p) => p.active).slice(0, 4);
  const hasPosters = posters.length > 0;
  const posterActor = useRef<ActorHandle>(null);
  const posterBoard = useRef<HTMLDivElement>(null);
  const posterOn = useRef(false);
  posterOn.current = hasPosters;
  const [tableOut, setTableOut] = useState(false);
  const roomActor = useRef<ActorHandle>(null);
  const gameActor = useRef<ActorHandle>(null);
  const roomPanel = useRef<HTMLDivElement>(null);
  const roomLogo = useRef<HTMLDivElement>(null);
  const gamePanel = useRef<HTMLDivElement>(null);
  const crateEl = useRef<HTMLDivElement>(null);
  const burstEl = useRef<HTMLDivElement>(null);
  const flyEl = useRef<HTMLDivElement>(null);
  const flyImg = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const game = gameScript(match);
    const lite = new URLSearchParams(window.location.search).get("lite") === "1";
    const minGap = lite ? 1000 / 30 : 0;
    const start = performance.now();
    let raf = 0;
    let lastDraw = -Infinity;
    let roomOpen = false;
    const crateX = 330;
    const crateTop = L.roomGround - 100;
    const slotX = L.room.x + 50;
    const slotY = L.room.y + L.room.h / 2;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < minGap) return;
      lastDraw = now;
      const t = (now - start) / 1000;

      // ── left story
      const ra = evalActor(ROOM_SCRIPT, t);
      roomActor.current?.apply(ra);

      const crate = crateEl.current;
      if (crate) {
        if (t < C.crateDrop || t > C.burst + 0.3) crate.style.opacity = "0";
        else {
          const fallK = clamp01((t - C.crateDrop) / (C.crateLand - C.crateDrop));
          const y = -560 * (1 - easeIn(fallK));
          const land = t > C.crateLand ? Math.max(0, 1 - (t - C.crateLand) / 0.3) : 0;
          const shake = t > C.crateShake && t < C.burst ? Math.sin(t * 70) * (4 + 10 * ((t - C.crateShake) / (C.burst - C.crateShake))) : 0;
          const pop = t > C.burst ? (t - C.burst) / 0.3 : 0;
          crate.style.opacity = pop ? String(1 - pop) : "1";
          crate.style.transform = `translate3d(${crateX - 55}px, ${(crateTop + y).toFixed(1)}px, 0) rotate(${(shake * 0.6 + (1 - fallK) * 14).toFixed(1)}deg) scale(${(1 + land * 0.12 + pop * 0.5).toFixed(3)}, ${(1 - land * 0.16 + pop * 0.5).toFixed(3)})`;
        }
      }
      const burst = burstEl.current;
      if (burst) {
        const k = (t - C.burst) / 0.7;
        if (k < 0 || k > 1) burst.style.opacity = "0";
        else { burst.style.opacity = String(1 - k); burst.style.transform = `translate3d(${crateX - 130}px, ${crateTop - 80}px, 0) scale(${(0.2 + k * 1.6).toFixed(3)})`; }
      }
      const fly = flyEl.current;
      if (fly && flyImg.current) {
        if (t < C.burst || t > C.logoLand + 0.15) fly.style.opacity = "0";
        else {
          let x: number, y: number, s: number;
          if (t < C.logoFly) {
            const k = easeOut(clamp01((t - C.burst) / 0.6));
            x = crateX; y = crateTop + 40 - k * 120 + Math.sin(t * 3) * 6; s = 0.3 + k * 0.7;
          } else {
            const k = clamp01((t - C.logoFly) / (C.logoLand - C.logoFly));
            const e = k * k * (3 - 2 * k);
            x = crateX + (slotX - crateX) * e; y = crateTop - 80 + (slotY - (crateTop - 80)) * e - Math.sin(e * Math.PI) * 90; s = 1 - e * 0.38;
          }
          fly.style.opacity = "1";
          fly.style.transform = `translate3d(${(x - 60).toFixed(1)}px, ${(y - 60).toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
          // coin spin that never shows the mirrored back: the angle folds back to -90° at every edge-on moment
          const spin = (((t - C.burst) * 540 + 90) % 180) - 90;
          flyImg.current.style.transform = `rotateY(${spin.toFixed(1)}deg)`;
        }
      }
      const panel = roomPanel.current;
      if (panel && !roomOpen) {
        if (t < C.pullStart) panel.style.clipPath = "inset(0 100% 0 0)";
        else if (t < C.pullEnd + 0.1) {
          const edge = Math.max(0, Math.min(L.room.w, ra.x - 55 - L.room.x));
          panel.style.clipPath = `inset(-6px ${(L.room.w - edge).toFixed(1)}px -20px -6px)`;
        } else { panel.style.clipPath = "none"; roomOpen = true; }
        if (roomLogo.current) roomLogo.current.style.opacity = t > C.logoLand ? "1" : "0";
      }

      // ── bottom-left: event poster cart, every few minutes after the intro
      const pl = posterOn.current ? posterLocal(t) : null;
      if (posterBoard.current) {
        if (pl === null) posterBoard.current.style.transform = "translate3d(-900px, 0, 0)";
        else posterBoard.current.style.transform = `translate3d(${(posterBoardX(pl) - POSTER_BOARD.x).toFixed(1)}px, 0, 0)`;
      }
      posterActor.current?.apply(evalActor(POSTER_SCRIPT, pl ?? 0));

      // ── right story
      gameActor.current?.apply(evalActor(game.script, t));
      if (gamePanel.current) {
        const p = game.panel(t);
        gamePanel.current.style.transform = `translate3d(${p.dx.toFixed(1)}px, ${p.dy.toFixed(1)}px, 0)`;
      }
    };
    raf = requestAnimationFrame(frame);
    // live standings slide out on a slow clock (React state, changes twice per cycle)
    const tick = setInterval(() => setTableOut(liveTableLocal((performance.now() - start) / 1000) !== null), 500);
    return () => { cancelAnimationFrame(raf); clearInterval(tick); };
  }, [match]);

  const map = mapOf(match);
  const rect = (r: { x: number; y: number; w: number; h: number }): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });
  return (
    <div className="game-hud" aria-label={`Lớp phủ trong trận ${match}`} data-date={date}>
      <div ref={roomPanel} className="hud-panel hud-room-panel" style={{ ...rect(L.room), clipPath: "inset(0 100% 0 0)" }}>
        <SpinLogo ref={roomLogo} className="hud-room-logo" turn="a" hidden />
        <div className="min-w-0">
          <b className="hud-room-title">KHUNG GIỜ <em>{slot || "CUSTOM"}</em></b>
          <span className="hud-ticker"><span>MUỐN CÓ TƯƠNG LAI <i>—</i> ĐĂNG KÍ CUSTOM AT <i>★</i> MUỐN CÓ TƯƠNG LAI <i>—</i> ĐĂNG KÍ CUSTOM AT <i>★</i> </span></span>
          <span className="hud-slots">{slots.map((h) => <b key={h} data-on={slot && h === slot.toUpperCase() ? "1" : undefined}>{h}</b>)}</span>
        </div>
        <span className="hud-shine" aria-hidden="true" />
      </div>
      <div ref={crateEl} className="hud-crate" style={{ opacity: 0 }}><img src={crate} alt="" decoding="async" /></div>
      <div ref={burstEl} className="hud-burst" style={{ opacity: 0 }} />
      <div ref={flyEl} className="hud-fly" style={{ opacity: 0 }}><img ref={flyImg} src={logoSmall} alt="" /></div>
      <Actor ref={roomActor} ground={L.roomGround} height={L.roomMascotH} poses={ROOM_POSES} label="Linh vật Custom AT" />

      <div ref={gamePanel} className="hud-panel hud-game-panel" style={{ ...rect(L.game), transform: "translate3d(600px,0,0)" }}>
        <div className="min-w-0">
          <span className="hud-eyebrow">{map.en} · CUSTOM AT</span>
          <strong className="hud-game-title">GAME <em>{String(match).padStart(2, "0")}</em></strong>
          <span className="hud-subline">{mapName(map)}</span>
          <span className="hud-ticker" aria-label="Muốn có tương lai - Đăng kí Custom AT"><span>MUỐN CÓ TƯƠNG LAI <i>—</i> ĐĂNG KÍ CUSTOM AT <i>★</i> MUỐN CÓ TƯƠNG LAI <i>—</i> ĐĂNG KÍ CUSTOM AT <i>★</i> </span></span>
        </div>
        <SpinLogo className="hud-game-logo" turn="b" />
        <span className="hud-shine" aria-hidden="true" />
      </div>
      <Actor ref={gameActor} ground={L.gameGround} height={L.gameMascotH} poses={GAME_POSES} label="Linh vật trận đấu" />

      {hasPosters && (
        <>
          <Actor ref={posterActor} ground={POSTER_GROUND} height={POSTER_MASCOT_H} poses={POSTER_POSES} label="Linh vật đẩy bảng sự kiện" />
          <div ref={posterBoard} className="hud-poster" style={{ ...rect(POSTER_BOARD), transform: "translate3d(-900px,0,0)" }}>
            <div className="hud-poster-head">SỰ KIỆN CUSTOM AT</div>
            <div className="hud-poster-grid" style={{ gridTemplateColumns: `repeat(${posters.length === 1 ? 1 : 2}, minmax(0, 1fr))` }}>
              {posters.map((p) => <div key={p.id} className="hud-poster-cell">{p.poster ? <img src={p.poster} alt="" decoding="async" /> : <span>{p.title}</span>}</div>)}
            </div>
            <div className="hud-poster-wheels"><i /><i /></div>
          </div>
        </>
      )}
      {boardId && view && <LiveTable boardId={boardId} view={view} out={tableOut || tableNow} match={match} />}
    </div>
  );
}

/**
 * Right side, over the game's own team list: 15-team live standings (totals so far + the match being
 * played), out for 30 s every 5 min or when the editor plays it. While out it refreshes every 0.1 s;
 * kills pop as soon as fresh source data arrives and eliminated teams dim. Rows keep their DOM node,
 * so rank changes remain transform-only transitions that stay smooth in OBS.
 */
export function LiveTable({ boardId, view, out, match }: { boardId: string; view: BoardView; out: boolean; match: number }) {
  const tally = useQuery({ queryKey: ["live-tally", boardId], queryFn: () => getLiveTallyFn({ data: { id: boardId } }), enabled: out, refetchInterval: out ? LIVE_TABLE_POLL_MS : false, retry: false });
  const live = tally.data && tally.data.matchId && tally.data.ready ? { matchId: tally.data.matchId, teams: tally.data.teams } : null;
  const rows = liveTally(view, live);
  const order = rows.map((r) => r.key);
  const sig = order.join("|");
  const killsSig = rows.map((r) => `${r.key}:${r.kills}`).join("|");
  // arrows for teams that just changed rank; they fade after a few seconds
  const prevOrder = useRef<string[]>(order);
  const prevKills = useRef<Record<string, number>>({});
  const [moves, setMoves] = useState<Record<string, number>>({});
  const [killUps, setKillUps] = useState<Record<string, number>>({});
  useEffect(() => {
    const m = rankMoves(prevOrder.current, order);
    prevOrder.current = order;
    if (!Object.values(m).some(Boolean)) return;
    setMoves(m);
    const t = setTimeout(() => setMoves({}), 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  useEffect(() => {
    const gained = killGains(prevKills.current, rows);
    prevKills.current = Object.fromEntries(rows.map((r) => [r.key, r.kills]));
    if (!Object.keys(gained).length) { setKillUps({}); return; }
    setKillUps(gained);
    const t = setTimeout(() => setKillUps({}), 1400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [killsSig]);
  const rowH = Math.floor((LIVE_TABLE.h - 74) / 15);
  // stable DOM order (by key) so a rank change is a transform transition, not a remount
  const stable = [...rows].sort((a, b) => a.key.localeCompare(b.key));
  return (
    <div className="hud-live" data-out={out ? "1" : "0"} style={{ left: LIVE_TABLE.x, top: LIVE_TABLE.y, width: LIVE_TABLE.w, height: LIVE_TABLE.h }} aria-hidden={!out}>
      <div className="hud-live-head">
        <span><i className="hud-live-dot" /> LIVE · GAME {String(match).padStart(2, "0")}</span>
        <b>{live ? "Cập nhật 0,1 giây" : view.played ? `Tổng sau ${view.played} trận` : "Chưa có điểm"}</b>
      </div>
      <div className="hud-live-cols"><span>#</span><span>TEAM</span><span>KILL</span><span>ĐIỂM</span></div>
      <ol style={{ height: rowH * 15 }}>
        {stable.map((r) => {
          const i = order.indexOf(r.key);
          const mv = moves[r.key] ?? 0;
          const killUp = killUps[r.key] ?? 0;
          return (
            <li key={r.key} style={{ height: rowH, transform: `translate3d(0, ${i * rowH}px, 0)` }} data-top={i === 0 ? "1" : undefined} data-move={mv > 0 ? "up" : mv < 0 ? "down" : undefined} data-kill={killUp ? "up" : undefined} data-eliminated={r.eliminated ? "1" : undefined}>
              <span className="hud-live-rank">{i + 1}{mv ? <small>{mv > 0 ? "▲" : "▼"}</small> : null}</span>
              <span className="hud-live-team">
                {view.logos[r.key] ? <img src={view.logos[r.key]} alt="" /> : <i />}
                <span className="hud-live-team-copy"><em>{r.name}</em>{r.eliminated && <small className="hud-live-elim">ELIMINATED</small>}</span>
              </span>
              <span className="hud-live-kill">{r.kills}{killUp ? <b>+{killUp}</b> : r.liveKills ? <small>+{r.liveKills}</small> : null}</span>
              <span className="hud-live-pts">{r.points}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
