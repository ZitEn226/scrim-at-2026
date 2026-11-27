import { useState } from "react";
import { QueryClientProvider, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { BoardView } from "@/lib/live-match/board";

import { BOARD_H, BOARD_W, LiveBoard, type Scene } from "./LiveBoard";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Renders one finished (no animation) scene off screen and returns it as a 1920×1080 PNG data URL.
 * Used by the download buttons and by the automatic "send boards to Zalo" after match 4.
 */
export async function renderBoardPng(view: BoardView, scene: Scene, queryClient: QueryClient): Promise<string> {
  const [{ toPng }, { createRoot }, { flushSync }] = await Promise.all([import("html-to-image"), import("react-dom/client"), import("react-dom")]);
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.className = "pointer-events-none fixed left-0 top-0 -z-50 opacity-0";
  host.style.width = `${BOARD_W}px`;
  host.style.height = `${BOARD_H}px`;
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(
      <QueryClientProvider client={queryClient}>
        <LiveBoard view={view} only={scene} intro={false} still />
      </QueryClientProvider>,
    ));
    await document.fonts.ready;
    await wait(400);
    const node = host.firstElementChild as HTMLElement | null;
    if (!node) throw new Error("board not ready");
    await Promise.all(
      Array.from(node.querySelectorAll("img")).map((img) =>
        img.complete ? null : new Promise((r) => { img.addEventListener("load", r, { once: true }); img.addEventListener("error", r, { once: true }); }),
      ),
    );
    const opts = { width: BOARD_W, height: BOARD_H, pixelRatio: 1, cacheBust: false } as const;
    await toPng(node, opts); // first pass warms font/image embedding (Safari draws blanks otherwise)
    return await toPng(node, opts);
  } finally {
    root.unmount();
    host.remove();
  }
}

/** File name like "bang-diem-tong-15-11-2026-sau-2-tran.png". */
export function totalImageName(view: Pick<BoardView, "date" | "played">) {
  const date = view.date.replace(/[^0-9]+/g, "-").replace(/^-|-$/g, "");
  return ["bang-diem-tong", date, view.played ? `sau-${view.played}-tran` : ""].filter(Boolean).join("-") + ".png";
}

/** File name like "mvp-tong-15-11-2026-sau-2-tran.png". */
export function mvpTotalImageName(view: Pick<BoardView, "date" | "played">) {
  return totalImageName(view).replace(/^bang-diem-tong/, "mvp-tong");
}

/** File names like "bang-diem-tran-2-15-11-2026.png" / "mvp-tran-2-15-11-2026.png". */
export function matchImageName(view: Pick<BoardView, "date">, no: number, kind: "bang-diem" | "mvp") {
  const date = view.date.replace(/[^0-9]+/g, "-").replace(/^-|-$/g, "");
  return [`${kind}-tran-${no}`, date].filter(Boolean).join("-") + ".png";
}

/** The shown match's own table as a PNG. */
export function ExportMatchImage({ view }: { view: BoardView }) {
  const no = view.match?.no ?? 0;
  return (
    <ExportBoardImage
      view={view}
      scene="match"
      fileName={matchImageName(view, no, "bang-diem")}
      label={no ? `Tải ảnh bảng trận ${no} (PNG)` : "Tải ảnh bảng trận (PNG)"}
      done={`Đã lưu ảnh bảng trận ${no}`}
      disabled={!view.match}
    />
  );
}

/** The shown match's MVP as a PNG. */
export function ExportMvpMatchImage({ view }: { view: BoardView }) {
  const no = view.match?.no ?? 0;
  return (
    <ExportBoardImage
      view={view}
      scene="mvp"
      fileName={matchImageName(view, no, "mvp")}
      label={no ? `Tải ảnh MVP trận ${no} (PNG)` : "Tải ảnh MVP trận (PNG)"}
      done={`Đã lưu ảnh MVP trận ${no}`}
      disabled={!view.match?.mvp}
    />
  );
}

/** Overall standings as a PNG. */
export function ExportTotalImage({ view }: { view: BoardView }) {
  return <ExportBoardImage view={view} scene="total" fileName={totalImageName(view)} label="Xuất ảnh bảng điểm tổng (PNG)" done="Đã lưu ảnh bảng điểm tổng" />;
}

/** Overall MVP as a PNG (same layout as the match MVP, with totals). */
export function ExportMvpTotalImage({ view }: { view: BoardView }) {
  return (
    <ExportBoardImage
      view={view}
      scene="mvpTotal"
      fileName={mvpTotalImageName(view)}
      label="Tải ảnh MVP tổng (PNG)"
      done="Đã lưu ảnh MVP tổng"
      disabled={!view.mvp.player}
    />
  );
}

/**
 * Saves one scene as a 1920×1080 PNG: renders the finished (no animation)
 * board off screen, waits for fonts and images, then snapshots it.
 */
function ExportBoardImage({
  view,
  scene,
  fileName,
  label,
  done,
  disabled = false,
}: {
  view: BoardView;
  scene: Scene;
  fileName: string;
  label: string;
  done: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  const run = async () => {
    setBusy(true);
    try {
      const url = await renderBoardPng(view, scene, queryClient);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      toast.success(done);
    } catch (error) {
      console.error("Không xuất được ảnh bảng điểm", error);
      toast.error("Chưa xuất được ảnh, hãy thử lại.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant="neon" className="w-full" disabled={busy || disabled} onClick={run}>
      {busy ? <Loader2 className="animate-spin" /> : <Download />} {label}
    </Button>
  );
}
