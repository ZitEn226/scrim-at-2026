import type { CSSProperties } from "react";

import type { BoardView } from "@/lib/live-match/board";
import { LIVE_MATCHES } from "@/lib/live-match/standings";

import { Logo, Num, SpinLogo, d, type Vars } from "./board-parts";
import { Brush, ScoreboardTitle } from "./ignite";

export type MiniCorner = "tl" | "tr" | "bl" | "br";
export const MINI_CORNERS: MiniCorner[] = ["tl", "tr", "bl", "br"];
export const MINI_TOPS = [5, 8, 10, 12] as const;
export const MINI_W = 440;
/** distance from the edges of the 1920×1080 frame */
export const MINI_MARGIN = 28;

const COLS = "grid-cols-[46px_minmax(0,1fr)_44px_62px]";

/**
 * Compact overall standings for a corner of the gameplay feed (OBS): Custom AT logo, SCOREBOARD
 * wordmark, top N teams with logo / kills / points, and the latest BOOYAH. Remounting it (new
 * `key`) replays the slide-in, so the overlay re-plays whenever the standings change.
 */
export function MiniBoard({ view, top, side }: { view: BoardView; top: number; side: "left" | "right" }) {
  const rows = view.rows.slice(0, top);
  const booyah = view.match?.booyah?.name ?? null;
  const matchNo = view.match?.no ?? view.played;
  return (
    <div className={`mini-board mini-${side}`} style={{ width: MINI_W, "--t0": "0s" } as CSSProperties}>
      <div className="lb-a mini-in-head mini-head" style={d(0)}>
        <SpinLogo size={58} />
        <div className="flex min-w-0 flex-col">
          <ScoreboardTitle height={62} style={{ margin: "-16px 0 -18px -14px" }} />
          <div className="mini-meta">
            Overall · {view.played > 0 ? `Sau trận ${view.played}/${LIVE_MATCHES}` : "Chưa có trận"}
          </div>
        </div>
        <span className="mini-live">
          <i /> Live
        </span>
      </div>
      <div className="lb-a lb-fade ms-head mini-cols grid items-center" style={d(0.2)}>
        <div className={`grid ${COLS} items-center`}>
          <span className="text-center">#</span>
          <span className="pl-2">Team</span>
          <span className="text-center">K</span>
          <span className="text-center text-brush">Pts</span>
        </div>
      </div>
      <div className="flex flex-col">
        {rows.length === 0 ? (
          <div className="ms-row mini-row grid place-items-center text-sm text-muted-foreground">Chưa có kết quả</div>
        ) : (
          rows.map((r, i) => {
            const rank = i + 1;
            const delay = 0.3 + i * 0.06;
            return (
              <div
                key={r.key}
                className={`lb-a mini-row-in ms-row mini-row grid ${COLS} items-center ${rank === 1 ? "ms-row-lead" : ""}`}
                style={{ ...d(delay), "--i": String(i) } as Vars}
              >
                {rank === 1 ? <Brush kind="bar" width={MINI_W + 60} height={50} delay={delay + 0.3} style={{ left: -30, top: -7, zIndex: -1 }} /> : null}
                <div className={`ms-rank ${rank <= 3 ? "ms-rank-top" : ""}`}>{String(rank).padStart(2, "0")}</div>
                <div className="flex min-w-0 items-center gap-2 px-2">
                  <Logo src={view.logos[r.key]} name={r.name} size={26} />
                  <span className="ms-name min-w-0 flex-1 truncate">{r.name}</span>
                  {r.move ? (
                    <span className={`ms-move ${r.move > 0 ? "ms-move-up" : "ms-move-down"}`}>{r.move > 0 ? `▲${r.move}` : `▼${-r.move}`}</span>
                  ) : null}
                </div>
                <div className="ms-num">
                  <Num value={r.kills} delay={delay + 0.2} />
                </div>
                <div className="ms-num ms-num-hl">
                  <Num value={r.points} delay={delay + 0.2} />
                </div>
              </div>
            );
          })
        )}
      </div>
      {booyah ? (
        <div className="lb-a mini-in-head mini-foot" style={d(0.45 + rows.length * 0.06)}>
          <span className="mini-foot-k">Trận {matchNo} · Booyah</span>
          <span className="mini-foot-v truncate">{booyah}</span>
        </div>
      ) : null}
    </div>
  );
}
