import { useEffect, useState } from "react";
import { CloudCheck, CloudOff, Loader2, Pencil } from "lucide-react";

import { deviceName, setDeviceName, type SyncStatus } from "@/lib/admin/use-shared-workspace";
import { cn } from "@/lib/utils";

/** Small "đồng bộ cho mọi admin" line: who saved last, and this machine's name (editable). */
export function SyncBadge({ status, className }: { status: SyncStatus; className?: string }) {
  const [me, setMe] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => setMe(deviceName()), []);
  const time = status.at ? new Date(status.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";
  const offline = status.state === "offline" || status.state === "error";
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-1.5 text-xs", offline ? "border-destructive/50 text-destructive" : "border-primary/30 text-muted-foreground", className)} role="status">
      <span className="flex items-center gap-1.5 font-semibold">
        {!status.ready || status.state === "saving" ? <Loader2 className="size-3.5 animate-spin text-primary" /> : offline ? <CloudOff className="size-3.5" /> : <CloudCheck className="size-3.5 text-primary" />}
        {!status.ready ? "Đang tải dữ liệu chung…" : offline ? "Mất kết nối — đang thử lại" : status.state === "saving" ? "Đang lưu cho mọi admin…" : "Đồng bộ cho mọi admin"}
      </span>
      {status.ready && status.by && !offline && (
        <span>
          Lần cuối: <b className="text-foreground">{status.by === me ? "máy này" : status.by}</b>
          {time && ` · ${time}`}
        </span>
      )}
      <span className="ml-auto flex items-center gap-1">
        Tên máy:
        {editing ? (
          <input
            autoFocus
            defaultValue={me}
            maxLength={40}
            aria-label="Tên máy này"
            className="h-6 w-28 rounded border border-primary/40 bg-background px-1.5 text-foreground"
            onBlur={(e) => {
              setDeviceName(e.target.value);
              setMe(deviceName());
              setEditing(false);
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="flex items-center gap-1 font-semibold text-foreground hover:text-primary" title="Đặt tên để admin khác biết ai vừa sửa">
            {me} <Pencil className="size-3" />
          </button>
        )}
      </span>
    </div>
  );
}
