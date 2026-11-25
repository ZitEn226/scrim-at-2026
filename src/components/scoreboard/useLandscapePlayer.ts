import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import landscapeMvp from "@/assets/scoreboard-landscape.png.asset.json";
import landscapeChamp from "@/assets/scoreboard-landscape-champion.png.asset.json";
import { buildLandFx } from "@/lib/landscape/fx";
import { LH, LW, renderLandscape, type LandAssets } from "@/lib/landscape/render";
import { imageSources, loadFonts, loadImage } from "@/lib/scoreboard-render";
import type { ScoreboardData, TemplateKind } from "@/lib/scoreboard-types";

export const LANDSCAPE_URLS: Record<TemplateKind, string> = {
  mvp: landscapeMvp.url,
  top1: landscapeChamp.url,
};

type TemplateAssets = Pick<LandAssets, "base" | "fx">;
const templateCache = new Map<TemplateKind, Promise<TemplateAssets>>();

function loadTemplate(kind: TemplateKind) {
  let p = templateCache.get(kind);
  if (!p) {
    p = (async () => {
      const [base] = await Promise.all([loadImage(LANDSCAPE_URLS[kind]), loadFonts()]);
      const fx = await buildLandFx(base).catch((e) => {
        console.error(e);
        return undefined;
      });
      return { base, fx };
    })();
    p.catch(() => templateCache.delete(kind));
    templateCache.set(kind, p);
  }
  return p;
}

/**
 * Drives a 1920×1080 canvas with the landscape board: loads the template and
 * effect layers, keeps team logos loaded, and runs the animation clock.
 */
export function useLandscapePlayer(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  data: ScoreboardData | null,
  playing: boolean,
) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const assetsRef = useRef<LandAssets | null>(null);
  const images = useRef(new Map<string, HTMLImageElement>());
  const sceneRef = useRef<HTMLCanvasElement | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const startRef = useRef<number | null>(null);
  const template = data?.template ?? "mvp";

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    loadTemplate(template)
      .then((tpl) => {
        if (cancelled) return;
        if (!sceneRef.current) {
          const c = document.createElement("canvas");
          c.width = LW;
          c.height = LH;
          sceneRef.current = c;
        }
        assetsRef.current = { ...tpl, images: images.current, scene: sceneRef.current };
        setError(false);
        setReady(true);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [template]);

  // keep every referenced logo / avatar decoded
  const [imagesVersion, setImagesVersion] = useState(0);
  useEffect(() => {
    if (!data) return;
    const wanted = imageSources(data).filter((s) => !images.current.has(s));
    if (!wanted.length) return;
    let cancelled = false;
    Promise.all(
      wanted.map(async (src) => {
        try {
          images.current.set(src, await loadImage(src));
        } catch {
          /* ignore broken image */
        }
      }),
    ).then(() => !cancelled && setImagesVersion((v) => v + 1));
    return () => {
      cancelled = true;
    };
  }, [data]);

  /** Restart the timeline at `at` seconds (0 = full transition). */
  const restart = useCallback((at = 0) => {
    startRef.current = performance.now() - at * 1000;
  }, []);

  // animation loop
  useEffect(() => {
    if (!ready || !playing) return;
    let raf = 0;
    if (startRef.current === null) startRef.current = performance.now();
    const loop = (now: number) => {
      const ctx = canvasRef.current?.getContext("2d");
      const d = dataRef.current;
      if (ctx && d && assetsRef.current) {
        renderLandscape(ctx, d, assetsRef.current, (now - (startRef.current ?? now)) / 1000);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ready, playing, canvasRef]);

  // static board when paused
  useEffect(() => {
    if (!ready || playing || !data) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && assetsRef.current) renderLandscape(ctx, data, assetsRef.current);
  }, [ready, playing, data, imagesVersion, canvasRef]);

  return { ready, error, assetsRef, restart };
}
