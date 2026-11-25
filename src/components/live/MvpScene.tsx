import type { CSSProperties } from "react";

import type { BoardView, MatchView, MvpOp, PhotoFit } from "@/lib/live-match/board";
import { ffChar, ffPet, ffWeapon } from "@/lib/live-match/ff-catalog";
import { mapName, mapOf } from "@/lib/live/today-maps";

import { Logo, Num, d, useLogoFit, type Vars } from "./board-parts";
import { Brush, BrushX, ThornTitle } from "./ignite";

/** Player stands in the middle of the board at this x (px of the 1920×1080 board). */
const CX = 960;
/** Box the player photo stands in (px of the board); photo placement shifts are fractions of it. */
export const PHOTO_BOX_W = 700;
export const PHOTO_BOX_H = 840;

function SlotLabel({ children, tone = "chrome", size = 15 }: { children: string; tone?: "chrome" | "neon" | "lime"; size?: number }) {
  return (
    <div className={`cx-pill ${tone === "chrome" ? "cx-pill-dark" : "cx-pill-neon"} h-[26px] w-full px-2`}>
      <span className="ms-xt truncate leading-none !text-current" style={{ fontSize: size }}>
        {children}
      </span>
    </div>
  );
}

function Tile({ img, label, tone, kind, delay, style }: { img?: string | undefined; label?: string | undefined; tone: "chrome" | "neon"; kind: "head" | "pet"; delay: number; style: Vars }) {
  return (
    <div className={`lb-a lb-pop absolute ${img ? "" : "opacity-30"}`} style={{ ...style, ...d(delay) }}>
      <div className="mv-tile h-full w-full">
        {img ? (
          <img
            src={img}
            alt=""
            className={kind === "head" ? "absolute inset-0 h-full w-full object-cover object-top" : "absolute inset-x-1 top-1 h-[calc(100%-34px)] w-[calc(100%-8px)] object-contain"}
          />
        ) : null}
        <div className="mv-tile-shade" />
      </div>
      {label ? (
        <div className="absolute inset-x-2 bottom-2">
          <SlotLabel tone={tone} size={label.length > 10 ? 12 : 15}>
            {label}
          </SlotLabel>
        </div>
      ) : null}
    </div>
  );
}

function WeaponTile({ id, op, delay, style }: { id: number | null; op?: MvpOp | null | undefined; delay: number; style: Vars }) {
  const w = ffWeapon(id);
  if (!w) return null;
  const used = op?.weapons.find((x) => x.id === w.id);
  return (
    <div className="lb-a lb-from-right absolute" style={{ ...style, ...d(delay) }}>
      <div className="mv-tile h-full w-full">
        <div className="mv-tile-rays" />
        <img src={w.img} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} className="mv-weapon absolute inset-x-[16px] bottom-[44px] top-[14px] h-[calc(100%-58px)] w-[calc(100%-32px)] object-contain" />
        <div className="mv-tile-sheen" />
      </div>
      <div className="absolute bottom-2 left-1/2 w-[200px] -translate-x-1/2">
        <SlotLabel>{w.name}</SlotLabel>
      </div>
      {w.type ? <div className="font-mono-meta absolute right-4 top-3 text-[14px] font-bold uppercase text-violet">{w.type}</div> : null}
      {used ? (
        <div className="mv-wstat absolute left-3 top-3">
          <b>{used.kills}</b> KILL · <b>{used.damage}</b> DMG
        </div>
      ) : null}
    </div>
  );
}

/** Hand placement of a photo inside its box (shift as a fraction of the box, zoom around `origin`). */
function fitStyle(fit: PhotoFit | undefined, w: number, h: number, origin: string): CSSProperties | undefined {
  if (!fit || (fit.x === 0 && fit.y === 0 && fit.s === 1)) return undefined;
  return { transform: `translate(${fit.x * w}px, ${fit.y * h}px) scale(${fit.s})`, transformOrigin: origin };
}

/**
 * Player photo that still has its background: a tilted MSI-style card (crimson slab behind, chrome
 * edge, cut corners, corner ticks, sheen) standing on the platform, so any photo looks deliberate.
 */
function PhotoFrame({ photo, team, fit }: { photo: string; team: string; fit?: PhotoFit | undefined }) {
  return (
    <div className="lb-a mv-frame-in absolute left-[110px] top-[70px] h-[640px] w-[480px]" style={d(0.35)}>
      <div className="mv-frame-back" />
      <div className="mv-frame">
        <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover object-top" style={fitStyle(fit, PHOTO_BOX_W, PHOTO_BOX_H, "50% 0%")} draggable={false} />
        <div className="mv-frame-shade" />
        <div className="cx-card-sheen" />
        <span className="mv-frame-tick left-3 top-3 border-l-2 border-t-2" />
        <span className="mv-frame-tick bottom-3 right-3 border-b-2 border-r-2" />
        <div className="ms-mono absolute left-6 top-5 flex items-center gap-2 text-[15px] text-chrome">
          MVP <span className="ms-rule" /> <span className="text-violet">Custom AT</span>
        </div>
        <div className="ms-mono absolute bottom-6 right-6 max-w-[70%] truncate text-right text-[15px] text-chrome-dim">{team}</div>
      </div>
          </div>
  );
}

/** Slanted section header of the side panels ("BỘ KỸ NĂNG", "STATS"), like the GAME MVP key art. */
function PanelHead({ text, delay, align = "left" }: { text: string; delay: number; align?: "left" | "right" }) {
  return (
    <div className={`lb-a ${align === "left" ? "lb-from-left" : "lb-from-right"} mx-head mx-head-${align}`} style={d(delay)}>
      <span className="ms-xt leading-none">{text}</span>
      <BrushX size={34} delay={delay + 0.5} style={align === "left" ? { right: 18, top: 10 } : { left: 18, top: 10 }} />
    </div>
  );
}

/** One stat box of the right panel: red label tab, big count-up number. */
function StatBox({ label, value, delay, style, big = false, text }: { label: string; value: number | null; delay: number; style: Vars; big?: boolean; text?: string }) {
  return (
    <div className="lb-a lb-pop mx-stat absolute" style={{ ...style, ...d(delay) }}>
      <span className="mx-stat-label">{label}</span>
      <div className={`ms-xt mx-stat-num ${big ? "mx-stat-num-big" : ""} ${text ? "mx-stat-num-text" : ""}`}>{text ?? <Num value={value} delay={delay + 0.1} />}</div>
    </div>
  );
}

/** Left panel x / width and right panel x / width (px of the board). */
const LP = { x: 48, w: 600, y: 300 };
const RP = { x: 1320, w: 552, y: 300 };

/**
 * Match MVP showcase (after the booyah splash), laid out like the FFWS "GAME MVP" card: huge
 * GAME MVP title top-left with the player standing in front of it in the middle, the Free Fire
 * loadout ("BỘ KỸ NĂNG": active-skill character big, passives + pet, weapons) on the left, the
 * STATS boxes on the right, match info top-right and the name plate across the bottom.
 */
export function MvpScene({
  view,
  match,
  overall = false,
  fit,
}: {
  view: BoardView;
  match: MatchView;
  overall?: boolean;
  /** hand placement of the photo (overall MVP photo only) */
  fit?: PhotoFit | undefined;
}) {
  const m = match.mvp;
  const card = match.mvpCard;
  // a photo that still has its background goes into a framed card instead of standing free
  const framed = useLogoFit(card?.photo ?? undefined).solid;
  if (!m) return null;
  const teamLogo = m.teamKey ? view.logos[m.teamKey] : undefined;
  const photo = card?.photo ?? null;
  const active = ffChar(card?.active);
  const passives = [0, 1, 2].map((i) => ffChar(card?.passives[i] ?? null));
  const pet = ffPet(card?.pet);
  const hasW1 = !!ffWeapon(card?.weapon);
  const hasW2 = !!ffWeapon(card?.weapon2);
  const hasLoadout = !!(active || pet || hasW1 || hasW2 || passives.some(Boolean));
  const num = (v: string) => (v === "" ? null : Number(v));
  const op = match.mvpOp;
  const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  const sil = photo ? ({ WebkitMaskImage: `url("${photo}")`, maskImage: `url("${photo}")` } as Vars) : undefined;
  const map = mapOf(match.no);
  const word = overall ? "TOTAL" : "GAME";

  // loadout grid inside the left panel (below its header)
  const G = { top: 74, activeW: 228, tileH: 112, gap: 12 };
  const smallW = (LP.w - G.activeW - G.gap * 2) / 2;
  const weaponTop = G.top + G.tileH * 2 + G.gap * 2;
  const weaponH = 200;

  return (
    <>
      {/* glow behind the player */}
      <div className="lb-a lb-fade absolute inset-0 overflow-hidden" style={d(0)}>
        <div className="mv-glow" style={{ left: CX, top: 560 }} />
      </div>
      <Brush kind="arrow" width={260} rotate={-28} delay={0.6} style={{ left: 600, top: 760, opacity: 0.85 }} />
      <Brush kind="arrow" width={230} rotate={150} flip delay={0.7} style={{ left: 1150, top: 220, opacity: 0.85 }} />

      {/* GAME MVP title (the player stands in front of it) */}
      <div className="lb-a cm-slam absolute left-[52px] top-[46px] flex items-end gap-[34px]" style={d(0.1)}>
        <ThornTitle text={word} size={176} />
        <ThornTitle text="MVP" size={176} tone="red" />
      </div>
      <Brush kind="bar" width={820} height={54} delay={0.5} style={{ left: 30, top: 238 }} />

      {/* match info, top right */}
      <div className="lb-a lb-from-right absolute right-[56px] top-[58px] flex flex-col items-end text-right" style={d(0.2)}>
        <div className="mx-meta-a">
          Custom AT <span className="mx-meta-sep">|</span> {view.date || "Free Fire"}
        </div>
        <div className="mx-meta-b">
          {overall ? `Sau ${String(view.played).padStart(2, "0")} trận` : `${view.timeSlot ? `${view.timeSlot} | ` : ""}Game ${String(match.no).padStart(2, "0")} -`}
        </div>
        <div className="mx-meta-b">{overall ? "Overall MVP" : mapName(map)}</div>
      </div>

      {/* left: loadout (or the team card when nothing is filled in) */}
      <div className="absolute" style={{ left: LP.x, top: LP.y, width: LP.w, height: weaponTop + weaponH }}>
        <PanelHead text={hasLoadout ? "Bộ kỹ năng" : "Đội tuyển"} delay={0.3} />
        {hasLoadout ? (
          <>
            <div className={`lb-a lb-pop absolute left-0 ${active ? "" : "opacity-30"}`} style={{ top: G.top, width: G.activeW, height: G.tileH * 2 + G.gap, ...d(0.5) }}>
              <div className="mv-tile mx-tile-hot h-full w-full">
                {active ? <img src={active.cover} alt="" className="absolute inset-x-0 top-[10px] h-[calc(100%-10px)] w-full object-cover object-top" /> : null}
                <div className="mv-tile-shade" />
                <div className="mv-tile-sheen" />
              </div>
              <div className="absolute left-2 top-2">
                <span className="ms-mono bg-ink/80 px-2 py-0.5 text-[13px] font-bold text-violet">Chủ động</span>
              </div>
              {active ? (
                <div className="absolute inset-x-2 bottom-2">
                  <SlotLabel tone="neon" size={active.name.length > 10 ? 13 : 17}>
                    {active.name}
                  </SlotLabel>
                </div>
              ) : null}
            </div>
            {[...passives.map((c) => ({ img: c?.head, label: c?.name, kind: "head" as const })), { img: pet?.img, label: pet?.name, kind: "pet" as const }].map((t, i) => (
              <Tile
                key={i}
                img={t.img}
                label={t.label}
                tone={t.kind === "pet" ? "neon" : "chrome"}
                kind={t.kind}
                delay={0.6 + i * 0.07}
                style={{ left: G.activeW + G.gap + (i % 2) * (smallW + G.gap), top: G.top + Math.floor(i / 2) * (G.tileH + G.gap), width: smallW, height: G.tileH } as Vars}
              />
            ))}
            <WeaponTile id={card?.weapon ?? null} op={op} delay={0.85} style={{ left: 0, top: weaponTop, width: hasW2 ? (LP.w - G.gap) / 2 : LP.w, height: weaponH } as Vars} />
            <WeaponTile
              id={card?.weapon2 ?? null}
              op={op}
              delay={0.93}
              style={{ left: hasW1 ? (LP.w + G.gap) / 2 : 0, top: weaponTop, width: hasW1 ? (LP.w - G.gap) / 2 : LP.w, height: weaponH } as Vars}
            />
          </>
        ) : (
          <div className="lb-a lb-rise ms-panel absolute inset-x-0 flex flex-col items-center justify-center gap-5" style={{ top: G.top, bottom: 0, ...d(0.5) }}>
            <div className="ms-grain" />
            <Logo src={teamLogo} name={m.team} size={220} className="cx-logo-glow" />
            <div className="ms-xt max-w-[90%] truncate text-[40px] leading-none">{m.team || "—"}</div>
            <div className="ms-mono text-[16px] text-brush">{overall ? `Tổng ${view.played} trận` : `Trận ${match.no}`} ——— Custom AT</div>
          </div>
        )}
      </div>

      {/* right: STATS */}
      <div className="absolute" style={{ left: RP.x, top: RP.y, width: RP.w, height: 600 }}>
        <PanelHead text="Stats" delay={0.35} align="right" />
        <StatBox label="ELIMS" value={num(m.kills)} delay={0.55} style={{ left: 0, top: 74, width: (RP.w - 12) / 2, height: 168 } as Vars} />
        <StatBox label="ASSISTS" value={num(m.assists || "0")} delay={0.62} style={{ left: (RP.w + 12) / 2, top: 74, width: (RP.w - 12) / 2, height: 168 } as Vars} />
        <StatBox label="DAMAGE" value={num(m.damage)} delay={0.7} big style={{ left: 0, top: 254, width: RP.w, height: 168 } as Vars} />
        {op ? (
          <>
            <StatBox label="KNOCKDOWN" value={op.knockdowns} delay={0.78} style={{ left: 0, top: 434, width: (RP.w - 12) / 2, height: 150 } as Vars} />
            <StatBox label="SỐNG SÓT" value={null} text={mmss(op.survival)} delay={0.85} style={{ left: (RP.w + 12) / 2, top: 434, width: (RP.w - 12) / 2, height: 150 } as Vars} />
          </>
        ) : null}
      </div>

      {/* the player, in front of the title */}
      <div className="absolute top-[120px]" style={{ left: CX - PHOTO_BOX_W / 2, width: PHOTO_BOX_W, height: PHOTO_BOX_H }}>
        {photo && framed ? (
          <PhotoFrame photo={photo} team={m.team} fit={fit} />
        ) : photo ? (
          <div className="absolute inset-0" style={fitStyle(fit, PHOTO_BOX_W, PHOTO_BOX_H, "50% 100%")}>
            <div className="mv-photo-wrap absolute inset-0">
              <img src={photo} alt="" className="lb-a mv-photo-in absolute inset-0 h-full w-full object-contain object-bottom" style={d(1.0)} />
            </div>
            <div className="lb-a mv-sil absolute inset-0" style={{ ...sil, ...d(0.2) }} />
          </div>
        ) : (
          <div className="lb-a lb-pop absolute inset-x-0 bottom-[150px] flex justify-center" style={d(0.35)}>
            <div className="cx-float">
              <Logo src={teamLogo} name={m.team} size={420} className="cx-logo-glow" />
            </div>
          </div>
        )}
      </div>

      {/* name plate across the bottom */}
      <div className="lb-a lb-wipe absolute left-[500px] top-[930px] w-[920px]" style={d(1.05)}>
        <div className="mx-plate flex h-[96px] items-center">
          <div className="mx-plate-logo flex h-full items-center gap-4 pl-8 pr-10">
            <span className="mx-plate-tag">MVP</span>
            <Logo src={teamLogo} name={m.team} size={64} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-center pl-6 pr-14">
            <span className="mx-plate-team truncate">{m.team || "Custom AT"}</span>
            <span className="ms-xt min-w-0 truncate leading-none !text-current" style={{ fontSize: mvpNameSize(m.player) }}>
              {m.player || "—"}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

/** Shrinks the MVP name so long in-game names fit the plate instead of being cut. */
function mvpNameSize(name?: string) {
  const n = [...(name || "—")].length;
  return n <= 10 ? 54 : Math.max(26, Math.floor(560 / n));
}
