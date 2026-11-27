import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, FileArchive, Loader2, Lock, Plus, Trash2, Unlock } from "lucide-react";
import { toast } from "sonner";

import { Panel } from "@/components/AppNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { logoFileName, type LogoBoard, type LogoEntry } from "@/lib/logo-boards/logo-boards";
import {
  boardNameCodeFn,
  createLogoBoardFn,
  deleteLogoBoardFn,
  deleteLogoEntryFn,
  listAdminLogoBoardsFn,
  removeTournamentEntryFn,
  updateLogoBoardFn,
} from "@/lib/logo-boards/logo-boards.functions";
import { useSiteOrigin } from "@/lib/obs-origin";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";
import { buildZip } from "@/lib/zip";

import { vnDate } from "@/lib/honors/honors";

type Board = LogoBoard & { entries: LogoEntry[] };

export function RegistrationBoardsAdmin({
  initialKind = "thuong",
}: {
  initialKind?: "giai" | "thuong";
}) {
  const slots = useSlotCodes();
  const q = useQuery({
    queryKey: ["admin-logo-boards"],
    queryFn: () => listAdminLogoBoardsFn(),
    refetchInterval: 20_000,
  });
  const [kind, setKind] = useState<"giai" | "thuong">(initialKind);
  const [boardNo, setBoardNo] = useState(1);
  const [playDate, setPlayDate] = useState(vnDate());
  const [title, setTitle] = useState("");
  const [slot, setSlot] = useState<string>("");
  const [seats, setSeats] = useState(15);
  const [busy, setBusy] = useState<string | null>(null);
  const origin = useSiteOrigin();
  const link = `${origin}/${kind === "giai" ? "dang-ky-team" : "dang-ky-logo"}`;

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      await q.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Có lỗi xảy ra.");
    } finally {
      setBusy(null);
    }
  };
  const create = () =>
    run(
      "create",
      async () => {
        await createLogoBoardFn({
          data: { title, timeSlot: slot || null, seats, isOpen: true, kind, boardNo, playDate },
        });
        setTitle("");
      },
      "Đã tạo bảng.",
    );
  const toggle = (b: Board) =>
    run(b.id, () =>
      updateLogoBoardFn({
        data: {
          id: b.id,
          title: b.title,
          timeSlot: b.timeSlot,
          seats: b.seats,
          isOpen: !b.isOpen,
          kind: b.kind,
          boardNo: b.boardNo,
          playDate: b.playDate,
        },
      }),
    );
  const zip = (b: Board) =>
    run(`zip-${b.id}`, async () => {
      const { renderRoomLogo, roomLogoFileName } = await import("@/lib/live-match/room-logos");
      const files = await Promise.all(
        b.entries
          .flatMap((e, i) => (e.logo ? [{ e, i }] : []))
          .map(async ({ e, i }) => {
            if (!e.logo) throw new Error("Không có logo");
            return {
              name: roomLogoFileName(i + 1) ?? logoFileName(i + 1, e.teamName, "png"),
              data: await renderRoomLogo(e.logo, "plain"),
            };
          }),
      );
      const ids = b.entries
        .map(
          (e, i) =>
            `${String(i + 1).padStart(2, "0")}\t${e.teamName}\t${e.gameIds.join(", ")}\tZalo: ${e.zaloName || "-"}`,
        )
        .join("\n");
      files.push({ name: "danh-sach.txt", data: new TextEncoder().encode(ids) });
      const url = URL.createObjectURL(buildZip(files));
      const a = document.createElement("a");
      a.href = url;
      a.download = `logo-${b.title}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    });
  const codeZip = (b: Board) =>
    run(`code-${b.id}`, async () => {
      const json = await boardNameCodeFn({ data: { boardId: b.id } });
      const url = URL.createObjectURL(
        buildZip([{ name: "PlayerNameOverwrite.json", data: new TextEncoder().encode(json) }]),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `code-ten-${b.title}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    });

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant={kind === "giai" ? "neon" : "ghostNeon"} onClick={() => setKind("giai")}>
          Phòng giải
        </Button>
        <Button
          variant={kind === "thuong" ? "neon" : "ghostNeon"}
          onClick={() => setKind("thuong")}
        >
          Phòng thường
        </Button>
      </div>
      <Panel
        title="Link gửi logo"
        action={
          <Button
            type="button"
            variant="ghostNeon"
            size="sm"
            onClick={() => {
              void navigator.clipboard.writeText(link);
              toast.success("Đã chép link.");
            }}
          >
            <Copy /> Chép link
          </Button>
        }
      >
        <p className="break-all font-mono text-sm">{link}</p>
      </Panel>
      <Panel title="Thêm bảng">
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-muted-foreground">
            Ngày bắn
            <Input
              aria-label="Ngày bắn"
              type="date"
              value={playDate}
              onChange={(e) => setPlayDate(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Số bảng (B1, B2…)
            <Input
              aria-label="Số bảng"
              type="number"
              min={1}
              max={99}
              value={boardNo}
              onChange={(e) => setBoardNo(Number(e.target.value) || 1)}
            />
          </label>
        </div>
        <form
          className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_120px_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <label className="space-y-1 text-xs text-muted-foreground">
            Tên bảng
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Bảng A — 13H"
              maxLength={60}
              required
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Khung giờ
            <select
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              <option value="">Chọn khung giờ</option>
              {slots.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Số team
            <Input
              type="number"
              min={1}
              max={60}
              value={seats}
              onChange={(e) => setSeats(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
            />
          </label>
          <Button
            type="submit"
            variant="neon"
            disabled={busy === "create" || !title.trim() || !slot}
          >
            {busy === "create" ? <Loader2 className="animate-spin" /> : <Plus />} Tạo bảng
          </Button>
        </form>
      </Panel>
      {q.isLoading && (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Đang tải…
        </p>
      )}
      {q.data?.length === 0 && <p className="text-muted-foreground">Chưa có bảng nào.</p>}
      {q.data
        ?.filter((b) => b.kind === kind)
        .map((b) => (
          <Panel
            key={b.id}
            title={`${b.title} · ${b.playDate}${b.timeSlot ? ` · ${b.timeSlot}` : ""} · B${b.boardNo} — ${b.count}/${b.seats}`}
            action={
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghostNeon"
                  disabled={busy === b.id}
                  onClick={() => void toggle(b)}
                >
                  {b.isOpen ? (
                    <>
                      <Lock /> Đóng nhận
                    </>
                  ) : (
                    <>
                      <Unlock /> Mở nhận
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghostNeon"
                  disabled={!b.entries.length || busy === `zip-${b.id}`}
                  onClick={() => void zip(b)}
                >
                  {busy === `zip-${b.id}` ? <Loader2 className="animate-spin" /> : <FileArchive />}{" "}
                  Tải ZIP
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghostNeon"
                  disabled={!b.entries.length || busy === `code-${b.id}`}
                  onClick={() => void codeZip(b)}
                >
                  <FileArchive /> ZIP code tên
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Xoá ${b.title}`}
                  onClick={() => {
                    if (confirm(`Xoá ${b.title} và toàn bộ logo?`))
                      void run(
                        b.id,
                        () => deleteLogoBoardFn({ data: { id: b.id } }),
                        "Đã xoá bảng.",
                      );
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            }
          >
            {!b.entries.length ? (
              <p className="text-sm text-muted-foreground">
                {b.isOpen ? "Đang chờ team gửi logo." : "Bảng đang đóng."}
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {b.entries.map((e, i) => (
                  <li
                    key={e.id}
                    className="flex items-center gap-3 rounded-xl border border-border p-2"
                  >
                    <span className="w-6 text-center font-display font-bold text-muted-foreground">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {e.logo ? (
                      <img
                        src={e.logo}
                        alt={`Logo ${e.teamName}`}
                        className="size-12 rounded-full object-cover"
                      />
                    ) : (
                      <span className="size-12 rounded-full bg-muted" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{e.teamName}</div>
                      <div className="truncate font-mono text-xs text-muted-foreground">
                        {e.gameIds.join(" · ")}
                      </div>
                      {e.zaloName && (
                        <div className="truncate text-xs text-muted-foreground">
                          Zalo: <span className="font-semibold text-foreground">{e.zaloName}</span>
                        </div>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Xoá ${e.teamName}`}
                      onClick={() =>
                        void run(e.id, () => {
                          if (b.kind === "giai") {
                            const teamId = e.id.split(":")[1];
                            if (!teamId) throw new Error("Không thấy đội");
                            return removeTournamentEntryFn({ data: { boardId: b.id, teamId } });
                          }
                          return deleteLogoEntryFn({ data: { id: e.id } });
                        })
                      }
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ))}
    </>
  );
}
