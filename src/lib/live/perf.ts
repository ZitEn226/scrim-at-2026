import { useEffect, useState } from "react";

/**
 * "Lite" rendering for the live board on machines that draw the page without the GPU
 * (OBS Browser Source with hardware acceleration off, Windows/Mac PCs on basic display drivers,
 * Remote Desktop…). There, animated blur/drop-shadow filters and blend modes are repainted by the
 * CPU every frame and the motion freezes. Lite keeps every movement but drops those costly effects.
 *
 * `?lite=1` forces it, `?lite=0` turns it off; otherwise it switches on by itself when WebGL reports a
 * software renderer or the page measurably runs below ~40 fps.
 */
const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen/i;
const KEY = "custom-at-lite";

export function softwareRenderer(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl") ?? c.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) return true;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return SOFTWARE_GPU.test(name);
  } catch {
    return false;
  }
}

/** Frames per second measured over `ms` with requestAnimationFrame. */
export function measureFps(ms = 2000): Promise<number> {
  return new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    const tick = (t: number) => {
      frames++;
      if (t - start >= ms) resolve((frames * 1000) / (t - start));
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Pure decision used by the hook (and tests): forced value first, then the measured signals. */
export function decideLite(forced: string | null, software: boolean, fps: number | null): boolean {
  if (forced === "1" || forced === "true") return true;
  if (forced === "0" || forced === "false") return false;
  return software || (fps !== null && fps < 40);
}

export function useLiteMode(enabled = true): boolean {
  const [lite, setLite] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const forced = new URLSearchParams(window.location.search).get("lite");
    let remembered = false;
    try { remembered = sessionStorage.getItem(KEY) === "1"; } catch {}
    const soft = softwareRenderer();
    const first = decideLite(forced, soft, null) || (forced === null && remembered);
    setLite(first);
    if (first || forced !== null) return;
    let stop = false;
    // measure once the stinger has started, while the heaviest part of the show is on screen
    const t = setTimeout(() => {
      void measureFps(2000).then((fps) => {
        if (stop || !decideLite(null, false, fps)) return;
        setLite(true);
        try { sessionStorage.setItem(KEY, "1"); } catch {}
      });
    }, 600);
    return () => { stop = true; clearTimeout(t); };
  }, [enabled]);
  return lite;
}
