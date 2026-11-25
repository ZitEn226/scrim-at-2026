import { useEffect, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { BG_URL } from "@/components/live/ignite";
import { LOGO_URL } from "@/components/live/board-parts";
import { Button } from "@/components/ui/button";
import { ROOM_AVATARS, ROOM_SIZE, avatarHead, roomImageName, type RoomRow } from "@/lib/live-match/room-table";

export const ROOM_RULE = "Các team phải ghi ĐÚNG tên dài, tên ngắn và mang ĐÚNG avatar trong phòng thì mới hiện đúng thông tin trong phòng và bảng điểm.";

function Digits({ no }: { no: number }) {
  return <span className="rm-no">{String(no).padStart(2, "0").split("").map((c, i) => <span key={i}>{c}</span>)}</span>;
}

/** The room sheet (STT, long name, short name, avatar to wear) — fixed 980px wide so the PNG always looks the same. */
export function RoomSheet({ slot, date, rows, highlight }: { slot: string; date: string; rows: RoomRow[]; highlight?: string | undefined }) {
  const seats = Array.from({ length: Math.max(ROOM_SIZE, rows.length) }, (_, i) => rows[i] ?? null);
  return (
    <div className="rm-sheet">
      <img src={BG_URL} alt="" className="rm-sheet-bg" />
      <div className="rm-sheet-shade" />
      <div className="mb-5 flex items-center gap-5">
        <img src={LOGO_URL} alt="Custom AT" className="size-24 object-contain" />
        <div className="min-w-0 flex-1">
          <div className="rg-kicker">Custom AT · Free Fire · Danh sách phòng</div>
          <div className="ms-xt mt-1 text-5xl leading-none">Phòng <span className="text-primary">{slot}</span></div>
        </div>
        <div className="text-right">
          <div className="rg-kicker">Ngày</div>
          <div className="ms-xt text-3xl">{date}</div>
        </div>
      </div>
      <div className="rm-head"><span>STT</span><span>Tên dài</span><span>Tên ngắn</span><span>Avatar phải mang</span></div>
      <div>
        {seats.map((r, i) => {
          const avatar = r?.avatar ?? ROOM_AVATARS[i] ?? null;
          return (
            <div key={r?.id ?? `empty-${i}`} className={`rm-row ${r && r.id === highlight ? "rm-row-me" : ""} ${r ? "" : "rm-row-empty"}`}>
              <Digits no={i + 1} />
              <span className="flex min-w-0 items-center gap-2"><span className="rm-long">{r?.gameName ?? "— Trống —"}</span>{r && <span className="rm-check" aria-hidden>✓</span>}</span>
              <span className="rm-short">{r?.displayName ?? ""}</span>
              {avatar ? (
                <span className="rm-ava"><img src={avatarHead(avatar.charId)} alt="" />{avatar.name}</span>
              ) : (
                <span className="rm-ava text-muted-foreground">Dự bị (chờ chỗ)</span>
              )}
            </div>
          );
        })}
      </div>
      <div className="rm-rule-box"><b>LƯU Ý:</b> Các team phải ghi <b>ĐÚNG TÊN DÀI</b>, <b>TÊN NGẮN</b> và mang <b>ĐÚNG AVATAR</b> như bảng trên thì mới hiện đúng thông tin trong phòng và trên bảng điểm.</div>
      <div className="ms-mono mt-3 flex justify-between text-xs text-muted-foreground"><span>Khung giờ: 13H · 15H · 20H · 22H · 23H40</span><span>Muốn có tương lai — đăng ký ngay Custom AT</span></div>
    </div>
  );
}

/** Scaled on-screen preview of the room sheet + PNG download. */
export function RoomTable({ slot, rows, highlight }: { slot: string; rows: RoomRow[]; highlight?: string | undefined }) {
  const ref = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(1);
  // Shrink the fixed-width sheet to fit narrow panels / phones; the PNG is always rendered at full size.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / 980));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const now = new Date();
  const date = `${String(now.getDate()).padStart(2, "0")} / ${String(now.getMonth() + 1).padStart(2, "0")} / ${now.getFullYear()}`;
  const download = async () => {
    const node = ref.current?.firstElementChild as HTMLElement | null;
    if (!node) return;
    setBusy(true);
    try {
      const { toPng } = await import("html-to-image");
      await document.fonts.ready;
      await Promise.all(Array.from(node.querySelectorAll("img")).map((img) => (img.complete ? null : new Promise((r) => { img.addEventListener("load", r, { once: true }); img.addEventListener("error", r, { once: true }); }))));
      const opts = { pixelRatio: 2, cacheBust: false, width: node.offsetWidth, height: node.offsetHeight, style: { transform: "none" } } as const;
      await toPng(node, opts);
      const url = await toPng(node, opts);
      const a = document.createElement("a");
      a.href = url;
      a.download = roomImageName(slot, now);
      a.click();
      toast.success(`Đã tải bảng phòng ${slot}.`);
    } catch {
      toast.error("Chưa tải được ảnh, hãy thử lại.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <div ref={box} className="w-full overflow-hidden">
        <div ref={ref} className="w-[980px]" style={{ zoom: scale }}>
          <RoomSheet slot={slot} date={date} rows={rows} highlight={highlight} />
        </div>
      </div>
      <Button variant="neon" className="rg-sweep h-12 w-full" onClick={download} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Download />} Tải bảng phòng {slot} (PNG)
      </Button>
    </div>
  );
}
