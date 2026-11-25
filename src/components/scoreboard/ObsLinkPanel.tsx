import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Link2, Loader2, RefreshCw, Radio, Unlink } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { compactForLive } from "@/lib/live/compact";
import { createLiveBoardFn, updateLiveBoardFn } from "@/lib/live/live.functions";
import type { ScoreboardData } from "@/lib/scoreboard-types";
import { cn } from "@/lib/utils";
import { PUBLISHED_ORIGIN, overlayOrigin } from "@/lib/obs-origin";

const STORAGE_KEY = "scoreboard-obs-link";

interface LiveLink {
  id: string;
  editKey: string;
}

export function ObsLinkPanel({ data }: { data: ScoreboardData }) {
  const [link, setLink] = useState<LiveLink | null>(null);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [syncedAt, setSyncedAt] = useState<Date | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState(PUBLISHED_ORIGIN);
  const cache = useRef(new Map<string, string>());
  const firstSync = useRef(true);

  useEffect(() => {
    setOrigin(overlayOrigin());
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setLink(JSON.parse(raw) as LiveLink);
    } catch {
      /* ignore */
    }
  }, []);

  const url = link ? `${origin}/obs/${link.id}` : "";

  const create = async () => {
    setCreating(true);
    try {
      const payload = await compactForLive(data, cache.current);
      const res = await createLiveBoardFn({ data: { data: payload } });
      const next = { id: res.id, editKey: res.editKey };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      firstSync.current = true;
      setLink(next);
      setStatus("synced");
      setSyncedAt(new Date());
      toast.success("Đã tạo link OBS!");
    } catch (e) {
      console.error(e);
      toast.error("Không tạo được link OBS, vui lòng thử lại.");
    } finally {
      setCreating(false);
    }
  };

  const forget = () => {
    localStorage.removeItem(STORAGE_KEY);
    setLink(null);
    setStatus("idle");
  };

  // push every edit to the overlay (debounced)
  useEffect(() => {
    if (!link) return;
    if (firstSync.current) {
      // the board was just created / loaded: push once so OBS matches this editor
      firstSync.current = false;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setStatus("syncing");
      try {
        const payload = await compactForLive(data, cache.current);
        if (cancelled) return;
        const res = await updateLiveBoardFn({ data: { id: link.id, editKey: link.editKey, data: payload } });
        if (cancelled) return;
        if (!res.ok) {
          setStatus("error");
          if (res.reason === "forbidden") {
            toast.error("Link OBS cũ không còn dùng được, hãy tạo link mới.");
            forget();
          }
          return;
        }
        setStatus("synced");
        setSyncedAt(new Date());
      } catch (e) {
        console.error(e);
        if (!cancelled) setStatus("error");
      }
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [data, link]);

  const replay = async () => {
    if (!link) return;
    const res = await updateLiveBoardFn({ data: { id: link.id, editKey: link.editKey, replay: true } }).catch(() => null);
    if (res?.ok) toast.success("OBS sẽ phát lại chuyển cảnh trong vài giây.");
    else toast.error("Không gửi được lệnh phát lại.");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Không sao chép được, hãy bôi đen link để copy.");
    }
  };

  return (
    <div className="ad-panel p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide">
          <Radio className="size-5 text-primary" /> Gắn lên OBS
        </h3>
        {link && (
          <span
            className={cn(
              "flex items-center gap-1.5 text-xs",
              status === "error" ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {status === "syncing" && <Loader2 className="size-3 animate-spin" />}
            {status === "syncing"
              ? "Đang cập nhật…"
              : status === "error"
                ? "Lỗi cập nhật"
                : syncedAt
                  ? `Đã cập nhật ${syncedAt.toLocaleTimeString("vi-VN")}`
                  : "Sẵn sàng"}
          </span>
        )}
      </div>

      {!link ? (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            Tạo một link cố định để dán vào OBS. Mỗi lần bạn sửa bảng điểm ở đây, OBS tự cập nhật và chạy lại hiệu ứng.
          </p>
          <Button variant="neon" size="lg" className="w-full" onClick={create} disabled={creating}>
            {creating ? <Loader2 className="animate-spin" /> : <Link2 />} Tạo link OBS
          </Button>
        </>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Link OBS"
              className="h-10 min-w-0 flex-1 rounded-md border border-primary/40 bg-background px-3 font-mono text-xs text-foreground"
            />
            <Button variant="neon" onClick={copy} aria-label="Sao chép link">
              {copied ? <Check /> : <Copy />}
            </Button>
            <Button variant="ghostNeon" asChild aria-label="Mở thử">
              <a href={url} target="_blank" rel="noreferrer">
                <ExternalLink />
              </a>
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghostNeon" onClick={replay}>
              <RefreshCw /> Phát lại chuyển cảnh
            </Button>
            <Button variant="ghost" onClick={forget}>
              <Unlink /> Bỏ link này
            </Button>
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
            <li>
              OBS → <b className="text-foreground">Sources (+)</b> → <b className="text-foreground">Browser</b>, dán link.
            </li>
            <li>
              Width <b className="text-foreground">1920</b>, Height <b className="text-foreground">1080</b>, FPS 60.
            </li>
            <li>
              Tick <b className="text-foreground">Refresh browser when scene becomes active</b> để mỗi lần chuyển sang cảnh
              này bảng điểm chạy lại chuyển cảnh.
            </li>
          </ol>
        </div>
      )}
    </div>
  );
}
