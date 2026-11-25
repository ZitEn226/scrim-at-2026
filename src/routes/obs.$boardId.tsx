import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { useLandscapePlayer } from "@/components/scoreboard/useLandscapePlayer";
import { L_UPDATE_REPLAY, LH, LW } from "@/lib/landscape/render";
import { getLiveBoardFn } from "@/lib/live/live.functions";
import { toScoreboardData } from "@/lib/live/schema";
import type { ScoreboardData } from "@/lib/scoreboard-types";

export const Route = createFileRoute("/obs/$boardId")({
  head: () => ({
    meta: [
      { title: "OBS Overlay — Scoreboard Custom AT" },
      { name: "description", content: "Bảng điểm Custom AT trực tiếp cho OBS Browser Source." },
      { property: "og:title", content: "OBS Overlay — Scoreboard Custom AT" },
      { property: "og:description", content: "Bảng điểm Custom AT trực tiếp cho OBS Browser Source." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ObsOverlay,
});

const POLL_MS = 2500;

function ObsOverlay() {
  const { boardId } = Route.useParams();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<ScoreboardData | null>(null);
  const [missing, setMissing] = useState(false);
  const { ready, restart } = useLandscapePlayer(canvasRef, data, true);
  const version = useRef<string | null>(null);
  const replayAt = useRef<string | null | undefined>(undefined);
  const readyRef = useRef(ready);
  readyRef.current = ready;

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const res = await getLiveBoardFn({ data: { id: boardId, since: version.current } });
        if (stop) return;
        if (!res.found) {
          setMissing(true);
        } else {
          setMissing(false);
          const first = version.current === null;
          const replayChanged = replayAt.current !== undefined && res.replayAt !== replayAt.current;
          replayAt.current = res.replayAt;
          if (res.data) {
            version.current = res.version;
            setData(toScoreboardData(res.data));
            if (first) restart(0);
            else if (!replayChanged) restart(L_UPDATE_REPLAY);
          }
          if (replayChanged) restart(0);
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
  }, [boardId, restart]);

  // start the transition only once the poster is ready, so OBS never shows half of it
  useEffect(() => {
    if (ready) restart(0);
  }, [ready, restart]);

  return (
    <div className="fixed inset-0 grid place-items-center overflow-hidden bg-background">
      <canvas
        ref={canvasRef}
        width={LW}
        height={LH}
        className="block max-h-full max-w-full"
        style={{ aspectRatio: `${LW} / ${LH}`, width: "100%", height: "auto" }}
        aria-label="Bảng điểm trực tiếp"
      />
      {missing && (
        <div className="absolute inset-0 grid place-items-center text-center font-display text-3xl font-bold uppercase text-primary">
          Không tìm thấy bảng điểm — hãy tạo lại link OBS
        </div>
      )}
    </div>
  );
}
