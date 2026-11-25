import { useEffect, useRef, useState } from "react";
import { Move, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { DEFAULT_PHOTO_FIT, PHOTO_FIT_MAX, PHOTO_FIT_MIN, clampFit, type BoardView, type PhotoFit } from "@/lib/live-match/board";

import { ExportMvpTotalImage } from "./ExportTotalImage";
import { BOARD_W, LiveBoard, ScaledBoard } from "./LiveBoard";
import { PHOTO_BOX_H, PHOTO_BOX_W } from "./MvpScene";

/**
 * Drag / zoom the overall MVP photo right on the finished MVP picture, so what you see is what
 * gets downloaded. Mouse: drag + wheel. Touch: drag + pinch. Slider and buttons work everywhere.
 */
export function MvpPhotoAdjust({
  view,
  fit,
  onChange,
  disabled,
}: {
  view: BoardView;
  fit: PhotoFit;
  onChange: (fit: PhotoFit) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const set = (f: Partial<PhotoFit>) => changeRef.current(clampFit({ ...fitRef.current, ...f }));
  const zoomBy = (k: number) => set({ s: fitRef.current.s * k });

  // board px per screen px of the scaled preview
  const boardScale = () => (layer ? layer.clientWidth / BOARD_W : 1);

  // wheel / trackpad pinch: native listener so the page doesn't scroll or zoom behind the picture
  useEffect(() => {
    if (!layer) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      changeRef.current(clampFit({ ...fitRef.current, s: fitRef.current.s * Math.exp(-dy * 0.0015) }));
    };
    layer.addEventListener("wheel", onWheel, { passive: false });
    return () => layer.removeEventListener("wheel", onWheel);
  }, [layer]);

  // pointers: one finger/mouse drags, two fingers pinch
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; s: number } | null>(null);
  const dist = () => {
    const [a, b] = [...pts.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch.current = pts.current.size === 2 ? { dist: dist(), s: fitRef.current.s } : null;
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pts.current.size === 2) {
      const d0 = pinch.current.dist;
      if (d0 > 0) set({ s: pinch.current.s * (dist() / d0) });
      return;
    }
    const k = boardScale();
    set({
      x: fitRef.current.x + (e.clientX - prev.x) / k / PHOTO_BOX_W,
      y: fitRef.current.y + (e.clientY - prev.y) / k / PHOTO_BOX_H,
    });
  };
  const onUp = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId);
    pinch.current = null;
  };

  return (
    <>
      <Button type="button" size="sm" variant="ghostNeon" disabled={disabled} onClick={() => setOpen(true)}>
        <Move /> Căn chỉnh ảnh MVP tổng
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>Căn chỉnh ảnh MVP tổng</DialogTitle>
            <DialogDescription>
              Kéo ảnh để di chuyển. Lăn chuột hoặc chụm 2 ngón để phóng to, thu nhỏ. Ảnh tải về sẽ giống hệt khung này.
            </DialogDescription>
          </DialogHeader>
          <div className="relative overflow-hidden rounded-xl border border-primary/30">
            <ScaledBoard>
              <LiveBoard view={view} only="mvpTotal" still />
            </ScaledBoard>
            <div
              ref={setLayer}
              role="application"
              aria-label="Kéo để di chuyển ảnh MVP tổng"
              className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" size="icon" variant="ghostNeon" aria-label="Thu nhỏ" onClick={() => zoomBy(1 / 1.1)}>
              <ZoomOut />
            </Button>
            <Slider
              className="min-w-[160px] flex-1"
              aria-label="Độ phóng to"
              min={PHOTO_FIT_MIN}
              max={PHOTO_FIT_MAX}
              step={0.01}
              value={[fit.s]}
              onValueChange={([v]) => v != null && set({ s: v })}
            />
            <Button type="button" size="icon" variant="ghostNeon" aria-label="Phóng to" onClick={() => zoomBy(1.1)}>
              <ZoomIn />
            </Button>
            <span className="w-14 text-right font-display text-sm font-bold tabular-nums">{Math.round(fit.s * 100)}%</span>
            <Button type="button" size="sm" variant="ghostNeon" onClick={() => changeRef.current(DEFAULT_PHOTO_FIT)}>
              <RotateCcw /> Đặt lại
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <ExportMvpTotalImage view={view} />
            <Button type="button" variant="neon" onClick={() => setOpen(false)}>
              Xong
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
