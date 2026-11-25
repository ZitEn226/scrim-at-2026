import type { BoardView } from "@/lib/live-match/board";

import { Num } from "./board-parts";
import { ClassicBoard, ComicTable, FeatureBox } from "./ClassicBoard";

const COLS = "grid-cols-[84px_minmax(0,1fr)_130px_150px_130px]";

/**
 * MVP race after the overall table: the 5 best players over every match played so far
 * (kills summed, damage breaks ties). The leader sits in the feature box with their photo.
 */
export function MvpRaceScene({ view, rowStart }: { view: BoardView; rowStart: number }) {
  const race = view.mvpRace;
  const top = race[0] ?? null;
  const played = view.played || view.winners.filter((w) => w.key).length;
  const rows = race.map((p, i) => {
    const delay = rowStart + i * 0.09;
    return {
      rank: i + 1,
      name: `${p.player}`,
      logo: p.photo ?? view.logos[p.teamKey],
      extra: <span className="ms-mono shrink-0 truncate text-[20px] text-chrome-dim">{p.team}</span>,
      cells: [{ value: <Num value={p.kills} delay={delay + 0.15} />, hl: true }, { value: p.damage }, { value: p.assists }],
    };
  });

  return (
    <ClassicBoard
      view={view}
      left={{ k: "Đua MVP", v: "TOP 5 MVP", n: played ? `Sau ${String(played).padStart(2, "0")} trận` : "Chưa thi đấu" }}
      right={{ k: "Free Fire", v: "MVP RACE", n: "Custom AT · 2026" }}
      feature={
        <FeatureBox
          label="TOP 1 MVP"
          kicker={["Dẫn đầu", "Đua MVP"]}
          name={top?.player ?? ""}
          logo={top ? (top.photo ?? view.logos[top.teamKey]) : undefined}
          delay={0.5}
          stats={[
            { label: "KILL", value: top?.kills, hl: true },
            { label: "DAMAGE", value: top?.damage },
            { label: "HỖ TRỢ", value: top?.assists },
          ]}
          foot={top ? <div className="ms-mono mt-2 truncate text-[16px] text-chrome-dim">{top.team} · {top.played} trận</div> : null}
        />
      }
      table={
        <ComicTable
          cols={COLS}
          heads={[{ text: "KILL", hl: true }, { text: "DAMAGE" }, { text: "HỖ TRỢ" }]}
          rows={rows}
          rowStart={rowStart}
          rowH={118}
          rankHead="Top"
        />
      }
    />
  );
}
