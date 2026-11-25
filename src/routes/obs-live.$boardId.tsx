import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { BOARD_H, BOARD_W, LiveBoard, type Scene } from "@/components/live/LiveBoard";
import { startObsGameFromUrl } from "@/lib/live/obs-control";
import { preloadSfx } from "@/lib/live/sfx";
import type { BoardView } from "@/lib/live-match/board";
import { setSfxPrefs } from "@/lib/live/sfx";
import { getLiveStandingsFn } from "@/lib/live-match/live-standings.functions";

export const Route = createFileRoute("/obs-live/$boardId")({
  head: () => ({
    meta: [
      { title: "OBS — Bảng điểm LIVE Custom AT" },
      { name: "description", content: "Bảng điểm LIVE Custom AT tự cập nhật theo MATCH ID cho OBS Browser Source." },
      { property: "og:title", content: "OBS — Bảng điểm LIVE Custom AT" },
      { property: "og:description", content: "Bảng điểm LIVE Custom AT cho OBS Browser Source." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ObsLiveOverlay,
});

/** how often OBS checks for changes; a "Chuyển cảnh" click on the editor shows up within this time */
const POLL_MS = 1500;

function ObsLiveOverlay() {
  const { boardId } = Route.useParams();
  useEffect(() => startObsGameFromUrl(), []);
  const [view, setView] = useState<BoardView | null>(null);
  const [play, setPlay] = useState<{ key: number; intro: boolean; from?: Scene | undefined }>({ key: 0, intro: true });
  const [missing, setMissing] = useState(false);
  const [scale, setScale] = useState(1);
  // OBS: add ?sound=0 to mute, ?vol=0-100 to set the level (tick "Control audio via OBS" to mix it there);
  // ?lite=1 / ?lite=0 force the smooth mode for PCs without graphics acceleration on or off
  const [sound, setSound] = useState(true);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setSound(q.get("sound") !== "0");
    const vol = Number(q.get("vol"));
    if (q.has("vol") && Number.isFinite(vol)) setSfxPrefs({ on: true, volume: Math.max(0, Math.min(100, vol)) / 100 });
    else if (q.get("sound") !== "0") setSfxPrefs({ on: true });
    // load every clip right away so the first stinger is not skipped while audio downloads
    if (q.get("sound") !== "0") preloadSfx();
  }, []);
  const version = useRef<string | null>(null);
  const replayAt = useRef<string | null | undefined>(undefined);
  const lastMatch = useRef<string | null>(null);

  // OBS composites the page: keep it transparent so the stinger plays over the previous scene.
  useEffect(() => {
    const prev = document.body.style.background;
    document.body.style.background = "transparent";
    document.documentElement.style.background = "transparent";
    return () => {
      document.body.style.background = prev;
    };
  }, []);

  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / BOARD_W, window.innerHeight / BOARD_H));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const res = await getLiveStandingsFn({ data: { id: boardId, since: version.current } });
        if (stop) return;
        if (!res.found) setMissing(true);
        else {
          setMissing(false);
          const first = version.current === null;
          const replayChanged = replayAt.current !== undefined && res.replayAt !== replayAt.current;
          replayAt.current = res.replayAt;
          if (res.data) {
            version.current = res.version;
            setView(res.data);
            // a newly added match replays the whole show; other edits only refresh the rows
            const matchSig = `${res.data.played}:${res.data.match?.matchId ?? ""}`;
            const newMatch = lastMatch.current !== null && matchSig !== lastMatch.current;
            lastMatch.current = matchSig;
            // a fetched match only refreshes the rows; the replay waits for an explicit command
            void newMatch;
            if (first) setPlay((p) => ({ key: p.key + 1, intro: true }));
            else if (!replayChanged) setPlay((p) => ({ ...p, key: p.key + 1, intro: false }));
          }
          if (replayChanged) setPlay((p) => ({ key: p.key + 1, intro: true, from: res.replayScene ?? undefined }));
        }
      } catch (e) {
        console.error(e);
      }
      if (!stop) timer = setTimeout(poll, POLL_MS);
    };
    poll();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [boardId]);

  return (
    <div className="fixed inset-0 grid place-items-center overflow-hidden">
      {view && (
        <div style={{ width: BOARD_W * scale, height: BOARD_H * scale }}>
          <div className="origin-top-left" style={{ transform: `scale(${scale})` }}>
            <LiveBoard view={view} playKey={play.key} intro={play.intro} from={play.from} sound={sound} obs />
          </div>
        </div>
      )}
      {missing && (
        <div className="absolute inset-0 grid place-items-center text-center font-display text-3xl font-bold uppercase text-primary">
          Không tìm thấy bảng điểm — hãy tạo lại link OBS
        </div>
      )}
    </div>
  );
}
