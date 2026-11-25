import { LH, LW, renderLandscape, type LandAssets } from "./render";
import type { ScoreboardData } from "@/lib/scoreboard-types";

const MIME_CANDIDATES = [
  "video/mp4;codecs=avc1.640028",
  "video/mp4;codecs=avc1",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
];

export function pickVideoMime() {
  if (typeof MediaRecorder === "undefined") return null;
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? null;
}

/**
 * Records the board in real time (transition + one loop) from an offscreen canvas.
 * The tab must stay visible while recording, otherwise the browser throttles frames.
 */
export async function recordLandscapeVideo(
  data: ScoreboardData,
  assets: LandAssets,
  opts: { width: number; seconds: number; onProgress?: (p: number) => void },
): Promise<{ blob: Blob; ext: string }> {
  const mime = pickVideoMime();
  if (!mime) throw new Error("Trình duyệt không hỗ trợ quay video.");
  const w = opts.width;
  const h = Math.round((w * LH) / LW);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: w >= 1900 ? 14_000_000 : 9_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const done = new Promise<void>((resolve) => {
    rec.onstop = () => resolve();
  });
  const draw = (t: number) => {
    ctx.save();
    ctx.scale(w / LW, h / LH);
    renderLandscape(ctx, data, assets, t);
    ctx.restore();
  };
  draw(0);
  rec.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const loop = (now: number) => {
      const t = (now - start) / 1000;
      if (t >= opts.seconds) {
        resolve();
        return;
      }
      draw(t);
      opts.onProgress?.(t / opts.seconds);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  rec.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  await done;
  const type = mime.split(";")[0] ?? "video/webm";
  return { blob: new Blob(chunks, { type }), ext: type.includes("mp4") ? "mp4" : "webm" };
}
