import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

import type { BoardView } from "@/lib/live-match/board";
import { LIVE_ROWS } from "@/lib/live-match/standings";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";
import { useLiteMode } from "@/lib/live/perf";
import { sfxWaitLevel, sfxWaitMusic } from "@/lib/live/sfx";
import { nextWaitVideo, parseWaitVideos, waitMusicLevel, youtubeId } from "@/lib/live/wait-video";
import { waitPageAt, waitPages, type WaitPage } from "@/lib/live/wait-pages";
import { useWaitPosters } from "@/lib/live/use-wait-posters";
import { PROMO_KINDS, type Promo } from "@/lib/promo/promo";
import { TODAY_MAPS, clock, mapName, nextMatchNo } from "@/lib/live/today-maps";

import { Logo, SpinLogo, d } from "./board-parts";
import { ComicTable, Side, type SideText } from "./ClassicBoard";
import { OddsPage, PlayerDuelPage, TeamDuelPage } from "./WaitInsights";
import { BooyahMark, Brush, BrushX, IgniteBackdrop, MetaRow, ScoreboardTitle, ThornTitle } from "./ignite";

type Vars = CSSProperties & Record<`--${string}`, string>;
const pad = (n: number) => String(n).padStart(2, "0");

/** Same grid as the live board: 48 px margins, wordmark header, date / time-slot row, main area from y 296. */
const L = 48;
const SB_H = 200;
const SB_W = Math.round((SB_H * 1906) / 618);
const MAIN_Y = 296;
/** left column: video box (16:9) over the countdown plate */
const LEFT_W = 760;
const VID = { x: L, y: MAIN_Y, w: LEFT_W, h: Math.round((LEFT_W * 9) / 16) };
const CLOCK_Y = VID.y + VID.h + 16;
const CLOCK_H = 987 - CLOCK_Y;
/** right column: today's 4 maps strip, then the 15-team table */
const RIGHT_X = L + LEFT_W + 24;
const RIGHT_W = 1920 - L - RIGHT_X;
const STRIP_H = 108;
const TABLE_Y = MAIN_Y + STRIP_H + 14;
const ROW_H = 36;
/** the box the team table fills (heading + 15 rows); the MVP and poster pages slide into the same box */
const AREA_H = 34 + 7 + LIVE_ROWS * ROW_H;

export { youtubeId };

/** even-odd clip path: the whole stage minus the video box (an OBS video source below shows through) */
const HOLE = `path(evenodd, "M0 0H1920V1080H0Z M${VID.x} ${VID.y}H${VID.x + VID.w}V${VID.y + VID.h}H${VID.x}Z")`;

/** Direct video file with its sound on (OBS allows autoplay with sound; a normal browser may only allow it muted). */
function FileVideo({ url, sound, loop, onEnd }: { url: string; sound: boolean; loop: boolean; onEnd: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.volume = 1;
    v.muted = !sound;
    if (!sound) return;
    void v.play().catch(() => {
      v.muted = true;
      void v.play().catch(() => {});
    });
  }, [url, sound]);
  // a broken file is skipped after a moment (a short pause so a list of broken files never spins)
  const onError = () => setTimeout(onEnd, 2000);
  return <video ref={ref} src={url} autoPlay muted loop={loop} playsInline onEnded={onEnd} onError={onError} />;
}

/**
 * YouTube embed that tells us when the video ends (IFrame API messages, no script needed), so the
 * playlist moves on; a video that cannot be embedded is skipped the same way.
 */
function YouTubeVideo({ id, sound, loop, onEnd }: { id: string; sound: boolean; loop: boolean; onEnd: () => void }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  useEffect(() => {
    if (loop) return;
    let heard = false;
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      onEnd();
    };
    const onMsg = (e: MessageEvent) => {
      if (!ref.current || e.source !== ref.current.contentWindow) return;
      let msg: { event?: string; info?: unknown } | null = null;
      try {
        msg = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      heard = true;
      const info = msg?.info as { playerState?: number } | number | undefined;
      const state = msg?.event === "onStateChange" ? info : msg?.event === "infoDelivery" && typeof info === "object" ? info?.playerState : undefined;
      if (state === 0 || msg?.event === "onError") end();
    };
    window.addEventListener("message", onMsg);
    // the player only reports once we say we are listening; repeat until it answers
    let tries = 0;
    const hello = setInterval(() => {
      if (heard || ++tries > 30) {
        clearInterval(hello);
        return;
      }
      const w = ref.current?.contentWindow;
      w?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
      w?.postMessage(JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"], id: 1, channel: "widget" }), "*");
    }, 700);
    return () => {
      window.removeEventListener("message", onMsg);
      clearInterval(hello);
    };
  }, [loop, onEnd]);
  const q = new URLSearchParams({ autoplay: "1", mute: sound ? "0" : "1", controls: "0", modestbranding: "1", rel: "0", playsinline: "1", enablejsapi: "1", iv_load_policy: "3", cc_load_policy: "0" });
  if (origin) q.set("origin", origin);
  if (loop) {
    q.set("loop", "1");
    q.set("playlist", id);
  }
  return <iframe ref={ref} title="Video màn chờ" src={`https://www.youtube.com/embed/${id}?${q}`} allow="autoplay; encrypted-media" />;
}

/** The video box plays the playlist one after another and starts over; one video just loops. */
function VideoBox({ video, preview, sound }: { video: string; preview: boolean; sound: boolean }) {
  const urls = parseWaitVideos(video).map((v) => v.url);
  const [cur, setCur] = useState({ url: urls[0] ?? "", n: 0 });
  // keep playing the same video when the editor adds or reorders others; a removed one hands over to the first
  const url = urls.includes(cur.url) ? cur.url : (urls[0] ?? "");
  const urlsRef = useRef(urls);
  urlsRef.current = urls;
  const next = useCallback(
    () =>
      setCur((c) => {
        const u = urlsRef.current;
        return { url: nextWaitVideo(u, u.includes(c.url) ? c.url : (u[0] ?? "")), n: c.n + 1 };
      }),
    [],
  );
  const loop = urls.length <= 1;
  const yt = url ? youtubeId(url) : null;
  const key = `${cur.n}:${url}`;
  return (
    <div className="wt-video lb-a lb-fade" style={{ left: VID.x, top: VID.y, width: VID.w, height: VID.h, ...d(0.1) }}>
      {yt ? (
        <YouTubeVideo key={key} id={yt} sound={sound} loop={loop} onEnd={next} />
      ) : url ? (
        <FileVideo key={key} url={url} sound={sound} loop={loop} onEnd={next} />
      ) : preview ? (
        <div className="wt-video-hint">Ô video — nguồn OBS hiện ở đây</div>
      ) : null}
      <div className="ms-card-label z-10">
        Video <span className="ms-rule !w-10" /> {urls.length > 1 ? `${urls.indexOf(url) + 1} / ${urls.length}` : "Custom AT"}
      </div>
    </div>
  );
}

/** Today's 4 maps in one strip, like the board's match cards: played = bright with its BOOYAH team, next = glowing. */
function MapStrip({ view }: { view: BoardView }) {
  const next = nextMatchNo(view.played);
  return (
    <div className="grid grid-cols-4 gap-3" style={{ height: STRIP_H }}>
      {TODAY_MAPS.map((m, i) => {
        const w = m.no <= view.played ? view.winners[i] : undefined;
        const isNext = m.no === next;
        return (
          <div key={m.no} className="lb-a cm-pop" style={d(0.35 + i * 0.08)}>
            <div className={`ms-card h-full ${w?.key ? "ms-card-played" : isNext ? "ms-card-next" : "ms-card-empty"}`}>
              <div className="relative h-[66px] overflow-hidden">
                <img src={m.scene} alt={mapName(m)} className="h-full w-full object-cover" />
                <div className="ms-card-shade" />
                <div className="ms-grain" />
                <div className="ms-card-label">
                  Trận <span className="ms-rule !w-8" /> {String(m.no).padStart(2, "0")}
                </div>
                {isNext ? <span className="ms-next-flash" aria-hidden="true" /> : null}
              </div>
              <div className="flex h-[42px] items-center gap-2 px-3">
                {w?.key ? (
                  <>
                    <Logo src={view.logos[w.key]} name={w.name} size={24} />
                    <BooyahMark width={70} className="shrink-0" />
                    <span className="ms-name min-w-0 truncate !text-[16px]">{w.name}</span>
                  </>
                ) : (
                  <span className={`min-w-0 truncate ${isNext ? "ms-next-text !text-[16px]" : "ms-name !text-[16px] opacity-60"}`}>{mapName(m)}</span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The room's 15 teams (A→Z before match 1, overall standings after), in the live board's table. */
function TeamsTable({ view }: { view: BoardView }) {
  const ranked = view.played > 0;
  const lw = RIGHT_W + 80;
  if (ranked) {
    const rows = Array.from({ length: LIVE_ROWS }, (_, i) => {
      const r = view.rows[i];
      return r
        ? { rank: i + 1, name: r.name, logo: view.logos[r.key], cells: [{ value: r.booyah }, { value: r.kills }, { value: r.points, hl: true }] }
        : null;
    });
    return (
      <ComicTable
        cols="grid-cols-[84px_1fr_120px_120px_140px]"
        heads={[{ text: "Booyah" }, { text: "Kill" }, { text: "Points", hl: true }]}
        rows={rows}
        rowStart={0.5}
        rowH={ROW_H}
        leadWidth={lw}
      />
    );
  }
  const rows = Array.from({ length: LIVE_ROWS }, (_, i) => {
    const t = view.teams[i];
    return t ? { rank: i + 1, name: t.name, logo: view.logos[t.key], cells: [] } : null;
  });
  return <ComicTable cols="grid-cols-[84px_1fr]" heads={[]} rows={rows} rowStart={0.5} rowH={ROW_H} rankHead="No." lead={false} />;
}

const MVP_COLS = "grid-cols-[84px_1fr_120px_150px_120px]";
const MVP_ROW_H = 106;

/** Top 5 players of the latest match (whole lobby), on the same rows as the team table. */
function MvpTop5({ view }: { view: BoardView }) {
  const m = view.match;
  if (!m) return null;
  return (
    <div className="flex flex-col">
      <div className={`lb-a lb-fade ms-head grid ${MVP_COLS} h-[34px] items-center gap-2`} style={d(0.15)}>
        <span className="text-center">Top</span>
        <span className="flex items-center gap-2 pl-3">
          MVP trận {pad(m.no)} <span className="ms-rule" /> Toàn sảnh
        </span>
        <span className="text-center text-brush">Kill</span>
        <span className="text-center">Damage</span>
        <span className="text-center">Assist</span>
      </div>
      <div className="lb-a lb-grow ms-hair mb-1.5" style={d(0.15)} />
      {m.top.map((p, i) => {
        const delay = 0.25 + i * 0.08;
        const lead = i === 0;
        const logo = view.logos[p.teamKey];
        return (
          <div
            key={i}
            className={`lb-a cm-row-in ms-row wt-mvp-row grid ${MVP_COLS} gap-2 ${lead ? "ms-row-lead" : ""}`}
            style={{ ...d(delay), "--i": String(i), height: MVP_ROW_H } as Vars}
          >
            {lead ? <Brush kind="bar" width={RIGHT_W + 80} height={MVP_ROW_H + 18} delay={delay + 0.3} style={{ left: -40, top: -9, zIndex: -1 }} /> : null}
            <div className="ms-rank ms-rank-top wt-mvp-rank">{pad(i + 1)}</div>
            <div className="flex min-w-0 items-center gap-4 px-3">
              {p.photo ? (
                <div className="wt-mvp-photo">
                  <img src={p.photo} alt={p.player} />
                </div>
              ) : (
                <Logo src={logo} name={p.team} size={76} />
              )}
              <div className="min-w-0 flex-1">
                <div className="ms-name wt-mvp-name truncate">{p.player}</div>
                <div className="wt-mvp-team mt-1.5 flex min-w-0 items-center gap-2">
                  <Logo src={logo} name={p.team} size={24} />
                  <span className="truncate">{p.team}</span>
                </div>
              </div>
            </div>
            <div className="ms-num ms-num-hl wt-mvp-num">{p.kills}</div>
            <div className="ms-num wt-mvp-num">{p.damage.toLocaleString("vi-VN")}</div>
            <div className="ms-num wt-mvp-num">{p.assists}</div>
          </div>
        );
      })}
    </div>
  );
}

function shortLink(url: string) {
  try {
    const u = new URL(url);
    return (u.host + u.pathname).replace(/\/$/, "");
  } catch {
    return url;
  }
}

/** An advertising poster (a switched-on promotion) in the board's panel style. */
function PosterPage({ promo }: { promo: Promo }) {
  return (
    <div className="lb-a cm-pop ms-panel" style={{ ...d(0.1), height: AREA_H }}>
      <div className="ms-grain" />
      <BrushX size={30} delay={0.7} style={{ right: 22, top: 18 }} />
      <div className="relative z-10 flex h-full gap-7 p-6">
        <div className="wt-promo-poster">
          <img className="wt-promo-blur" src={promo.poster!} alt="" aria-hidden="true" />
          <img className="wt-promo-img" src={promo.poster!} alt={promo.title} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col py-1">
          <div className="ms-head flex items-center gap-2">
            {PROMO_KINDS[promo.kind]} <span className="ms-rule" /> Custom AT
          </div>
          <div className="lb-a cm-slam relative mt-5" style={d(0.3)}>
            <div className="wt-promo-title">{promo.title}</div>
          </div>
          <div className="lb-a lb-grow ms-hair my-5" style={d(0.4)} />
          {promo.info ? (
            <p className="lb-a lb-fade wt-promo-info" style={d(0.5)}>
              {promo.info}
            </p>
          ) : null}
          {promo.formUrl ? (
            <div className="wt-promo-cta lb-a lb-from-right relative mt-auto flex min-w-0 items-center gap-4 pt-4" style={d(0.6)}>
              <Brush kind="bar" width={560} height={58} delay={0.9} style={{ left: -26, bottom: -6, zIndex: -1 }} />
              <span className="ms-side-k shrink-0">
                Đăng ký <span className="ms-rule" />
              </span>
              <span className="wt-promo-link truncate">{shortLink(promo.formUrl)}</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * The right-hand box under today's maps: the team table, then (after a match with data) the top 5
 * MVP of that match, then each switched-on poster, sliding one into the next in the same place.
 */
function WaitCarousel({ view, posters, elapsed }: { view: BoardView; posters: Promo[]; elapsed: number }) {
  const pages = waitPages({
    played: view.played,
    topPlayers: view.match?.top.length ?? 0,
    posters: posters.length,
    duel: !!view.match?.duel,
    teams: !!view.teamDuel,
    odds: view.odds.length >= 2,
  });
  const at = waitPageAt(pages, elapsed);
  const [prev, setPrev] = useState<{ key: number; page: WaitPage } | null>(null);
  const last = useRef({ key: at.key, page: at.page });
  useEffect(() => {
    if (last.current.key === at.key) return;
    const old = last.current;
    last.current = { key: at.key, page: at.page };
    setPrev(old);
    const t = setTimeout(() => setPrev((p) => (p === old ? null : p)), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at.key]);

  const render = (page: WaitPage) => {
    if (page.kind === "mvp" && view.match?.top.length) return <MvpTop5 view={view} />;
    if (page.kind === "duel" && view.match?.duel) return <PlayerDuelPage view={view} width={RIGHT_W} height={AREA_H} />;
    if (page.kind === "teams" && view.teamDuel) return <TeamDuelPage view={view} width={RIGHT_W} height={AREA_H} />;
    if (page.kind === "odds" && view.odds.length) return <OddsPage view={view} width={RIGHT_W} height={AREA_H} />;
    if (page.kind === "poster" && posters[page.index]) return <PosterPage promo={posters[page.index]!} />;
    return <TeamsTable view={view} />;
  };
  const layers = [...(prev && prev.key !== at.key ? [{ ...prev, out: true }] : []), { key: at.key, page: at.page, out: false }];

  return (
    <section className="absolute" style={{ left: RIGHT_X, top: TABLE_Y, width: RIGHT_W, height: AREA_H }}>
      {layers.map((l) => (
        <div key={l.key} className={`wt-page ${l.out ? "wt-page-out" : l.key > 0 ? "wt-page-in" : ""}`}>
          {render(l.page)}
          {!l.out && l.key > 0 ? <span className="wt-page-sweep" aria-hidden="true" /> : null}
        </div>
      ))}
      {pages.length > 1 ? (
        <div className="wt-page-bar" aria-hidden="true">
          <span key={at.key} style={{ animationDuration: `${at.length}s`, animationDelay: `-${(at.length - at.left).toFixed(2)}s` }} />
        </div>
      ) : null}
    </section>
  );
}

/**
 * 1920×1080 waiting screen shown before match 1 (5 min) and between matches (3 min), built on the
 * live board's grid and kit: wordmark header, date / time-slot row, a video box (see-through for an
 * OBS video source, or a YouTube / video link) over the countdown plate, and on the right today's
 * 4 maps above the table of all 15 teams of the room.
 */
export function WaitingScreen({ view, endsAt, video = "", preview = false, sound = false }: {
  view: BoardView;
  /** local clock time (ms) the countdown reaches 0 */
  endsAt: number;
  video?: string;
  preview?: boolean;
  /** loop the electro waiting music while the screen is shown, and play the video's own sound */
  sound?: boolean;
}) {
  const lite = useLiteMode(true);
  const musicLevel = waitMusicLevel(video);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => (sound ? sfxWaitMusic(musicLevel) : undefined), [sound]);
  // a video in the box takes the foreground: the music drops to a quiet bed under it
  useEffect(() => sfxWaitLevel(musicLevel), [musicLevel]);
  const posters = useWaitPosters();
  const [openedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const left = (endsAt - now) / 1000;
  const next = nextMatchNo(view.played);
  const nextMap = next ? TODAY_MAPS[next - 1]! : null;
  const LIVE_TIME_SLOTS = useSlotCodes();
  const slot = LIVE_TIME_SLOTS.indexOf(view.timeSlot ?? "");
  const count = Math.min(LIVE_ROWS, view.played > 0 ? view.rows.length : view.teams.length);

  const sideL: SideText = { k: "Màn chờ", v: next ? `TRẬN ${String(next).padStart(2, "0")}` : "KẾT THÚC", n: nextMap ? mapName(nextMap) : "Custom AT · 2026" };
  const sideR: SideText = { k: "Free Fire", v: `${count} / ${LIVE_ROWS} ĐỘI`, n: view.played > 0 ? `Sau trận ${view.played} · Tổng điểm` : "Đội tham gia · A → Z" };

  return (
    <div className={`wt-stage ${lite ? "sb-lite" : ""}`} style={{ width: 1920, height: 1080 }}>
      <div className="absolute inset-0" style={{ clipPath: HOLE, WebkitClipPath: HOLE } as CSSProperties}>
        <IgniteBackdrop />
      </div>
      <VideoBox video={video} preview={preview} sound={sound} />

      <div className="lb-a lb-fade absolute inset-x-[56px] top-[14px]" style={d(0)}>
        <MetaRow items={["Custom —", "AT room|Free Fire", "Màn chờ|Countdown", "Custom AT —", "Season|2026", "Booyah|Esports", "Custom —", "|AT 26"]} />
      </div>

      <header className="absolute inset-x-[56px] top-[58px] flex h-[150px] items-center justify-between">
        <Side s={sideL} align="left" delay={0.1} />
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
                Free Fire <span className="ms-rule !w-10" /> Màn chờ
              </span>
            </div>
          </div>
        </div>
        <Side s={sideR} align="right" delay={0.1} />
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

      {/* countdown plate under the video */}
      <section className="lb-a cm-pop ms-panel absolute" style={{ left: L, top: CLOCK_Y, width: LEFT_W, height: CLOCK_H, ...d(0.3) }}>
        <div className="ms-grain" />
        <BrushX size={32} delay={1.1} style={{ right: 24, top: 18 }} />
        <div className="relative z-10 flex h-full flex-col px-[26px] pb-[18px] pt-[16px]">
          <div className="ms-head flex items-center gap-2">
            {next ? (left > 0 ? "Bắt đầu sau" : "Đang vào trận") : "Hẹn gặp lại"} <span className="ms-rule" /> {nextMap ? `${nextMap.en} · Trận ${String(next).padStart(2, "0")}` : "Custom AT"}
          </div>
          <div className="lb-a cm-slam mt-3" style={d(0.45)}>
            <ThornTitle text={next ? (left > 0 ? `TRẬN ${pad(next)} SẮP BẮT ĐẦU` : `TRẬN ${pad(next)} BẮT ĐẦU!`) : "CẢM ƠN ĐÃ THEO DÕI"} size={40} />
          </div>
          <div className="mt-auto flex items-end justify-between gap-4">
            <div className="lb-a cm-slam relative" style={d(0.55)}>
              <Brush kind="bar" width={520} height={58} delay={0.95} style={{ left: -30, bottom: -4, zIndex: -1 }} />
              <div className={`wt-clock relative ${next && left <= 0 ? "wt-clock-end" : ""}`}>{next ? (left > 0 ? clock(left) : "LIVE") : "GG"}</div>
            </div>
            {/* long map names wrap onto two lines inside the plate instead of running past its edge */}
            <div className="lb-a lb-from-right min-w-0 max-w-[230px] shrink pb-1 text-right" style={d(0.6)}>
              <div className="ms-head !text-[15px]">Map</div>
              <div className="wt-mapname mt-1 !whitespace-normal !text-[24px] !leading-[1.08]">{nextMap ? mapName(nextMap) : "—"}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="absolute" style={{ left: RIGHT_X, top: MAIN_Y, width: RIGHT_W }}>
        <MapStrip view={view} />
      </section>
      <WaitCarousel view={view} posters={posters} elapsed={(now - openedAt) / 1000} />

      <div className="lb-a lb-rise absolute inset-x-[56px] bottom-[16px]" style={d(0.6)}>
        <MetaRow tone="red" items={["Trực tiếp —", "YouTube|Custom AT", "TikTok|Custom AT", "Free Fire —", "Custom AT|Season 2026", "|Booyah esports"]} />
      </div>
    </div>
  );
}
