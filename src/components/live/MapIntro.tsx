import { useEffect, useState, type CSSProperties } from "react";

import { INTRO_CUT, INTRO_TOTAL, LINEUP } from "@/lib/live/intro-timeline";
import { introAreas } from "@/lib/live/intro-areas";
import { charCover, TODAY_MAPS, type TodayMap } from "@/lib/live/today-maps";
import { useLiteMode } from "@/lib/live/perf";
import { sfxMapIntro } from "@/lib/live/sfx";

import { LOGO_URL, SpinLogo } from "./board-parts";
import { Side } from "./ClassicBoard";
import { Countdown, DropZone, LineupChars, LineupFx, Rundown, TranTitle } from "./IntroShots";
import { Brush, BrushX, IgniteBackdrop, MetaRow, ThornTitle } from "./ignite";
import { SceneWipe, WIPE_SWAP } from "./Stinger";

/** seconds: map name shot → paint-band wipe to the "TRẬN X" drop shot → fade out (OBS shows the game again) */
export { INTRO_CUT, INTRO_TOTAL };

const L = 48;
const v = (dl: number, extra?: CSSProperties): CSSProperties => ({ "--d": `${dl}s`, ...extra }) as CSSProperties;
const two = (n: number) => String(n).padStart(2, "0");

/** Largest thorn-title size that keeps `text` inside `width` (the title font runs ~0.86 em per letter). */
const fitSize = (text: string, width: number, max: number) => Math.min(max, Math.floor(width / (Math.max(4, [...text].length) * 0.8)));

/** One label / value pair of the info bar (mono violet label over an extended bone value, like the board's side texts). */
function Info({ k, val, delay }: { k: string; val: string; delay: number }) {
  return (
    <div className="mi-a lb-rise flex flex-col" style={v(delay)}>
      <span className="ms-side-k">
        {k} <span className="ms-rule !w-8" />
      </span>
      <span className="ms-xt mt-1 whitespace-nowrap text-[30px] leading-none">{val}</span>
    </div>
  );
}

/**
 * 1920×1080 intro played before a match, in the live scoreboard's look (charcoal stage with red
 * claws, thorned bone titles, mono violet labels, red dry-brush marks, charcoal plates):
 * shot 1 shows the map name with the official overhead map in a board card; the board's paint
 * band wipes to the drop-zone dive onto the overhead map card, today's four maps, the lineup with
 * thorned "TRẬN" and the number on a red brush bar, and a 3 · 2 · 1 "BẮT ĐẦU!" countdown
 * (`IntroShots.tsx`); then a fade-out so OBS shows the game again.
 */
export function MapIntro({ map, date, slot, playKey = 0, sound = true, still = false }: {
  map: TodayMap;
  date?: string;
  slot?: string | null;
  playKey?: number;
  sound?: boolean;
  /** editor thumbnail: no sound, no wipe, no fade-out */
  still?: boolean;
}) {
  const lite = useLiteMode(!still);
  useEffect(() => {
    return sound && !still ? sfxMapIntro() : undefined;
  }, [playKey, sound, still]);
  // the wipe mounts per play so its band runs again on every replay
  const [wipe, setWipe] = useState(false);
  useEffect(() => {
    setWipe(false);
    if (still) return;
    const t = setTimeout(() => setWipe(true), 50);
    return () => clearTimeout(t);
  }, [playKey, still]);

  const chars = map.chars.map(charCover);
  const fit = map.sceneFit ? { backgroundSize: map.sceneFit.size, backgroundPosition: map.sceneFit.pos } : {};
  const bottomSize = fitSize(map.bottom, 1000, 190);
  const no = two(map.no);
  // each match of the day gets its own area photos (reel behind the name, drop-zone area)
  const areas = introAreas(map, `${date ?? ""}|${slot ?? ""}`);

  return (
    <div key={playKey} className={`mi-stage ${lite ? "sb-lite" : ""}`} style={{ width: 1920, height: 1080 }}>
      <div className={still ? "mi-body" : "mi-body mi-fadeout"} style={{ position: "absolute", inset: 0, "--o": `${INTRO_TOTAL - 0.8}s` } as CSSProperties}>
        <IgniteBackdrop />

        {/* shot 1 — map name + overhead map card */}
        <div className="mi-out" style={{ position: "absolute", inset: 0, "--o": `${INTRO_CUT}s` } as CSSProperties}>
          <div className="mi-bg mi-bg-dim" style={{ backgroundImage: `url(${map.scene})`, ...fit }} />
          {areas.reel.map((a, i) => (
            <div key={a.name} className="mi-reel" style={v(0.2 + i * (INTRO_CUT / areas.reel.length), { backgroundImage: `url(${a.zoom})`, animationDuration: `${INTRO_CUT / areas.reel.length + 0.6}s` })} />
          ))}
          <div className="mi-vignette" />
          {areas.reel.length > 0 && (
            <div className="absolute flex gap-3" style={{ left: 80, bottom: 96 }}>
              {areas.reel.map((a, i) => (
                <div key={a.name} className="mi-a lb-rise mi-area-chip" style={v(0.2 + i * (INTRO_CUT / areas.reel.length))}>
                  <img src={a.image} alt="" />
                  <span><i>Khu vực {two(i + 1)}</i>{a.name}</span>
                </div>
              ))}
            </div>
          )}

          <header className="absolute flex items-center justify-between" style={{ left: 56, right: 56, top: 70, height: 150 }}>
            <Side s={{ k: "Map hôm nay", v: map.en, n: "Free Fire · Custom AT" }} align="left" delay={0.2} />
            <div className="mi-a lb-fade" style={v(0.1)}>
              <SpinLogo size={140} />
            </div>
            <Side s={{ k: "Trận", v: no, n: slot ? `Khung ${slot}${date ? ` · ${date}` : ""}` : date || "Custom AT 26" }} align="right" delay={0.2} />
          </header>
          <div className="mi-a lb-grow ms-hair absolute" style={v(0.3, { left: L, right: L, top: 236 })} />

          {/* left: map name */}
          <div className="absolute" style={{ left: 80, top: 300, width: 1040 }}>
            <div className="mi-a lb-from-left ms-head flex items-center gap-3 !text-[22px]" style={v(0.5)}>
              Trận <span className="ms-rule" /> {no} <span className="ms-rule" /> {map.en}
            </div>
            <div className="mi-a cm-slam mt-6" style={v(0.85)}>
              <ThornTitle text={map.top} size={130} thorns={0.8} />
            </div>
            <div className="relative mt-6">
              <Brush kind="bar" width={Math.min(1120, [...map.bottom].length * bottomSize * 0.86 + 120)} height={bottomSize * 0.62} delay={1.75} style={{ left: -50, top: bottomSize * 0.38, zIndex: 0 }} />
              <div className="mi-a cm-slam relative" style={v(1.35)}>
                <ThornTitle text={map.bottom} size={bottomSize} thorns={1} />
              </div>
            </div>
            <div className="mi-a lb-rise mt-12 inline-flex" style={v(2.2)}>
              <div className="mi-tag">
                <b>{map.en}</b> · Trận {no} · Custom AT
              </div>
            </div>
          </div>

          {/* right: official overhead map in a board card, circled + pointed at in red brush */}
          <div className="absolute" style={{ left: 1210, top: 290, width: 620, height: 620 }}>
            <div className="mi-a cm-pop absolute inset-0" style={v(0.45)}>
              <div className="ms-card mi-map-card h-full w-full">
                <img src={map.overview} alt="" className="mi-map-img h-full w-full object-cover" />
                <div className="ms-card-shade" />
                <div className="ms-grain" />
                <div className="ms-card-label !text-[20px]">
                  Map <span className="ms-rule !w-10" /> {no}
                </div>
                <div className="absolute bottom-[18px] left-[18px]">
                  <Brush kind="bar" width={540} height={40} delay={2.0} style={{ left: -30, top: 8, zIndex: 0 }} />
                  <div className="wt-mapname relative !text-[36px]">{`${map.top} ${map.bottom}`}</div>
                </div>
              </div>
            </div>
            <Brush kind="arrow" width={150} rotate={2} delay={2.3} style={{ left: -150, top: -70 }} />
            <BrushX size={56} delay={2.5} style={{ right: -10, top: -40 }} />
          </div>
        </div>

        {/* shot 2 — drop-zone dive onto the overhead map, target lock */}
        <DropZone overview={map.overview} top={map.top} bottom={map.bottom} no={no} area={areas.drop} />

        {/* shot 3 — today's four maps, this match circled */}
        <Rundown maps={TODAY_MAPS} current={map.no} date={date} slot={slot} />

        {/* shot 4 — lineup: characters slam in, thorned "TRẬN" + number on a red brush bar, info bar */}
        <div className="in-shot" style={{ "--in": `${LINEUP.start}s`, "--out": `${LINEUP.out}s` } as CSSProperties}>
        <div className="mi-a lb-fade" style={v(LINEUP.start, { position: "absolute", inset: 0, animationDuration: "0.2s" })}>
          <div className="dr-shake" style={{ "--s1": `${LINEUP.chars[2]}s`, "--s2": `${LINEUP.num}s` } as CSSProperties}>
            <div className="mi-bg mi-bg-pan mi-bg-dim" style={v(LINEUP.start, { backgroundImage: `url(${map.scene})`, ...fit, animationDuration: "6s" })} />
            <div className="mi-vignette" />
            <LineupFx />
            <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: 92, zIndex: 1 }}>
              <div className="mi-a lb-fade ms-head mb-5 flex items-center gap-3 !text-[22px]" style={v(LINEUP.word - 0.2)}>
                <span className="ms-rule" /> Custom AT <span className="ms-rule" /> {map.en} <span className="ms-rule" />
              </div>
              <TranTitle no={no} />
            </div>
            <LineupChars chars={chars} />
            <div className="mi-vignette" style={{ zIndex: 3 }} />
            <div className="absolute left-0 right-0 flex justify-center" style={{ bottom: 92, zIndex: 5 }}>
              <div className="mi-bar mi-a lb-rise" style={v(LINEUP.bar)}>
                <img src={LOGO_URL} alt="" style={{ height: 64 }} />
                <Info k="Custom AT" val="Season 2026" delay={LINEUP.bar + 0.1} />
                <i />
                <Info k="Map" val={`${map.top} ${map.bottom}`} delay={LINEUP.bar + 0.2} />
                {slot && (
                  <>
                    <i />
                    <Info k="Khung giờ" val={slot} delay={LINEUP.bar + 0.3} />
                  </>
                )}
                {date && (
                  <>
                    <i />
                    <Info k="Ngày" val={date} delay={LINEUP.bar + 0.4} />
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        </div>

        {/* shot 5 — 3 · 2 · 1, BẮT ĐẦU! */}
        <Countdown no={no} en={map.en} />

        <div className="ms-grain" />
        <div className="mi-a lb-fade absolute inset-x-[56px] top-[14px] z-10" style={v(0.2)}>
          <MetaRow items={["Custom —", "AT room|Free Fire", `Trận|${no}`, "Custom AT —", "Season|2026", `Map|${map.en}`, "Custom —", "|AT 26"]} />
        </div>
        <div className="mi-a lb-rise absolute inset-x-[56px] bottom-[16px] z-10" style={v(0.4)}>
          <MetaRow tone="red" items={["Trực tiếp —", "YouTube|Custom AT", "TikTok|Custom AT", "Free Fire —", "Custom AT|Season 2026", "|Booyah esports"]} />
        </div>
      </div>
      {wipe ? <SceneWipe logo={LOGO_URL} delay={INTRO_CUT - WIPE_SWAP} /> : null}
    </div>
  );
}
