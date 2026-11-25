import { useEffect, useRef, useState } from "react";
import { Clapperboard, Download, Loader2, Pause, Play, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { ObsLinkPanel } from "./ObsLinkPanel";
import { useLandscapePlayer } from "./useLandscapePlayer";

import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/lib/download";
import { L_INTRO, L_LOOP, LH, LW, renderLandscape } from "@/lib/landscape/render";
import type { ScoreboardData } from "@/lib/scoreboard-types";
import { cn } from "@/lib/utils";

const VIDEO_SIZES = [
  { label: "HD", width: 1280 },
  { label: "Full HD", width: 1920 },
] as const;

function fileStamp(data: ScoreboardData) {
  const d = data.date.replace(/[^\d]+/g, "-").replace(/^-|-$/g, "") || "scoreboard";
  return `scoreboard-ngang-${d}${data.timeSlot ? `-${data.timeSlot}` : ""}${data.template === "top1" ? "-champion" : ""}`;
}

export function LandscapePreview({ data }: { data: ScoreboardData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(true);
  const [videoWidth, setVideoWidth] = useState<number>(1280);
  const [recording, setRecording] = useState<number | null>(null);
  const [video, setVideo] = useState<{ url: string; blob: Blob; ext: string } | null>(null);
  const { ready, error, assetsRef, restart } = useLandscapePlayer(canvasRef, data, playing && recording === null);

  useEffect(() => {
    if (error) toast.error("Không tải được mẫu bảng điểm ngang.");
  }, [error]);

  useEffect(() => {
    setVideo((v) => {
      if (v) URL.revokeObjectURL(v.url);
      return null;
    });
  }, [data]);

  const downloadPng = () => {
    if (!assetsRef.current) return;
    const c = document.createElement("canvas");
    c.width = LW;
    c.height = LH;
    renderLandscape(c.getContext("2d")!, data, assetsRef.current);
    c.toBlob((blob) => (blob ? downloadBlob(blob, `${fileStamp(data)}.png`) : toast.error("Không tạo được ảnh.")), "image/png");
  };

  const makeVideo = async () => {
    if (!assetsRef.current) return;
    setRecording(0);
    try {
      const { recordLandscapeVideo } = await import("@/lib/landscape/video-export");
      const res = await recordLandscapeVideo(data, assetsRef.current, {
        width: videoWidth,
        seconds: L_INTRO + L_LOOP,
        onProgress: setRecording,
      });
      setVideo((v) => {
        if (v) URL.revokeObjectURL(v.url);
        return { url: URL.createObjectURL(res.blob), blob: res.blob, ext: res.ext };
      });
      toast.success("Đã quay xong video!");
    } catch (e) {
      console.error(e);
      toast.error(e instanceof Error ? e.message : "Quay video thất bại.");
    } finally {
      setRecording(null);
      restart(L_INTRO);
    }
  };

  const busy = recording !== null;

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-xl border border-primary/40 bg-panel shadow-neon">
        <canvas ref={canvasRef} width={LW} height={LH} className="block h-auto w-full" aria-label="Bảng điểm ngang xem trước" />
        {!ready && (
          <div className="absolute inset-0 grid place-items-center bg-background/80">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        )}
        {busy && (
          <div className="absolute inset-x-0 bottom-0 bg-background/80 px-3 py-2 text-center text-xs text-primary">
            Đang quay video… giữ nguyên tab này ({Math.round((recording ?? 0) * 100)}%)
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Button variant="ghostNeon" onClick={() => setPlaying((p) => !p)} disabled={!ready || busy}>
          {playing ? <Pause /> : <Play />} {playing ? "Dừng" : "Chạy"}
        </Button>
        <Button
          variant="ghostNeon"
          onClick={() => {
            restart(0);
            setPlaying(true);
          }}
          disabled={!ready || busy}
        >
          <RotateCcw /> Chuyển cảnh
        </Button>
        <Button variant="neon" onClick={downloadPng} disabled={!ready || busy}>
          <Download /> PNG
        </Button>
      </div>

      <ObsLinkPanel data={data} />

      <div className="ad-panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-xl font-bold uppercase tracking-wide">Video</h3>
          <span className="text-xs text-muted-foreground">Chuyển cảnh + hiệu ứng · {L_INTRO + L_LOOP} giây</span>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {VIDEO_SIZES.map((s) => (
            <button
              key={s.width}
              type="button"
              onClick={() => setVideoWidth(s.width)}
              className={cn(
                "rounded-md border px-2 py-2 text-left transition-colors",
                videoWidth === s.width
                  ? "border-primary bg-neon-soft text-primary"
                  : "border-border text-muted-foreground hover:border-primary/50",
              )}
            >
              <div className="font-display text-base font-bold uppercase">{s.label}</div>
              <div className="text-[11px]">
                {s.width}×{Math.round((s.width * 9) / 16)}
              </div>
            </button>
          ))}
        </div>
        <Button variant="neon" size="lg" className="w-full" onClick={makeVideo} disabled={!ready || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Clapperboard />}
          {busy ? `Đang quay… ${Math.round((recording ?? 0) * 100)}%` : "Quay video"}
        </Button>
        {video && (
          <div className="mt-4 space-y-3">
            <video src={video.url} controls loop muted playsInline className="w-full rounded-lg border border-primary/30" />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {video.ext.toUpperCase()} · {(video.blob.size / 1024 / 1024).toFixed(1)} MB
              </span>
            </div>
            <Button variant="neon" className="w-full" onClick={() => downloadBlob(video.blob, `${fileStamp(data)}.${video.ext}`)}>
              <Download /> Tải video
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
