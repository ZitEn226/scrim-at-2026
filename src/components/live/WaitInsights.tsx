import type { CSSProperties, ReactNode } from "react";

import type { BoardView } from "@/lib/live-match/board";
import { ODDS_SIMS, PLAYER_AXES, TEAM_AXES, axisScore, type PlayerAxis, type TeamAxis } from "@/lib/live-match/insights";

import { Logo, d, useLogoFit } from "./board-parts";
import { Brush } from "./ignite";

type Vars = CSSProperties & Record<`--${string}`, string>;
const pad = (n: number) => String(n).padStart(2, "0");
const vi = (n: number) => n.toLocaleString("vi-VN");
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${pad(sec % 60)}`;

const PLAYER_LABEL: Record<PlayerAxis, string> = {
  kills: "Hạ gục",
  damage: "Sát thương",
  assists: "Hỗ trợ",
  knockdowns: "Đánh gục",
  headshots: "Headshot",
  survival: "Sinh tồn",
};
const PLAYER_FMT: Record<PlayerAxis, (v: number) => string> = {
  kills: String,
  damage: vi,
  assists: String,
  knockdowns: String,
  headshots: String,
  survival: mmss,
};
const TEAM_LABEL: Record<TeamAxis, string> = {
  points: "Tổng điểm",
  kills: "Hạ gục",
  placePts: "Điểm top",
  booyah: "Booyah",
  damage: "Sát thương",
  avgRank: "Hạng TB",
};
const TEAM_FMT: Record<TeamAxis, (v: number) => string> = {
  points: String,
  kills: String,
  placePts: String,
  booyah: String,
  damage: vi,
  avgRank: (v) => (v > 0 ? `#${v.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}` : "—"),
};

interface Axis {
  label: string;
  a: string;
  b: string;
  /** 0–100 against the best of the lobby */
  sa: number;
  sb: number;
}
interface Side {
  name: string;
  sub: string;
  logo?: string | undefined;
  /** name the logo falls back to (initials) when there is no logo */
  logoName: string;
  photo?: string | null | undefined;
}

/** Heading row shared with the team table / top 5 pages. */
function Head({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <>
      <div className="lb-a lb-fade ms-head flex h-[34px] items-center justify-between gap-2 px-1" style={d(0.15)}>
        <span className="flex items-center gap-2">{left}</span>
        <span className="flex items-center gap-2 text-brush">{right}</span>
      </div>
      <div className="lb-a lb-grow ms-hair mb-1.5" style={d(0.15)} />
    </>
  );
}

/** One contender: photo (cut-out or framed) or the team logo, on a tinted slab with a name plate. */
function SideCard({ side, tone, x, w, h }: { side: Side; tone: "a" | "b"; x: number; w: number; h: number }) {
  const solid = useLogoFit(side.photo ?? undefined).solid;
  return (
    <div className={`lb-a ${tone === "a" ? "lb-from-left" : "lb-from-right"} wi-side wi-side-${tone} absolute`} style={{ left: x, top: 0, width: w, height: h, ...d(0.25) }}>
      <div className="wi-slab" />
      <div className="absolute inset-x-0 top-0" style={{ bottom: 96 }}>
        {side.photo ? (
          <img src={side.photo} alt={side.name} className={`wi-photo ${solid ? "wi-photo-framed" : ""}`} />
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="cx-float">
              <Logo src={side.logo} name={side.logoName} size={Math.min(220, w - 60)} className="cx-logo-glow" />
            </div>
          </div>
        )}
      </div>
      <div className="lb-a lb-rise wi-plate absolute inset-x-0 bottom-0" style={d(0.6)}>
        <div className="flex items-center gap-2">
          <Logo src={side.logo} name={side.logoName} size={30} />
          <span className="wi-plate-sub truncate">{side.sub}</span>
        </div>
        <div className="wi-plate-name truncate" style={{ fontSize: nameSize(side.name) }}>
          {side.name}
        </div>
      </div>
    </div>
  );
}

function nameSize(name: string) {
  const n = [...name].length;
  return Math.max(16, Math.min(32, Math.floor(200 / Math.max(1, n))));
}

/** Mirrored stat rows: A value · bar growing left | label | bar growing right · B value. Winner side lights up. */
function StatBars({ axes }: { axes: Axis[] }) {
  return (
    <div className="absolute inset-x-0 flex flex-col justify-center gap-[10px]" style={{ top: 62, bottom: 12 }}>
      {axes.map((ax, i) => {
        const aw = ax.sa >= ax.sb, bw = ax.sb > ax.sa;
        return (
          <div key={ax.label} className="lb-a lb-rise wi-row" style={{ ...d(0.7 + i * 0.09), "--i": String(i) } as Vars}>
            <div className={`wi-val wi-val-a ${aw ? "wi-val-win" : ""}`}>{ax.a}</div>
            <div className="wi-bar wi-bar-a">
              <span className="wi-bar-fill" style={{ width: `${Math.max(6, ax.sa)}%`, ...d(0.95 + i * 0.09) }} />
            </div>
            <div className="wi-row-label">{ax.label}</div>
            <div className="wi-bar wi-bar-b">
              <span className="wi-bar-fill" style={{ width: `${Math.max(6, ax.sb)}%`, ...d(0.95 + i * 0.09) }} />
            </div>
            <div className={`wi-val wi-val-b ${bw ? "wi-val-win" : ""}`}>{ax.b}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Head-to-head page: contender A (red) · mirrored stat bars · contender B (bone), fully symmetric. */
function DuelPage({ head, a, b, axes, width, height }: { head: ReactNode; a: Side; b: Side; axes: Axis[]; width: number; height: number }) {
  const bodyH = height - 48;
  const sideW = 250;
  const midW = width - sideW * 2 + 40;
  const winsA = axes.filter((x) => x.sa >= x.sb).length;
  const winsB = axes.length - winsA;
  return (
    <div className="flex flex-col" style={{ height }}>
      {head}
      <div className="relative" style={{ height: bodyH }}>
        <div className="lb-a cm-pop wi-arena absolute inset-y-0" style={{ left: sideW - 20, width: midW, ...d(0.2) }}>
          <div className="wi-arena-scan" />
          <div className="ms-grain" />
          <div className="absolute inset-x-0 top-[10px] flex items-center justify-center gap-5">
            <span className="wi-score wi-score-a">{pad(winsA)}</span>
            <span className="wi-vs">VS</span>
            <span className="wi-score wi-score-b">{pad(winsB)}</span>
          </div>
          <div className="absolute inset-x-0" style={{ left: 44, right: 44, top: 0, bottom: 0 }}>
            <StatBars axes={axes} />
          </div>
        </div>
        <SideCard side={a} tone="a" x={0} w={sideW} h={bodyH} />
        <SideCard side={b} tone="b" x={width - sideW} w={sideW} h={bodyH} />
      </div>
    </div>
  );
}

/** The 2 standout players of the latest match compared stat by stat (100 = best of the lobby). */
export function PlayerDuelPage({ view, width, height }: { view: BoardView; width: number; height: number }) {
  const duel = view.match?.duel;
  if (!duel) return null;
  const [p, q] = duel.players;
  // stats the room never recorded (e.g. no "Operation" data) are left out instead of showing a flat 0
  const axes = PLAYER_AXES.filter((k) => duel.max[k] > 0).map((k) => ({
    label: PLAYER_LABEL[k],
    a: PLAYER_FMT[k](p!.stats[k]),
    b: PLAYER_FMT[k](q!.stats[k]),
    sa: axisScore(k, p!.stats[k], duel.max[k]),
    sb: axisScore(k, q!.stats[k], duel.max[k]),
  }));
  const side = (x: typeof p): Side => ({ name: x!.player, sub: x!.team, logo: view.logos[x!.teamKey], logoName: x!.team, photo: x!.photo });
  return (
    <DuelPage
      width={width}
      height={height}
      a={side(p)}
      b={side(q)}
      axes={axes.length >= 3 ? axes : axes.concat(PLAYER_AXES.slice(axes.length, 3).map((k) => ({ label: PLAYER_LABEL[k], a: "0", b: "0", sa: 0, sb: 0 })))}
      head={
        <Head
          left={
            <>
              Đối đầu tuyển thủ <span className="ms-rule" /> Trận {pad(view.match!.no)}
            </>
          }
          right={<>100 = cao nhất sảnh</>}
        />
      }
    />
  );
}

/** The 2 leading teams of the day compared stat by stat (100 = best of the room). */
export function TeamDuelPage({ view, width, height }: { view: BoardView; width: number; height: number }) {
  const duel = view.teamDuel;
  if (!duel) return null;
  const [t, u] = duel.teams;
  const axes = TEAM_AXES.map((k) => ({
    label: TEAM_LABEL[k],
    a: TEAM_FMT[k](t!.stats[k]),
    b: TEAM_FMT[k](u!.stats[k]),
    sa: axisScore(k, t!.stats[k], duel.max[k]),
    sb: axisScore(k, u!.stats[k], duel.max[k]),
  }));
  const side = (x: typeof t, rank: number): Side => ({ name: x!.name, sub: `Hạng ${rank} · ${x!.stats.points} điểm`, logo: view.logos[x!.key], logoName: x!.name });
  return (
    <DuelPage
      width={width}
      height={height}
      a={side(t, 1)}
      b={side(u, 2)}
      axes={axes}
      head={
        <Head
          left={
            <>
              Phân tích 2 đội dẫn đầu <span className="ms-rule" /> Sau {view.played} trận
            </>
          }
          right={<>100 = tốt nhất phòng</>}
        />
      }
    />
  );
}

const ODDS_COLS = "grid-cols-[84px_1fr_180px]";

/** Chance of the top 5 teams to finish the day top 1, worked out from the matches left. */
export function OddsPage({ view, width, height }: { view: BoardView; width: number; height: number }) {
  const rows = view.odds;
  if (!rows.length) return null;
  const rowH = Math.floor((height - 48 - 40) / 5);
  return (
    <div className="flex flex-col" style={{ height }}>
      <Head
        left={
          <>
            Xác suất vô địch <span className="ms-rule" /> Còn {view.oddsLeft} trận
          </>
        }
        right={<>Top 1 cả ngày</>}
      />
      {rows.map((o, i) => {
        const delay = 0.25 + i * 0.08;
        const lead = i === 0;
        return (
          <div
            key={o.key}
            className={`lb-a cm-row-in ms-row grid ${ODDS_COLS} gap-2 ${lead ? "ms-row-lead" : ""}`}
            style={{ ...d(delay), "--i": String(i), height: rowH } as Vars}
          >
            {lead ? <Brush kind="bar" width={width + 80} height={rowH + 18} delay={delay + 0.3} style={{ left: -40, top: -9, zIndex: -1 }} /> : null}
            <div className="ms-rank ms-rank-top wt-mvp-rank">{pad(i + 1)}</div>
            <div className="flex min-w-0 items-center gap-4 px-3">
              <Logo src={view.logos[o.key]} name={o.name} size={Math.min(70, rowH - 20)} />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex min-w-0 items-baseline gap-3">
                  <span className="ms-name wt-mvp-name truncate">{o.name}</span>
                  <span className="wt-mvp-team shrink-0">{o.points} điểm</span>
                </div>
                <div className="wi-track">
                  <span className="lb-a lb-grow wi-fill" style={{ width: `${Math.max(1.5, o.pct)}%`, ...d(delay + 0.35) }} />
                </div>
              </div>
            </div>
            <div className="ms-num ms-num-hl wi-pct">{o.pct < 1 && o.pct > 0 ? "<1" : o.pct.toLocaleString("vi-VN", { maximumFractionDigits: o.pct >= 10 ? 0 : 1 })}%</div>
          </div>
        );
      })}
      <div className="lb-a lb-fade wi-note mt-auto" style={d(0.9)}>
        Mô phỏng {vi(ODDS_SIMS)} lần các trận còn lại theo phong độ từng đội · chỉ mang tính tham khảo
      </div>
    </div>
  );
}
