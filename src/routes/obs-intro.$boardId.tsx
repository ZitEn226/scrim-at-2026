import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { MapIntro } from "@/components/live/MapIntro";
import { preloadSfx, setSfxPrefs } from "@/lib/live/sfx";
import { mapOf, nextMatchNo } from "@/lib/live/today-maps";
import { useLiveFeed, useStageScale, useTransparentPage } from "@/lib/live/use-live-feed";

export const Route = createFileRoute("/obs-intro/$boardId")({
  head: () => ({
    meta: [
      { title: "OBS — Intro map trước trận Custom AT" },
      { name: "description", content: "Intro map trước mỗi trận Custom AT (Đảo Quân Sự, Thiên Đường, Sa Mạc, Thế Kỷ) cho OBS." },
      { property: "og:title", content: "OBS — Intro map trước trận Custom AT" },
      { property: "og:description", content: "Intro map trước trận Custom AT cho OBS Browser Source." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ObsIntro,
});

/**
 * Plays the intro of the next match when the page opens (OBS: "Refresh browser when scene becomes
 * active") and again whenever the editor presses "Phát intro". `?tran=1..4` pins a match.
 */
function ObsIntro() {
  const { boardId } = Route.useParams();
  const { view, missing, meta } = useLiveFeed(boardId);
  const scale = useStageScale();
  useTransparentPage();
  const [pinned, setPinned] = useState<number | null>(null);
  const [sound, setSound] = useState(true);
  const [play, setPlay] = useState<{ key: number; match: number | null }>({ key: 0, match: null });
  const lastIntro = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = Number(q.get("tran"));
    if (t >= 1 && t <= 4) setPinned(t);
    setSound(q.get("sound") !== "0");
    const vol = Number(q.get("vol"));
    if (q.has("vol") && Number.isFinite(vol)) setSfxPrefs({ on: true, volume: Math.max(0, Math.min(100, vol)) / 100 });
    else if (q.get("sound") !== "0") setSfxPrefs({ on: true });
    if (q.get("sound") !== "0") preloadSfx(["intro", "slam", "wait"]);
  }, []);

  useEffect(() => {
    if (!view) return;
    if (lastIntro.current === undefined) {
      lastIntro.current = meta.introAt;
      return;
    }
    if (meta.introAt !== lastIntro.current) {
      lastIntro.current = meta.introAt;
      if (meta.introAt) setPlay((p) => ({ key: p.key + 1, match: meta.introMatch }));
    }
  }, [view, meta.introAt, meta.introMatch]);

  if (!view) return missing ? <div className="fixed inset-0 grid place-items-center font-display text-3xl font-bold uppercase text-primary">Không tìm thấy bảng điểm — hãy tạo lại link OBS</div> : null;
  const no = play.match ?? pinned ?? nextMatchNo(view.played) ?? 4;
  return (
    <div className="fixed inset-0 grid place-items-center overflow-hidden">
      <div style={{ width: 1920 * scale, height: 1080 * scale }}>
        <div className="origin-top-left" style={{ transform: `scale(${scale})` }}>
          <MapIntro map={mapOf(no)} date={view.date} slot={view.timeSlot} playKey={play.key} sound={sound} />
        </div>
      </div>
    </div>
  );
}
