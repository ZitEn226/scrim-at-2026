import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Film, Loader2, Pause, Play, Share2 } from "lucide-react";
import { toast } from "sonner";

import templateMvp from "@/assets/scoreboard-template.png.asset.json";
import templateTop1 from "@/assets/scoreboard-template-top1.png.asset.json";
import { Button } from "@/components/ui/button";
import { canShareFiles, downloadBlob, shareOrDownload } from "@/lib/download";
import {
  ANIM_LOOP,
  TPL_H,
  TPL_W,
  buildFx,
  imageSources,
  loadFonts,
  loadImage,
  renderScoreboard,
  type RenderAssets,
} from "@/lib/scoreboard-render";
import type { ScoreboardData, TemplateKind } from "@/lib/scoreboard-types";

export const TEMPLATE_URLS: Record<TemplateKind, string> = {
  mvp: templateMvp.url,
  top1: templateTop1.url,
};

type TemplateAssets = Pick<RenderAssets, "base" | "fx">;
import { cn } from "@/lib/utils";

const GIF_SIZES = [
  { label: "Nhẹ", width: 640, hint: "gửi nhanh" },
  { label: "Chuẩn", width: 860, hint: "khuyên dùng" },
  { label: "HD", width: 1121, hint: "nét nhất" },
] as const;

function fileStamp(data: ScoreboardData) {
  const d = data.date.replace(/[^\d]+/g, "-").replace(/^-|-$/g, "") || "scoreboard";
  return `scoreboard-${d}${data.timeSlot ? `-${data.timeSlot}` : ""}${data.template === "top1" ? "-top1" : ""}`;
}

export function ScoreboardPreview({ data }: { data: ScoreboardData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const assetsRef = useRef<RenderAssets | null>(null);
  const imagesRef = useRef(new Map<string, HTMLImageElement>());
  const templatesRef = useRef(new Map<TemplateKind, TemplateAssets>());
  const [ready, setReady] = useState(false);
  const template = data.template;
  const [playing, setPlaying] = useState(false);
  const [gifSize, setGifSize] = useState<number>(860);
  const [gifProgress, setGifProgress] = useState<number | null>(null);
  const [gif, setGif] = useState<{ url: string; blob: Blob; size: number } | null>(null);
  const [shareable, setShareable] = useState(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => setShareable(canShareFiles()), []);

  // load the chosen template (+ fonts, effect layers); each template is cached after first use
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let tpl = templatesRef.current.get(template);
        if (!tpl) {
          setReady(false);
          const [base] = await Promise.all([loadImage(TEMPLATE_URLS[template]), loadFonts()]);
          const fx = await buildFx(base).catch(() => undefined);
          tpl = { base, fx };
          templatesRef.current.set(template, tpl);
        }
        if (cancelled) return;
        assetsRef.current = { ...tpl, images: imagesRef.current };
        setReady(true);
      } catch {
        if (!cancelled) toast.error("Không tải được mẫu bảng điểm.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [template]);

  const ensureImages = useCallback(async (d: ScoreboardData) => {
    const assets = assetsRef.current;
    if (!assets) return;
    const wanted = imageSources(d);
    await Promise.all(
      wanted
        .filter((src) => !assets.images.has(src))
        .map(async (src) => {
          try {
            assets.images.set(src, await loadImage(src));
          } catch {
            /* ignore broken image */
          }
        }),
    );
  }, []);

  // static render on change
  useEffect(() => {
    if (!ready || playing) return;
    let cancelled = false;
    (async () => {
      await ensureImages(data);
      const ctx = canvasRef.current?.getContext("2d");
      if (cancelled || !ctx || !assetsRef.current) return;
      renderScoreboard(ctx, data, assetsRef.current);
    })();
    return () => {
      cancelled = true;
    };
  }, [data, ready, playing, ensureImages]);

  // invalidate GIF when the data changes
  useEffect(() => {
    setGif((g) => {
      if (g) URL.revokeObjectURL(g.url);
      return null;
    });
  }, [data]);

  // live animation preview
  useEffect(() => {
    if (!playing || !ready) return;
    let raf = 0;
    let start = 0;
    const loop = (now: number) => {
      if (!start) start = now;
      const t = (now - start) / 1000;
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx && assetsRef.current) {
        renderScoreboard(ctx, dataRef.current, assetsRef.current, t % ANIM_LOOP);
      }
      raf = requestAnimationFrame(loop);
    };
    ensureImages(dataRef.current).then(() => {
      raf = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, ready, template, ensureImages]);

  const downloadPng = () => {
    const c = canvasRef.current;
    if (!c || !assetsRef.current) return;
    const ctx = c.getContext("2d")!;
    renderScoreboard(ctx, data, assetsRef.current);
    c.toBlob((blob) => {
      if (!blob) {
        toast.error("Không tạo được ảnh.");
        return;
      }
      downloadBlob(blob, `${fileStamp(data)}.png`);
    }, "image/png");
  };

  const makeGif = async () => {
    if (!assetsRef.current) return;
    setPlaying(false);
    setGifProgress(0);
    try {
      await ensureImages(data);
      // browser-only encoder: loaded on demand so it never runs during server rendering
      const { createScoreboardGif } = await import("@/lib/gif-export");
      const blob = await createScoreboardGif(data, assetsRef.current, {
        width: gifSize,
        onProgress: setGifProgress,
      });
      setGif((g) => {
        if (g) URL.revokeObjectURL(g.url);
        return { url: URL.createObjectURL(blob), blob, size: blob.size };
      });
      toast.success("Đã tạo GIF động!");
    } catch (e) {
      console.error(e);
      toast.error("Tạo GIF thất bại, vui lòng thử lại.");
    } finally {
      setGifProgress(null);
    }
  };

  const busy = gifProgress !== null;

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-xl border border-primary/40 bg-panel shadow-neon">
        <canvas
          ref={canvasRef}
          width={TPL_W}
          height={TPL_H}
          className="block h-auto w-full"
          aria-label="Bảng điểm xem trước"
        />
        {!ready && (
          <div className="absolute inset-0 grid place-items-center bg-background/80">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="neon" size="lg" onClick={downloadPng} disabled={!ready || busy}>
          <Download /> Tải ảnh PNG
        </Button>
        <Button variant="ghostNeon" size="lg" onClick={() => setPlaying((p) => !p)} disabled={!ready || busy}>
          {playing ? <Pause /> : <Play />} {playing ? "Dừng" : "Xem chuyển động"}
        </Button>
      </div>

      <div className="ad-panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-xl font-bold uppercase tracking-wide">GIF động</h3>
          <span className="text-xs text-muted-foreground">Gửi qua Messenger / Zalo</span>
        </div>
        <div className="mb-3 grid grid-cols-3 gap-2">
          {GIF_SIZES.map((s) => (
            <button
              key={s.width}
              type="button"
              onClick={() => setGifSize(s.width)}
              className={cn(
                "rounded-md border px-2 py-2 text-left transition-colors",
                gifSize === s.width
                  ? "border-primary bg-neon-soft text-primary"
                  : "border-border text-muted-foreground hover:border-primary/50",
              )}
            >
              <div className="font-display text-base font-bold uppercase">{s.label}</div>
              <div className="text-[11px]">
                {s.width}px · {s.hint}
              </div>
            </button>
          ))}
        </div>

        <Button variant="neon" size="lg" className="w-full" onClick={makeGif} disabled={!ready || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Film />}
          {busy ? `Đang tạo GIF… ${Math.round((gifProgress ?? 0) * 100)}%` : "Tạo GIF động"}
        </Button>
        {busy && (
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-[width] duration-150"
              style={{ width: `${Math.round((gifProgress ?? 0) * 100)}%` }}
            />
          </div>
        )}

        {gif && (
          <div className="mt-4 space-y-3">
            <img src={gif.url} alt="GIF bảng điểm động" className="w-full rounded-lg border border-primary/30" />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Dung lượng: {(gif.size / 1024 / 1024).toFixed(2)} MB</span>
            </div>
            <div className={cn("grid gap-2", shareable ? "grid-cols-2" : "grid-cols-1")}>
              <Button variant="neon" onClick={() => downloadBlob(gif.blob, `${fileStamp(data)}.gif`)}>
                <Download /> Tải GIF
              </Button>
              {shareable && (
                <Button variant="ghostNeon" onClick={() => shareOrDownload(gif.blob, `${fileStamp(data)}.gif`)}>
                  <Share2 /> Chia sẻ
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
