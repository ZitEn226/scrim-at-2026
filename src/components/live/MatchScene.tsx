import type { BoardView, MatchView } from "@/lib/live-match/board";
import { LIVE_ROWS } from "@/lib/live-match/standings";

import { Num } from "./board-parts";
import { ClassicBoard, ComicTable, FeatureBox } from "./ClassicBoard";

export { MAPS } from "./maps";

const COLS = "grid-cols-[84px_minmax(0,1fr)_140px_170px_170px]";

/** Result of one match: the booyah team in the fire box, every team of that match in the table. */
export function MatchScene({ view, match, rowStart }: { view: BoardView; match: MatchView; rowStart: number }) {
  const b = match.booyah;
  const card = (b ? match.rows.find((r) => r.key === b.key) : match.rows[0]) ?? null;
  const mvp = match.mvp;
  const rows = Array.from({ length: LIVE_ROWS }, (_, i) => {
    const r = match.rows[i];
    if (!r) return null;
    const delay = rowStart + i * 0.055;
    return {
      rank: i + 1,
      name: r.name,
      logo: view.logos[r.key],
      cells: [{ value: r.killPts ?? r.kills }, { value: r.placePts ?? 0 }, { value: <Num value={r.points} delay={delay + 0.15} />, hl: true }],
    };
  });

  return (
    <ClassicBoard
      view={view}
      left={{ k: "Kết quả", v: `TRẬN ${String(match.no).padStart(2, "0")}`, n: "Custom AT room" }}
      right={{ k: "Free Fire", v: `GAME ${match.no}`, n: b ? `Booyah · ${b.name}` : "Custom AT · 2026" }}
      feature={
        <FeatureBox
          label={b ? "BOOYAH!" : "TOP 1"}
          kicker={["Winner", `Trận ${String(match.no).padStart(2, "0")}`]}
          name={card?.name ?? ""}
          logo={card ? view.logos[card.key] : undefined}
          delay={0.5}
          stats={[
            { label: "KILL", value: card?.killPts ?? card?.kills },
            { label: "TOP", value: card?.placePts },
            { label: "POINTS", value: card?.points, hl: true },
          ]}
          foot={
            mvp?.player ? (
              <div className="ms-mono mt-2 truncate text-[14px] text-chrome-dim">
                MVP ——— <span className="text-brush">{mvp.player}</span> · {mvp.kills || 0} kill
              </div>
            ) : null
          }
        />
      }
      table={<ComicTable cols={COLS} heads={[{ text: "KILL" }, { text: "TOP" }, { text: "POINTS", hl: true }]} rows={rows} rowStart={rowStart} />}
    />
  );
}
