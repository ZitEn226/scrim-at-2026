import { useEffect, useRef, useState } from "react";

import type { BoardView } from "@/lib/live-match/board";
import { getLiveStandingsFn, type ReplayScene } from "@/lib/live-match/live-standings.functions";

import type { ShowScene } from "./show-director";

export interface LiveFeedMeta {
  /** local clock time (ms) the editor's countdown ends, already corrected for this PC's clock; null = none */
  countdownEndsAt: number | null;
  introAt: string | null;
  introMatch: number | null;
  waitVideo: string;
  /** board replay command (time + the scene it starts from) */
  replayAt: string | null;
  replayScene: ReplayScene | null;
  /** last scene the editor switched the all-in-one link to, and when (server time string + local ms) */
  showScene: ShowScene | null;
  showAt: string | null;
  showAtLocal: number | null;
  autoIntro: boolean;
  /** "phát trọn bộ": board → waiting screen → intro → game, all by itself */
  showChain: boolean;
}

const EMPTY_META: LiveFeedMeta = {
  countdownEndsAt: null,
  introAt: null,
  introMatch: null,
  waitVideo: "",
  replayAt: null,
  replayScene: null,
  showScene: null,
  showAt: null,
  showAtLocal: null,
  autoIntro: true,
  showChain: false,
};

/** equal apart from clock-offset jitter (< 1 s) on the local times */
const near = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) < 1000);
const sameMeta = (a: LiveFeedMeta, b: LiveFeedMeta) =>
  (Object.keys(a) as (keyof LiveFeedMeta)[]).every((k) =>
    k === "countdownEndsAt" || k === "showAtLocal" ? near(a[k], b[k]) : a[k] === b[k],
  );

/** Polls an OBS board link (same data as /obs-live) for the waiting screen and the map intro. */
export function useLiveFeed(boardId: string, pollMs = 1500) {
  const [view, setView] = useState<BoardView | null>(null);
  const [missing, setMissing] = useState(false);
  const [meta, setMeta] = useState<LiveFeedMeta>(EMPTY_META);
  const version = useRef<string | null>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const sent = Date.now();
        const res = await getLiveStandingsFn({ data: { id: boardId, since: version.current } });
        if (stop) return;
        if (!res.found) setMissing(true);
        else {
          setMissing(false);
          // server time minus local time, measured mid-request
          const offset = Date.parse(res.now) - (sent + Date.now()) / 2;
          const ends = res.countdownEndsAt ? Date.parse(res.countdownEndsAt) - offset : null;
          const next: LiveFeedMeta = {
            countdownEndsAt: ends,
            introAt: res.introAt,
            introMatch: res.introMatch,
            waitVideo: res.waitVideo,
            replayAt: res.replayAt,
            replayScene: res.replayScene,
            showScene: res.showScene,
            showAt: res.showAt,
            showAtLocal: res.showAt ? Date.parse(res.showAt) - offset : null,
            autoIntro: res.autoIntro,
            showChain: res.showChain,
          };
          // keep the old object when nothing changed (local times drift a little with the measured offset)
          setMeta((m) => (sameMeta(m, next) ? m : next));
          if (res.data) {
            version.current = res.version;
            setView(res.data);
          }
        }
      } catch (e) {
        console.error(e);
      }
      if (!stop) timer = setTimeout(poll, pollMs);
    };
    void poll();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [boardId, pollMs]);

  return { view, missing, meta, ready: view !== null };
}

/** Keeps the page see-through so OBS composites it over the scene below. */
export function useTransparentPage() {
  useEffect(() => {
    const prev = document.body.style.background;
    document.body.style.background = "transparent";
    document.documentElement.style.background = "transparent";
    return () => {
      document.body.style.background = prev;
    };
  }, []);
}

/** Scale that fits a 1920×1080 stage into the window. */
export function useStageScale() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return scale;
}

/**
 * When the waiting screen's countdown ends: the editor's countdown while it is running (or ended
 * under a minute ago), otherwise `fallbackSeconds` from when the screen appeared / the match count changed.
 */
export function countdownEnd(editorEnd: number | null, shownAt: number, fallbackSeconds: number, now = Date.now()) {
  if (editorEnd !== null && editorEnd > now - 60_000) return editorEnd;
  return shownAt + fallbackSeconds * 1000;
}
