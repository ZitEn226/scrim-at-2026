import type { BoardView } from "@/lib/live-match/board";
import { LIVE_ROWS } from "@/lib/live-match/standings";

import { Num } from "./board-parts";
import { ClassicBoard, ComicTable, FeatureBox, Move } from "./ClassicBoard";

const COLS = "grid-cols-[84px_minmax(0,1fr)_150px_150px_180px]";

/** Overall standings after every match so far: leader in the fire box, all 15 teams in the table. */
export function TotalScene({ view, rowStart }: { view: BoardView; rowStart: number }) {
  const leader = view.rows[0] ?? null;
  const played = view.played || view.winners.filter((w) => w.key).length;
  const rows = Array.from({ length: LIVE_ROWS }, (_, i) => {
    const r = view.rows[i];
    if (!r) return null;
    const delay = rowStart + i * 0.055;
    return {
      rank: i + 1,
      name: r.name,
      logo: view.logos[r.key],
      extra: <Move move={r.move ?? null} />,
      cells: [{ value: r.booyah }, { value: r.kills }, { value: <Num value={r.points} delay={delay + 0.15} />, hl: true }],
    };
  });

  return (
    <ClassicBoard
      view={view}
      left={{ k: "Bảng tổng", v: "OVERALL", n: played ? `Sau ${String(played).padStart(2, "0")} trận` : "Chưa thi đấu" }}
      right={{ k: "Free Fire", v: "TOP 15", n: "Custom AT · 2026" }}
      feature={
        <FeatureBox
          label="LEADER TEAM"
          kicker={["Top 1", "Overall"]}
          name={leader?.name ?? ""}
          logo={leader ? view.logos[leader.key] : undefined}
          delay={0.5}
          stats={[
            { label: "BOOYAH", value: leader?.booyah },
            { label: "KILL", value: leader?.kills },
            { label: "POINTS", value: leader?.points, hl: true },
          ]}
          foot={
            view.mvp.player ? (
              <div className="ms-mono mt-2 truncate text-[14px] text-chrome-dim">
                MVP ——— <span className="text-brush">{view.mvp.player}</span> · {view.mvp.kills || 0} kill
              </div>
            ) : null
          }
        />
      }
      table={<ComicTable cols={COLS} heads={[{ text: "BOOYAH" }, { text: "KILL" }, { text: "POINTS", hl: true }]} rows={rows} rowStart={rowStart} />}
    />
  );
}
