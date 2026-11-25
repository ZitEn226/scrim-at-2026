import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { WaitingScreen } from "@/components/live/WaitingScreen";
import { countdownEnd, useLiveFeed, useStageScale, useTransparentPage } from "@/lib/live/use-live-feed";
import { waitSeconds } from "@/lib/live/today-maps";
import { preloadSfx, setSfxPrefs } from "@/lib/live/sfx";

export const Route = createFileRoute("/obs-wait/$boardId")({
  head: () => ({
    meta: [
      { title: "OBS — Màn chờ đếm ngược Custom AT" },
      { name: "description", content: "Màn chờ trước trận Custom AT: ô video, đội tham gia, map hôm nay và đồng hồ đếm ngược cho OBS." },
      { property: "og:title", content: "OBS — Màn chờ đếm ngược Custom AT" },
      { property: "og:description", content: "Màn chờ đếm ngược Custom AT cho OBS Browser Source." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ObsWait,
});

function ObsWait() {
  const { boardId } = Route.useParams();
  const { view, missing, meta } = useLiveFeed(boardId);
  const scale = useStageScale();
  useTransparentPage();
  // music on unless the link has ?sound=0; ?vol=0–100 sets its level
  const [sound, setSound] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("sound") === "0") return;
    const vol = Number(q.get("vol"));
    setSfxPrefs(q.has("vol") && Number.isFinite(vol) ? { on: true, volume: Math.max(0, Math.min(100, vol)) / 100 } : { on: true });
    preloadSfx(["wait"]);
    setSound(true);
  }, []);
  // the default countdown starts when the screen appears (OBS refreshes it when the scene becomes active)
  // and again whenever a match is added: 5 min before match 1, 3 min between matches
  const [shownAt, setShownAt] = useState(() => Date.now());
  const played = view?.played ?? 0;
  useEffect(() => setShownAt(Date.now()), [played]);
  // "Phát màn chờ" on the web replays the screen's entrance (and its countdown) without touching OBS
  const waitCmd = meta.showScene === "wait" ? meta.showAt : null;
  useEffect(() => {
    if (waitCmd) setShownAt(Date.now());
  }, [waitCmd]);

  return (
    <div className="fixed inset-0 grid place-items-center overflow-hidden">
      {view && (
        <div style={{ width: 1920 * scale, height: 1080 * scale }}>
          <div className="origin-top-left" style={{ transform: `scale(${scale})` }}>
            <WaitingScreen key={waitCmd ?? "auto"} view={view} endsAt={countdownEnd(meta.countdownEndsAt, shownAt, waitSeconds(played))} video={meta.waitVideo} sound={sound} />
          </div>
        </div>
      )}
      {missing && <div className="absolute inset-0 grid place-items-center font-display text-3xl font-bold uppercase text-primary">Không tìm thấy bảng điểm — hãy tạo lại link OBS</div>}
    </div>
  );
}
