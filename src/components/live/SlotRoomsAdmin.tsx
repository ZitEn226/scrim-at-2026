import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, FileArchive, Loader2, RotateCcw, Trash2, Unlink } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { RoomTable } from "@/components/reg/RoomTable";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";
import { buildRoomRows } from "@/lib/live-match/room-table";
import { teamsForSlot } from "@/lib/live-match/team-sharing";
import { orderTeamSlotFn, removeTeamFromSlotFn, resetTeamSlotFn, roomLogosFn } from "@/lib/live-match/team-sharing.functions";
import { renderRoomLogo, roomFramePreview, roomLogoEntries, type LogoFrame } from "@/lib/live-match/room-logos";
import { buildZip } from "@/lib/zip";
import { cn } from "@/lib/utils";

type Access = { id: string; key: string };
type Slot = string;
export interface AdminTeam { id: string; game_name: string; display_name: string; revoked: boolean; slots: string[]; joined: Record<string, string>; order: Record<string, number | null>; logo: string | null }

/** Admin-only: room sheet of every time slot — reorder, remove teams, download, clear one slot. */
export function SlotRoomsAdmin({ access, teams, current, refetch, onRevoke, onSlotReset }: {
  access: Access;
  teams: AdminTeam[];
  current: string | null;
  refetch: () => Promise<unknown>;
  onRevoke: (id: string) => void;
  onSlotReset?: ((slot: string) => void) | undefined;
}) {
  const LIVE_TIME_SLOTS = useSlotCodes();
  const [slot, setSlot] = useState<Slot>(current && LIVE_TIME_SLOTS.includes(current) ? current : (LIVE_TIME_SLOTS[0] ?? "13H"));
  const [busy, setBusy] = useState<string | null>(null);
  const [frame, setFrame] = useState<LogoFrame>("custom");
  const [framePreview, setFramePreview] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    roomFramePreview().then((url) => live && setFramePreview(url)).catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  // follow the scoreboard's slot when the admin switches it
  useEffect(() => { if (current && LIVE_TIME_SLOTS.includes(current)) setSlot(current); }, [current, LIVE_TIME_SLOTS]);

  const inSlot = teamsForSlot(teams, slot);
  const rows = buildRoomRows(inSlot.map((t) => ({ id: t.id, gameName: t.game_name, displayName: t.display_name, joinedAt: t.joined[slot] ?? "", order: t.order[slot] ?? null })));
  const byId = new Map(inSlot.map((t) => [t.id, t]));

  const run = async (tag: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(tag);
    try { await fn(); await refetch(); toast.success(ok); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Không thực hiện được."); }
    finally { setBusy(null); }
  };
  const move = (i: number, dir: -1 | 1) => {
    const ids = rows.map((r) => r.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    void run(`move-${ids[j]}`, () => orderTeamSlotFn({ data: { ...access, slot, teams: ids } }), `Đã đổi thứ tự phòng ${slot}.`);
  };
  const remove = (id: string, name: string) => {
    if (!window.confirm(`Xoá ${name} khỏi khung giờ ${slot}?`)) return;
    void run(`del-${id}`, () => removeTeamFromSlotFn({ data: { ...access, slot, teamId: id } }), `Đã xoá ${name} khỏi ${slot}.`);
  };
  const reset = () => {
    if (!window.confirm(`Xoá toàn bộ team của khung giờ ${slot}? Các khung giờ khác vẫn giữ nguyên.`)) return;
    void run("reset", async () => { await resetTeamSlotFn({ data: { ...access, slot } }); onSlotReset?.(slot); }, `Đã làm mới khung giờ ${slot}.`);
  };

  /** ZIP of every seated team's logo as `<avatar code>.png` (1000×1000) for the BackPackPics folder. */
  const zip = async () => {
    const seats = rows.filter((r) => r.avatar);
    if (!seats.length) { toast.error(`Chưa có team nào ở khung giờ ${slot}.`); return; }
    setBusy("zip");
    try {
      const { logos } = await roomLogosFn({ data: { ...access, teams: seats.map((r) => r.id) } });
      const entries = roomLogoEntries(seats, new Map(logos.filter((l) => l.logo).map((l) => [l.id, l])));
      if (!entries.length) throw new Error("Các team trong phòng chưa gửi logo.");
      const files = [];
      for (const e of entries) files.push({ name: e.name, data: await renderRoomLogo(e.logo.logo!, frame) });
      const guide = entries.map((e) => `${e.name}  =  ${String(e.row.no).padStart(2, "0")} ${e.row.avatar?.name} — ${e.row.gameName}`).join("\r\n");
      files.push({ name: "HUONG-DAN.txt", data: new TextEncoder().encode(`Phong ${slot} - Custom AT\r\nChep tat ca file PNG vao thu muc Free Fire_64_Data\\BackPackPics (ghi de file cu).\r\nMoi team phai mang dung avatar thi logo moi hien trong phong.\r\n\r\n${guide}\r\n`) });
      const url = URL.createObjectURL(buildZip(files));
      const a = document.createElement("a");
      a.href = url;
      a.download = `logo-avatar-phong-${slot}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      const missing = seats.length - entries.length;
      const small = entries.filter((e) => !e.logo.hd).length;
      toast.success(`Đã tải ${entries.length} logo phòng ${slot}${missing ? ` · ${missing} team chưa có logo` : ""}${small ? ` · ${small} logo là bản nhỏ (team gửi trước khi có bản nét)` : ""}.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không tạo được file ZIP.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="space-y-3 border-t border-border pt-4">
      <h4 className="font-semibold">Bảng phòng & team thi đấu theo khung giờ</h4>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Khung giờ">
        {LIVE_TIME_SLOTS.map((s) => {
          const n = teamsForSlot(teams, s).length;
          return (
            <button key={s} type="button" role="tab" aria-selected={slot === s} onClick={() => setSlot(s)}
              className={cn("rounded-full border px-3 py-1 font-display text-base font-bold transition-all",
                slot === s ? "border-primary bg-primary text-primary-foreground shadow-neon" : "border-border text-foreground hover:border-primary/60")}>
              {s} <span className="text-xs opacity-80">({n})</span>
            </button>
          );
        })}
      </div>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có team nào ở khung giờ {slot}.</p> : (
        <ol className="divide-y divide-border">
          {rows.map((r, i) => {
            const t = byId.get(r.id);
            return (
              <li key={r.id} className="flex items-center gap-2 py-2">
                <span className="w-7 shrink-0 text-center font-display text-lg font-bold text-primary">{String(r.no).padStart(2, "0")}</span>
                <div className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-muted">{t?.logo && <img src={t.logo} alt="" className="size-full object-contain" />}</div>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold leading-tight">{r.gameName}</p>
                  <p className="text-xs text-muted-foreground">Ngắn: {r.displayName} · {r.avatar ? `Avatar ${r.avatar.name} · ${r.avatar.code}` : "Dự bị"}{t?.revoked ? " · Đã thu hồi link" : ""}</p>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Đưa ${r.gameName} lên`} disabled={!!busy || i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button variant="ghost" size="icon" aria-label={`Đưa ${r.gameName} xuống`} disabled={!!busy || i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                {t && !t.revoked && <Button variant="ghost" size="icon" title="Thu hồi link" aria-label={`Thu hồi link ${r.gameName}`} disabled={!!busy} onClick={() => onRevoke(r.id)}><Unlink /></Button>}
                <Button variant="ghost" size="icon" className="text-destructive" aria-label={`Xoá ${r.gameName} khỏi ${slot}`} disabled={!!busy} onClick={() => remove(r.id, r.gameName)}>
                  {busy === `del-${r.id}` ? <Loader2 className="animate-spin" /> : <Trash2 />}
                </Button>
              </li>
            );
          })}
        </ol>
      )}
      <p className="text-xs text-muted-foreground">Chỉ admin thấy và tải được bảng này. Dùng mũi tên để sắp xếp: số thứ tự quyết định avatar phải mang.</p>
      <RoomTable slot={slot} rows={rows} />
      <div className="space-y-2 rounded-xl border border-primary/30 p-3">
        <div className="flex items-center gap-3">
          {framePreview ? (
            <img src={framePreview} alt="Khung logo Custom AT kiểu bảng điểm LIVE" width={96} height={96} className="size-24 shrink-0 rounded-md" />
          ) : (
            <div className="size-24 shrink-0 animate-pulse rounded-md bg-muted" />
          )}
          <p className="min-w-0 text-sm font-semibold">Logo trong phòng (ZIP theo mã avatar)</p>
        </div>
        <p className="text-xs text-muted-foreground">Mỗi logo là PNG 1000×1000 tên theo mã avatar của số thứ tự (VD: 01 Andrew → 902000006.png). Chép vào thư mục Free Fire_64_Data\BackPackPics để logo hiện trong phòng.</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Kiểu khung logo">
          {([["custom", "Khung Custom AT"], ["plain", "Chỉ logo (không khung)"]] as const).map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={frame === v} onClick={() => setFrame(v)}
              className={cn("rounded-full border px-3 py-1 text-sm font-semibold", frame === v ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/60")}>{label}</button>
          ))}
        </div>
        <Button variant="ghostNeon" className="w-full" disabled={!!busy || !rows.length} onClick={() => void zip()}>
          {busy === "zip" ? <Loader2 className="animate-spin" /> : <FileArchive />} Tải ZIP logo phòng {slot}
        </Button>
      </div>
      <Button variant="ghost" className="w-full text-destructive" disabled={!!busy} onClick={reset}>
        {busy === "reset" ? <Loader2 className="animate-spin" /> : <RotateCcw />} Làm mới khung giờ {slot} (xoá toàn bộ team của {slot})
      </Button>
    </section>
  );
}
