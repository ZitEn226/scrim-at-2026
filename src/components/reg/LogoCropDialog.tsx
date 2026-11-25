import { useEffect, useRef, useState } from "react";
import { Check, Circle, Loader2, Maximize2, RotateCcw, Sparkles, ZoomIn, ZoomOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { cleanLogoImage } from "@/lib/live-match/logo-clean";
import { clampZoom, LOGO_ZOOM_MAX, LOGO_ZOOM_MIN, logoDrawRect, renderLogo, zoomFillCircle, zoomInsideCircle, type LogoCrop } from "@/lib/live-match/logo-crop";

const FRAME = 260;
const START: LogoCrop = { zoom: 1, x: 0, y: 0 };

/** Lets a team drag and zoom their logo so it sits right inside the round frame before it is saved. */
export function LogoCropDialog({ file, onCancel, onDone }: {
  /** a newly picked file, or an already saved logo (data URL) to adjust again */
  file: File | string | null;
  onCancel: () => void;
  onDone: (out: { logo: string; logoHd: string | undefined }) => void;
}) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<LogoCrop>(START);
  const [error, setError] = useState("");
  // new files are cleaned automatically (background removed + new backdrop + fitted); "Nền gốc" keeps the upload as is
  const [original, setOriginal] = useState<HTMLImageElement | null>(null);
  const [cleaned, setCleaned] = useState<HTMLImageElement | null>(null);
  const [useClean, setUseClean] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number; cx: number; cy: number } | null>(null);
  const pinch = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    setImage(null); setCrop(START); setError(""); setOriginal(null); setCleaned(null); setUseClean(true); setCleaning(false);
    if (!file) return;
    let live = true;
    const saved = typeof file === "string";
    const url = saved ? file : URL.createObjectURL(file);
    const img = new Image();
    if (saved && !url.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => {
      // a saved logo is already placed: open it as it looks now
      if (saved) { setImage(img); setCrop(START); return; }
      setOriginal(img);
      setCleaning(true);
      cleanLogoImage(img)
        .then((out) => new Promise<HTMLImageElement>((ok, bad) => { const c = new Image(); c.onload = () => ok(c); c.onerror = bad; c.src = out.src; }))
        .then((c) => { if (!live) return; setCleaned(c); setImage(c); setCrop(START); })
        .catch(() => { if (!live) return; setUseClean(false); setImage(img); setCrop({ ...START, zoom: zoomInsideCircle(img.width, img.height) }); })
        .finally(() => live && setCleaning(false));
    };
    img.onerror = () => setError("Không đọc được ảnh này.");
    img.src = url;
    return () => { live = false; if (!saved) URL.revokeObjectURL(url); };
  }, [file]);

  const rect = image ? logoDrawRect(image.width, image.height, FRAME, crop) : null;
  const pick = (clean: boolean) => {
    const next = clean ? cleaned : original;
    if (!next) return;
    setUseClean(clean);
    setImage(next);
    setCrop(clean ? START : { ...START, zoom: zoomInsideCircle(next.width, next.height) });
  };
  const zoomBy = (f: number) => setCrop((c) => ({ ...c, zoom: clampZoom(c.zoom * f) }));

  const confirm = () => {
    if (!image) return;
    try {
      const logo = renderLogo(image, crop, 128);
      let logoHd: string | undefined;
      try { logoHd = renderLogo(image, crop, 1000, 1_800_000); } catch { logoHd = undefined; }
      onDone({ logo, logoHd });
    } catch (e) { setError(e instanceof Error ? e.message : "Không xử lý được logo."); }
  };

  return (
    <Dialog open={!!file} onOpenChange={(o) => { if (!o) onCancel(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-wider">Chỉnh ảnh logo</DialogTitle>
          <DialogDescription>Logo đã được tự xoá nền, thay nền mới và căn vừa khung. Nếu muốn, kéo logo để di chuyển, kéo thanh hoặc bấm +/− để chỉnh to nhỏ. "Vừa khung" đặt trọn logo trong vòng tròn, "Phủ kín" lấp đầy vòng tròn.</DialogDescription>
        </DialogHeader>
        <div
          className="logo-crop-stage"
          style={{ width: FRAME, height: FRAME }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinch.current.size === 2) {
              const [a, b] = [...pinch.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
              pinchStart.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: crop.zoom };
              drag.current = null;
            } else drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: crop.x, cy: crop.y };
          }}
          onPointerMove={(e) => {
            if (!pinch.current.has(e.pointerId)) return;
            pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinch.current.size === 2 && pinchStart.current) {
              const [a, b] = [...pinch.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
              const ratio = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinchStart.current.dist);
              setCrop((c) => ({ ...c, zoom: clampZoom(pinchStart.current!.zoom * ratio) }));
            } else if (drag.current?.id === e.pointerId) {
              const d = drag.current;
              setCrop((c) => ({ ...c, x: Math.max(-1, Math.min(1, d.cx + (e.clientX - d.x) / FRAME)), y: Math.max(-1, Math.min(1, d.cy + (e.clientY - d.y) / FRAME)) }));
            }
          }}
          onPointerUp={(e) => { pinch.current.delete(e.pointerId); pinchStart.current = null; drag.current = null; }}
          onPointerCancel={(e) => { pinch.current.delete(e.pointerId); pinchStart.current = null; drag.current = null; }}
          onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.08 : 1 / 1.08)}
        >
          {cleaning && <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> Đang xoá nền & căn logo…</span></div>}
          {image && rect && (
            <img src={image.src} alt="Logo đang căn chỉnh" draggable={false} className="logo-crop-img" style={{ left: rect.dx, top: rect.dy, width: rect.dw, height: rect.dh }} />
          )}
          <div className="logo-crop-mask" aria-hidden />
        </div>
        {original && (
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Nền logo">
            <Button type="button" size="sm" variant={useClean ? "neon" : "ghostNeon"} disabled={!cleaned} aria-pressed={useClean} onClick={() => pick(true)}><Sparkles /> Nền mới tự động</Button>
            <Button type="button" size="sm" variant={!useClean ? "neon" : "ghostNeon"} aria-pressed={!useClean} onClick={() => pick(false)}>Giữ nền gốc</Button>
          </div>
        )}
        <div className="flex items-center gap-3">
          <Button type="button" variant="ghost" size="icon" aria-label="Thu nhỏ logo" onClick={() => zoomBy(1 / 1.15)}><ZoomOut /></Button>
          <Slider aria-label="Độ phóng logo" min={Math.log(LOGO_ZOOM_MIN)} max={Math.log(LOGO_ZOOM_MAX)} step={0.01} value={[Math.log(crop.zoom)]} onValueChange={([v]) => setCrop((c) => ({ ...c, zoom: clampZoom(Math.exp(v ?? 0)) }))} />
          <Button type="button" variant="ghost" size="icon" aria-label="Phóng to logo" onClick={() => zoomBy(1.15)}><ZoomIn /></Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Button type="button" variant="ghostNeon" size="sm" disabled={!image} onClick={() => image && setCrop({ x: 0, y: 0, zoom: zoomInsideCircle(image.width, image.height) })}><Circle /> Vừa khung</Button>
          <Button type="button" variant="ghostNeon" size="sm" disabled={!image} onClick={() => image && setCrop({ x: 0, y: 0, zoom: zoomFillCircle(image.width, image.height) })}><Maximize2 /> Phủ kín</Button>
          <Button type="button" variant="ghostNeon" size="sm" disabled={!image} onClick={() => setCrop(START)}><RotateCcw /> Gốc</Button>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" className="flex-1" onClick={onCancel}>Huỷ</Button>
          <Button type="button" variant="neon" className="flex-1" disabled={!image} onClick={confirm}><Check /> Dùng logo này</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
