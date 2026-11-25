import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Clapperboard, Download, Film, ImagePlus, Loader2, Pause, Play, Shield, Sparkles, UserRound, X } from "lucide-react";
import { toast } from "sonner";

import { AdminPage, Panel } from "@/components/AppNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { requireAdminRoute } from "@/lib/admin/guard";
import { cutoutPhoto } from "@/lib/live-match/image";
import { preloadPhotoRemover, removePhotoBackground } from "@/lib/live-match/remove-bg";
import { DEFAULT_SHORT, SHORT_H, SHORT_W, drawShort, pickRecorderType, type ShortContent, type ShortMedia } from "@/lib/shorts/render";

import bgUrl from "@/assets/live/bg-msi-charcoal.jpg";
import brushUrl from "@/assets/live/brush-bar.png";
import logoAsset from "@/assets/live/custom-at-logo.png.asset.json";

export const Route = createFileRoute("/shorts")({
  beforeLoad: requireAdminRoute,
  head: () => ({ meta: [
    { title: "Video Shorts — Custom AT Control" },
    { name: "description", content: "Gắn video highlight đã edit vào khung Custom AT (tên, ảnh tuyển thủ, đôi lời, logo, slogan) và xuất video dọc để đăng YouTube Shorts." },
    { property: "og:title", content: "Video Shorts — Custom AT Control" },
    { property: "og:description", content: "Khung video dọc Custom AT cho YouTube Shorts, xuất video ngay trên web." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: ShortsTab,
});

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error("Không tải được ảnh."));
  img.src = src;
});

function ShortsTab() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [content, setContent] = useState<ShortContent>(DEFAULT_SHORT);
  const media = useRef<ShortMedia>({ bg: null, brush: null, logo: null, photo: null, team: null, deco: null, video: null });
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState("");
  const [playing, setPlaying] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [exporting, setExporting] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const contentRef = useRef(content);
  contentRef.current = content;
  const audio = useRef<{ ctx: AudioContext; dest: MediaStreamAudioDestinationNode } | null>(null);
  const t0 = useRef(performance.now());

  const draw = () => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) drawShort(ctx, contentRef.current, media.current, (performance.now() - t0.current) / 1000);
  };

  useEffect(() => {
    void preloadPhotoRemover();
    void Promise.all([loadImage(bgUrl), loadImage(brushUrl), loadImage(logoAsset.url), document.fonts?.load("900 60px Archivo").catch(() => null), document.fonts?.load('700 22px "JetBrains Mono"').catch(() => null)])
      .then(([bg, brush, logo]) => { media.current.bg = bg; media.current.brush = brush; media.current.logo = logo; setTick((n) => n + 1); })
      .catch(() => toast.error("Không tải được ảnh nền khung."));
  }, []);

  // keep animating (strips scroll, video plays) — light enough to run all the time on this tab
  useEffect(() => {
    let raf = 0;
    const loop = () => { draw(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const set = (p: Partial<ShortContent>) => setContent((c) => ({ ...c, ...p }));

  const pickPhoto = async (file: File) => {
    setPhotoBusy(true);
    try {
      let src = await cutoutPhoto(file, 700, 1000, 900_000);
      try { src = await removePhotoBackground(src, 700, 1000, 900_000); }
      catch { toast.info("Không xoá nền được, dùng ảnh gốc."); }
      media.current.photo = await loadImage(src);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không đọc được ảnh.");
    } finally { setPhotoBusy(false); }
  };
  const pickTeam = async (file: File) => {
    const url = URL.createObjectURL(file);
    try { media.current.team = await loadImage(url); setTeamName(file.name); } catch { toast.error("Không đọc được ảnh logo."); }
  };
  const clearTeam = () => { media.current.team = null; setTeamName(""); };
  const pickDeco = async (file: File) => {
    const url = URL.createObjectURL(file);
    try { media.current.deco = await loadImage(url); } catch { toast.error("Không đọc được ảnh."); }
  };
  const pickVideo = (file: File) => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setVideoName(file.name);
    setPlaying(false);
  };
  useEffect(() => { media.current.video = videoUrl ? videoRef.current : null; }, [videoUrl]);

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v || !videoUrl) return;
    if (v.paused) { await v.play().catch(() => toast.error("Trình duyệt chặn phát video.")); setPlaying(true); }
    else { v.pause(); setPlaying(false); }
  };

  const replay = () => {
    t0.current = performance.now();
    const v = videoRef.current;
    if (v && videoUrl) { v.currentTime = 0; void v.play().catch(() => undefined); }
  };

  const downloadPng = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    drawShort(ctx, contentRef.current, media.current, Infinity);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = "custom-at-short.png";
    a.click();
  };

  const exportVideo = async () => {
    const c = canvasRef.current;
    const v = videoRef.current;
    const type = pickRecorderType();
    if (!c || !v || !videoUrl) { toast.error("Gắn video highlight trước."); return; }
    if (!type) { toast.error("Trình duyệt này không quay được video — dùng Chrome hoặc Edge trên máy tính."); return; }
    try {
      if (!audio.current) {
        const ctx = new AudioContext();
        const src = ctx.createMediaElementSource(v);
        const dest = ctx.createMediaStreamDestination();
        src.connect(dest);
        src.connect(ctx.destination);
        audio.current = { ctx, dest };
      }
      await audio.current.ctx.resume();
      const stream = new MediaStream([...c.captureStream(30).getVideoTracks(), ...audio.current.dest.stream.getAudioTracks()]);
      const rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const done = new Promise<void>((resolve) => { rec.onstop = () => resolve(); });
      v.pause();
      v.currentTime = 0;
      v.loop = false;
      await new Promise((r) => setTimeout(r, 150));
      setExporting(0);
      t0.current = performance.now();
      rec.start(1000);
      await v.play();
      setPlaying(true);
      const progress = setInterval(() => setExporting(v.duration ? Math.min(100, (v.currentTime / v.duration) * 100) : 0), 250);
      await new Promise<void>((resolve) => { v.onended = () => resolve(); });
      clearInterval(progress);
      await new Promise((r) => setTimeout(r, 300));
      rec.stop();
      await done;
      v.loop = true;
      setPlaying(false);
      const blob = new Blob(chunks, { type: type.mime.split(";")[0] ?? type.mime });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `custom-at-short.${type.ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      toast.success(`Đã xuất video ${type.ext.toUpperCase()} — đăng thẳng lên YouTube Shorts.`);
    } catch (e) {
      console.error(e);
      toast.error("Không xuất được video, thử lại trên Chrome hoặc Edge.");
    } finally {
      setExporting(null);
    }
  };

  const ImageButton = ({ label, onPick, busy, icon }: { label: string; onPick: (f: File) => void; busy?: boolean; icon: ReactNode }) => (
    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-primary/40 bg-background px-3 py-2.5 text-sm font-semibold transition-colors hover:border-primary hover:text-primary">
      {busy ? <Loader2 className="size-4 animate-spin" /> : icon} {label}
      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPick(f); }} />
    </label>
  );

  return (
    <AdminPage wide kicker="Video dọc 9:16" title="Video" accent="Shorts" intro="Gắn video highlight đã edit vào khung Custom AT: ảnh tuyển thủ, logo team, đôi lời, tên, logo và slogan “Muốn có tương lai — Đăng ký Custom AT”. Xuất video 1080×1920 để đăng YouTube Shorts.">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_440px]">
        <div className="space-y-4">
          <Panel title="Tuyển thủ & đôi lời">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="sh-name">Tên tuyển thủ</label><Input id="sh-name" value={content.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} /></div>
              <div className="space-y-1.5"><label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="sh-hl">Chữ lớn</label><Input id="sh-hl" value={content.highlight} maxLength={14} onChange={(e) => set({ highlight: e.target.value.toUpperCase() })} /></div>
              <div className="space-y-1.5 sm:col-span-2"><label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="sh-quote">Đôi lời</label><Textarea id="sh-quote" value={content.quote} maxLength={140} rows={2} onChange={(e) => set({ quote: e.target.value })} /></div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <ImageButton label="Ảnh tuyển thủ (tự xoá nền)" icon={<UserRound className="size-4" />} busy={photoBusy} onPick={pickPhoto} />
              <ImageButton label={teamName ? "Đổi logo team" : "Logo team của tuyển thủ"} icon={<Shield className="size-4" />} onPick={pickTeam} />
              <ImageButton label="Ảnh trang trí phía dưới" icon={<Sparkles className="size-4" />} onPick={pickDeco} />
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-primary bg-primary/10 px-3 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/20">
                <Film className="size-4" /> {videoName ? "Đổi video" : "Gắn video highlight"}
                <input type="file" accept="video/mp4,video/webm,video/quicktime,video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pickVideo(f); }} />
              </label>
            </div>
            {teamName && (
              <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="truncate">Logo team: {teamName}</span>
                <button type="button" className="inline-flex items-center gap-1 text-destructive hover:underline" onClick={clearTeam}><X className="size-3" /> Bỏ logo</button>
              </p>
            )}
            {videoName && <p className="mt-2 truncate text-xs text-muted-foreground">Video: {videoName}</p>}
          </Panel>
          <Panel title="Slogan & thanh dưới">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="sh-slogan">Slogan (mỗi dòng 1 câu, tối đa 4)</label><Textarea id="sh-slogan" rows={4} value={content.slogan.join("\n")} onChange={(e) => set({ slogan: e.target.value.split("\n").slice(0, 4) })} /></div>
              <div className="space-y-3">
                <div className="space-y-1.5"><label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="sh-bl">Thanh dưới (trái)</label><Input id="sh-bl" value={content.barLeft} maxLength={60} onChange={(e) => set({ barLeft: e.target.value })} /></div>
                <div className="space-y-1.5"><label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="sh-br">Nút vàng (phải)</label><Input id="sh-br" value={content.barRight} maxLength={20} onChange={(e) => set({ barRight: e.target.value })} /></div>
              </div>
            </div>
          </Panel>
          <Panel title="Xuất video">
            <div className="flex flex-wrap gap-2">
              <Button variant="ghostNeon" onClick={togglePlay} disabled={!videoUrl || exporting !== null}>{playing ? <Pause /> : <Play />} {playing ? "Dừng" : "Xem thử"}</Button>
              <Button variant="neon" onClick={exportVideo} disabled={!videoUrl || exporting !== null}>{exporting !== null ? <Loader2 className="animate-spin" /> : <Clapperboard />} Xuất video Shorts</Button>
              <Button variant="ghostNeon" onClick={replay} disabled={exporting !== null}><Sparkles /> Phát lại hiệu ứng</Button>
              <Button variant="ghost" onClick={downloadPng}><Download /> Tải ảnh khung PNG</Button>
            </div>
            {exporting !== null && (
              <div className="mt-3 space-y-1">
                <Progress value={exporting} />
                <p className="text-xs text-muted-foreground">Đang quay video theo thời gian thực ({Math.round(exporting)}%). Giữ tab này mở và đang hiện trên màn hình đến khi xong.</p>
              </div>
            )}
            <p className="mt-3 text-xs text-muted-foreground">Video xuất ra dạng dọc 1080×1920, có tiếng của video gốc. Chrome/Edge mới cho file MP4; trình duyệt khác cho file WebM (YouTube vẫn nhận).</p>
          </Panel>
        </div>
        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="overflow-hidden rounded-2xl border border-primary/30 bg-ink shadow-neon">
            <canvas ref={canvasRef} width={SHORT_W} height={SHORT_H} className="block h-auto w-full" aria-label="Xem trước video Shorts" />
          </div>
          <video ref={videoRef} src={videoUrl ?? undefined} className="hidden" playsInline loop preload="auto" onLoadedData={() => setTick((n) => n + 1)} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} />
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><ImagePlus className="size-3.5" /> Bấm vào các nút bên trái để thay ảnh, video và chữ — khung xem trước cập nhật ngay.</p>
        </div>
      </div>
    </AdminPage>
  );
}
