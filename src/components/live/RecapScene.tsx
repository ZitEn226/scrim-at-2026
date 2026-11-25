import type { BoardView } from "@/lib/live-match/board";
import { mapName, mapOf } from "@/lib/live/today-maps";

import { Logo, Num, SpinLogo, d } from "./board-parts";
import { BooyahMark, Brush, BrushX, MetaRow, ThornTitle } from "./ignite";

/** seconds between two cards; the first card lands at CARD0 */
export const RECAP_STEP = 2.4;
const CARD0 = 0.9;
/** "VÀ NHÀ VÔ ĐỊCH LÀ…" comes in after the last card */
export const recapTeaserAt = (n: number) => CARD0 + Math.max(0, n - 1) * RECAP_STEP + 2.2;

/**
 * Before the CHAMPION ending: the BOOYAH team of every match, revealed one by one in match order
 * on the live board's charcoal plates (real map art on top), then a teaser hands over to the champion.
 */
export function RecapScene({ view }: { view: BoardView }) {
  const items = view.recap.slice(0, 4);
  const teaser = recapTeaserAt(items.length);
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className="lb-a lb-fade absolute inset-x-[56px] top-[14px]" style={d(0)}>
        <MetaRow items={["Custom —", "AT room|Free Fire", "Booyah|Từng trận", "Custom AT —", "Season|2026", "Road to|Champion", "Custom —", "|AT 26"]} />
      </div>

      <header className="absolute left-[48px] right-[48px] top-[70px] flex items-center gap-6">
        <div className="lb-a lb-logo-in relative" style={d(0.05)}>
          <SpinLogo size={136} />
        </div>
        <div>
          <div className="lb-a lb-from-left ms-side-k" style={d(0.15)}>
            Custom AT 26 <span className="ms-rule" /> {view.date || "Hôm nay"}
          </div>
          <div className="lb-a cm-slam mt-2" style={d(0.22)}>
            <ThornTitle text="BOOYAH TỪNG TRẬN" size={84} thorns={0.85} />
          </div>
        </div>
      </header>

      <div className="absolute left-[48px] right-[48px] top-[270px] grid grid-cols-4 gap-[24px]">
        {[0, 1, 2, 3].map((i) => {
          const it = items[i];
          const map = mapOf(i + 1);
          const at = CARD0 + i * RECAP_STEP;
          return (
            <div key={i} className="lb-a rc-slam" style={d(it ? at : 0.4 + i * 0.08)}>
              <div className={`ms-panel relative h-[650px] overflow-hidden ${it ? "" : "opacity-60"}`}>
                <div className={`ms-card ${it ? "ms-card-played" : "ms-card-empty"}`}>
                  <div className="relative h-[160px] overflow-hidden">
                    <img src={map.scene} alt={mapName(map)} className="h-full w-full object-cover" />
                    <div className="ms-card-shade" />
                    <div className="ms-grain" />
                    <div className="ms-card-label">
                      Trận <span className="ms-rule !w-10" /> {String(i + 1).padStart(2, "0")}
                    </div>
                    <div className="wt-mapname absolute bottom-[10px] left-[14px]">{mapName(map)}</div>
                  </div>
                </div>
                <div className="ms-grain" />
                {it ? (
                  <div className="relative z-10 flex flex-col items-center px-5 pt-6">
                    <BrushX size={30} delay={at + 0.9} style={{ right: 18, top: 16 }} />
                    <div className="lb-a lb-pop relative grid h-[170px] w-[170px] place-items-center" style={d(at + 0.3)}>
                      <Brush kind="circle" width={290} rotate={-10} delay={at + 0.5} style={{ left: -60, top: 6 }} />
                      <Logo src={view.logos[it.key]} name={it.name} size={140} shine />
                    </div>
                    <div className="lb-a cm-slam mt-4" style={d(at + 0.45)}>
                      <div className="fx-jolt">
                        <BooyahMark width={250} />
                      </div>
                    </div>
                    <div data-text={it.name} className="lb-a lb-from-left ms-xt fx-text-shine mt-3 w-full truncate text-center text-[34px] leading-[1.1]" style={d(at + 0.55)}>
                      {it.name}
                    </div>
                    <div className="lb-a lb-grow ms-hair mt-5 w-full" style={d(at + 0.6)} />
                    <div className="mt-4 grid w-full grid-cols-2">
                      <div className="lb-a lb-rise pl-3" style={d(at + 0.65)}>
                        <div className="ms-head">Kill</div>
                        <div className="ms-stat-v mt-1">
                          <Num value={it.kills} delay={at + 0.7} />
                        </div>
                      </div>
                      <div className="lb-a lb-rise relative border-l border-chrome/15 pl-4" style={d(at + 0.72)}>
                        <div className="ms-head !text-brush">Points</div>
                        <div className="relative mt-1 inline-block">
                          <Brush kind="bar" width={150} height={28} delay={at + 1} style={{ left: -12, bottom: 2 }} />
                          <span className="ms-stat-v relative">
                            <Num value={it.points} delay={at + 0.78} />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="ms-mono relative z-10 grid h-[400px] place-items-center text-[18px] text-chrome-dim">Chưa có kết quả</div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="lb-a rc-teaser absolute bottom-[58px] left-0 right-0 flex justify-center" style={d(teaser)}>
        <div className="relative">
          <Brush kind="bar" width={1040} height={86} delay={teaser + 0.3} style={{ left: -40, bottom: -10, zIndex: -1 }} />
          <ThornTitle text="VÀ NHÀ VÔ ĐỊCH LÀ…" size={70} thorns={0.9} />
        </div>
      </div>
    </div>
  );
}
