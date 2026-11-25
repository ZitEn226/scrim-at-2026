import type { ReactNode } from "react";

import type { BoardView } from "@/lib/live-match/board";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";

import { Logo, Num, SpinLogo, d, type Vars } from "./board-parts";
import { BooyahMark, Brush, BrushX, MetaRow, ScoreboardTitle, ThornTitle } from "./ignite";
import { MAPS } from "./maps";

const L = 48;
/** Header wordmark size: its letters (middle third of the image) line up with the logo. */
const SB_H = 200;
const SB_W = Math.round((SB_H * 1906) / 618);
const LEFT_W = 600;
const RIGHT_X = 672;
const RIGHT_W = 1920 - RIGHT_X - L;
const MAIN_Y = 296;
/** feature box spans from under the match cards to the bottom of the table */
const FEATURE_H = 403;

export type SideText = { k: string; v: string; n: string };

export function Side({ s, align, delay }: { s: SideText; align: "left" | "right"; delay: number }) {
  return (
    <div className={`lb-a ${align === "left" ? "lb-from-left" : "lb-from-right items-end text-right"} flex w-[330px] flex-col`} style={d(delay)}>
      <div className={`ms-side-k ${align === "right" ? "flex-row-reverse" : ""}`}>
        {s.k}
        <span className="ms-rule" />
      </div>
      <div className="ms-side-v">{s.v}</div>
      <div className="ms-side-n">{s.n}</div>
    </div>
  );
}

/**
 * Custom AT board in the MSI 25 key-art language: staggered mono label strips, thorned
 * grey SCOREBOARD title, flat charcoal plates with hairlines, red brush annotations.
 * Left: date, four match cards, feature box (leader / booyah team); right: 15-row table.
 */
export function ClassicBoard({
  view,
  left,
  right,
  feature,
  table,
}: {
  view: BoardView;
  left: SideText;
  right: SideText;
  feature: ReactNode;
  table: ReactNode;
}) {
  const LIVE_TIME_SLOTS = useSlotCodes();
  const slot = LIVE_TIME_SLOTS.indexOf(view.timeSlot ?? "");
  return (
    <>
      <div className="lb-a lb-fade absolute inset-x-[56px] top-[14px]" style={d(0)}>
        <MetaRow items={["Custom —", "AT room|Free Fire", "Live|Standings", "Custom AT —", "Season|2026", "Booyah|Esports", "Custom —", "|AT 26"]} />
      </div>

      <header className="absolute inset-x-[56px] top-[58px] flex h-[150px] items-center justify-between">
        <Side s={left} align="left" delay={0.1} />
        <div className="flex items-center gap-5">
          <div className="lb-a lb-logo-in relative" style={d(0.05)}>
            <SpinLogo size={150} />
          </div>
          <div className="relative h-[150px]" style={{ width: SB_W }}>
            <div className="lb-a cm-slam absolute left-0" style={{ ...d(0.22), top: -50 }}>
              <ScoreboardTitle height={SB_H} />
            </div>
            <div className="lb-a lb-from-left absolute left-[30px] top-[148px] flex items-center gap-4" style={d(0.4)}>
              <span className="ms-tag">CUSTOM AT 26</span>
              <span className="ms-mono flex items-center gap-2 text-[13px] text-violet">
                Free Fire <span className="ms-rule !w-10" /> Live standings
              </span>
            </div>
          </div>
        </div>
        <Side s={right} align="right" delay={0.1} />
      </header>

      <div className="absolute flex gap-6" style={{ left: L, right: L, top: 222 }}>
        <div className="lb-a lb-from-left flex h-[52px] items-center gap-5" style={{ ...d(0.25), width: LEFT_W }}>
          <span className="ms-side-k">
            Ngày <span className="ms-rule" />
          </span>
          <span className="ms-xt text-[34px] leading-none">{view.date || "—"}</span>
        </div>
        <div className="lb-a lb-from-right flex h-[52px] flex-1 items-center justify-between" style={d(0.3)}>
          <span className="ms-side-k">
            Khung giờ <span className="ms-rule" />
          </span>
          <div className="flex items-center gap-4">
            {LIVE_TIME_SLOTS.map((t, i) => (
              <span key={t} className={`lb-a lb-pop ms-slot ${slot === i ? "ms-slot-on" : ""}`} style={d(0.4 + i * 0.05)}>
                {slot === i ? <Brush kind="circle" width={142} rotate={-6} delay={0.75} style={{ left: "50%", top: "50%", marginLeft: -71, marginTop: -42 }} /> : null}
                {t}
              </span>
            ))}
          </div>
        </div>
        <div className="lb-a lb-grow ms-hair absolute inset-x-0 bottom-[-6px]" style={d(0.3)} />
      </div>

      <section className="absolute flex flex-col gap-4" style={{ left: L, top: MAIN_Y, width: LEFT_W }}>
        <div className="grid grid-cols-2 gap-3">
          {MAPS.map((m, i) => {
            const w = view.winners[i];
            const played = view.winners.filter((x) => x?.key).length;
            const next = !w?.key && played > 0 && i === played;
            return (
              <div key={i} className="lb-a cm-pop" style={d(0.35 + i * 0.08)}>
                <div className={`ms-card ${w?.key ? "ms-card-played" : next ? "ms-card-next" : "ms-card-empty"}`}>
                  <div className="relative h-[86px] overflow-hidden">
                    <img src={m} alt={`Trận ${i + 1}`} className="h-full w-full object-cover" />
                    <div className="ms-card-shade" />
                    <div className="ms-grain" />
                    <div className="ms-card-label">
                      Trận <span className="ms-rule !w-10" /> {String(i + 1).padStart(2, "0")}
                    </div>
                    {next ? <span className="ms-next-flash" aria-hidden="true" /> : null}
                  </div>
                  <div className="flex h-[44px] items-center gap-2.5 px-3">
                    {w?.key ? (
                      <>
                        <Logo src={view.logos[w.key]} name={w.name} size={28} />
                        <BooyahMark width={86} className="shrink-0" />
                        <span className="ms-name min-w-0 truncate !text-[18px]">{w.name}</span>
                      </>
                    ) : (
                      next ? (
                        <span className="ms-next-text">
                          Trận tiếp theo<span className="ms-next-dots"><i>.</i><i>.</i><i>.</i></span>
                        </span>
                      ) : (
                        <span className="ms-mono text-[15px] text-chrome-dim">Chưa thi đấu</span>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {feature}
      </section>

      <section className="absolute" style={{ left: RIGHT_X, right: L, top: MAIN_Y }}>
        {table}
      </section>

      <div className="lb-a lb-rise absolute inset-x-[56px] bottom-[16px]" style={d(0.6)}>
        <MetaRow tone="red" items={["Trực tiếp —", "YouTube|Custom AT", "TikTok|Custom AT", "Free Fire —", "Custom AT|Season 2026", "|Booyah esports"]} />
      </div>
    </>
  );
}

/**
 * The feature plate under the match cards (leader on the overall board, booyah team on a
 * match board): team logo circled and pointed at with red brush, thorned title, stat columns.
 */
/** Stat numbers shrink with their digit count so KILL / DAMAGE / HỖ TRỢ never run into each other. */
function statSize(digits: number, cols: number) {
  const base = cols >= 3 ? 52 : 58;
  return digits >= 5 ? base - 16 : digits >= 4 ? base - 8 : base;
}

export function FeatureBox({
  label,
  kicker,
  name,
  logo,
  stats,
  foot,
  delay,
}: {
  label: string;
  kicker: [string, string];
  name: string;
  logo?: string | undefined;
  stats: { label: string; value: number | null | undefined; hl?: boolean }[];
  foot?: ReactNode;
  delay: number;
}) {
  return (
    <div className="lb-a cm-pop ms-panel relative" style={{ ...d(delay), width: LEFT_W, height: FEATURE_H }}>
      <div className="ms-grain" />
      <BrushX size={38} delay={delay + 0.9} style={{ right: 26, top: 20 }} />

      <div className="relative z-10 flex h-full flex-col px-[26px] pb-[22px] pt-[20px]">
        <div className="ms-head flex items-center gap-2">
          {kicker[0]} <span className="ms-rule" /> {kicker[1]}
        </div>
        <div className="mt-3 flex items-center gap-7">
          <div className="lb-a lb-pop relative grid h-[170px] w-[170px] shrink-0 place-items-center" style={d(delay + 0.3)}>
            <Brush kind="circle" width={300} rotate={-12} delay={delay + 0.55} style={{ left: -65, top: -0 }} />
            <Brush kind="arrow" width={70} rotate={8} delay={delay + 0.8} style={{ left: -34, top: -36 }} />
            <Logo src={logo} name={name} size={132} shine />
          </div>
          <div className="min-w-0 flex-1">
            <div className="lb-a cm-slam mb-2" style={d(delay + 0.4)}>
              {label.startsWith("BOOYAH") ? <div className="fx-jolt"><BooyahMark width={300} /></div> : <ThornTitle text={label} size={label.length > 8 ? 37 : label.length > 6 ? 46 : 52} thorns={0.75} />}
            </div>
            <div className="lb-a lb-from-left" style={d(delay + 0.5)}>
              <div data-text={name || "—"} className="ms-xt fx-text-shine truncate text-[34px] leading-[1.1]">{name || "—"}</div>
              {foot}
            </div>
          </div>
        </div>

        <div className="lb-a lb-grow ms-hair mb-4 mt-auto" style={d(delay + 0.55)} />
        <div className="grid" style={{ gridTemplateColumns: stats.map((st) => `minmax(0, ${Math.max(2, String(st.value ?? "—").length)}fr)`).join(" ") }}>
          {stats.map((s, i) => (
            <div key={s.label} className={`lb-a lb-rise relative min-w-0 overflow-hidden pl-4 pr-2 ${i ? "border-l border-chrome/15" : ""}`} style={d(delay + 0.6 + i * 0.08)}>
              <div className={`ms-head ${s.hl ? "!text-brush" : ""}`}>{s.label}</div>
              <div className="relative mt-2 inline-block">
                {s.hl ? <Brush kind="bar" width={170} height={30} delay={delay + 0.95} style={{ left: -14, bottom: 2 }} /> : null}
                <span className="ms-stat-v relative" style={{ fontSize: statSize(String(s.value ?? "—").length, stats.length) }}>
                  <Num value={s.value} delay={delay + 0.7 + i * 0.08} />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Standings table: mono header, flat charcoal rows with hairlines; rank 1 sits on a red brush stroke. */
export function ComicTable({
  cols,
  heads,
  rows,
  rowStart,
  rowH = 44,
  rankHead = "Rank",
  lead: showLead = true,
  leadWidth = RIGHT_W + 120,
}: {
  cols: string;
  heads: { text: string; hl?: boolean }[];
  rows: ({ rank: number; name: string; logo?: string | undefined; extra?: ReactNode; cells: { value: ReactNode; hl?: boolean }[] } | null)[];
  rowStart: number;
  /** row height in px (the waiting screen fits 15 rows under its map strip) */
  rowH?: number;
  rankHead?: string;
  /** rank 1 on the red brush bar (off for the A→Z team list) */
  lead?: boolean;
  leadWidth?: number;
}) {
  return (
    <div className="flex flex-col">
      <div className={`lb-a lb-fade ms-head grid ${cols} h-[34px] items-center gap-2`} style={d(0.35)}>
        <span className="text-center">{rankHead}</span>
        <span className="pl-3">Team ———</span>
        {heads.map((h) => (
          <span key={h.text} className={`text-center ${h.hl ? "text-brush" : ""}`}>
            {h.text}
          </span>
        ))}
      </div>
      <div className="lb-a lb-grow ms-hair mb-1.5" style={d(0.35)} />
      <div className="flex flex-col">
        {rows.map((r, i) => {
          const delay = rowStart + i * 0.055;
          const lead = showLead && !!r && r.rank === 1;
          return (
            <div
              key={i}
              className={`lb-a cm-row-in ms-row grid ${cols} gap-2 ${r ? "" : "ms-row-empty"} ${lead ? "ms-row-lead" : ""}`}
              style={{ ...d(delay), "--i": String(i), height: rowH } as Vars}
            >
              {lead ? <Brush kind="bar" width={leadWidth} height={rowH + 18} delay={delay + 0.35} style={{ left: -40, top: -9, zIndex: -1 }} /> : null}
              <div className={`ms-rank ${showLead && r && r.rank <= 3 ? "ms-rank-top" : ""}`}>{String(r?.rank ?? i + 1).padStart(2, "0")}</div>
              <div className="flex min-w-0 items-center gap-3 px-3">
                {r ? <Logo src={r.logo} name={r.name} size={30} /> : null}
                <span className="ms-name min-w-0 flex-1 truncate">{r?.name ?? ""}</span>
                {r?.extra}
              </div>
              {(r?.cells ?? heads.map((): { value: ReactNode; hl?: boolean } => ({ value: "" }))).map((c, j) => (
                <div key={j} className={`ms-num ${c.hl || heads[j]?.hl ? "ms-num-hl" : ""}`}>
                  {c.value}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Rank movement since before the latest match. */
export function Move({ move }: { move: number | null }) {
  if (move === null) return null;
  const cls = move > 0 ? "ms-move-up" : move < 0 ? "ms-move-down" : "ms-move-same";
  return (
    <span className={`ms-move ${cls}`} title={move > 0 ? `Tăng ${move} hạng` : move < 0 ? `Giảm ${-move} hạng` : "Giữ hạng"}>
      {move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : "–"}
    </span>
  );
}
