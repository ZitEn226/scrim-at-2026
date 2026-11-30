import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Copy, Download, FileArchive, Loader2, Lock, Plus, Trash2, Unlock } from "lucide-react";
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
import { nextBoardNumber } from "@/lib/registration/daily-boards";
import { useSiteOrigin } from "@/lib/obs-origin";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";
import { buildZip } from "@/lib/zip";
import { vnDate } from "@/lib/honors/honors";
import { ROOM_AVATARS } from "@/lib/live-match/room-table";
import { RoomTable } from "@/components/reg/RoomTable";
import hubPack from "@/assets/hub/HUB-PIC-goc-can-khop.zip.asset.json";
import mapTeam from "@/assets/hub/MapTeamBG-preserved.png.asset.json";
import scoreboardBackground from "@/assets/hub/ScoreboardBackground.png.asset.json";
import scoreboardTab from "@/assets/hub/ScoreboardTab.png.asset.json";

type Board = LogoBoard & { entries: LogoEntry[] };

export function RegistrationBoardsAdmin({ initialKind = "thuong" }: { initialKind?: "giai" | "thuong" }) {
  const slots = useSlotCodes();
  const q = useQuery({ queryKey: ["admin-logo-boards"], queryFn: () => listAdminLogoBoardsFn(), refetchInterval: 20_000 });
  const [kind, setKind] = useState<"giai" | "thuong">(initialKind);
  const [playDate, setPlayDate] = useState(vnDate());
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

  const addBoard = (slot: string, boards: Board[]) => run(`add-${slot}`, async () => {
    const boardNo = nextBoardNumber(boards);
    const result = await createLogoBoardFn({ data: {
      title: `${slot} ${kind === "giai" ? "PG" : "PT"} - Bảng ${boardNo}`,
      timeSlot: slot,
      seats: kind === "giai" ? 15 : 12,
      isOpen: true,
      kind,
      boardNo,
      playDate,
    } });
    toast.success(`Đã thêm B${result.boardNo} cho ${slot}.`);
  });

  const toggle = (b: Board) => run(b.id, () => updateLogoBoardFn({ data: {
    id: b.id, title: b.title, timeSlot: b.timeSlot, seats: b.seats,
    isOpen: !b.isOpen, kind: b.kind, boardNo: b.boardNo, playDate: b.playDate,
  } }), b.isOpen ? `Đã đóng B${b.boardNo}.` : `Đã mở B${b.boardNo}; người chơi có thể đăng ký.`);

  const zip = (b: Board) => run(`zip-${b.id}`, async () => {
    const { renderRoomLogo, roomLogoFileName } = await import("@/lib/live-match/room-logos");
    const files = await Promise.all(b.entries.flatMap((e, i) => e.logo ? [{ e, i }] : []).map(async ({ e, i }) => ({
      name: roomLogoFileName(i + 1) ?? logoFileName(i + 1, e.teamName, "png"),
      data: await renderRoomLogo(e.logo ?? "", "custom"),
    })));
    const ids = b.entries.map((e, i) => `${String(i + 1).padStart(2, "0")}\t${e.teamName}\t${e.gameIds.join(", ")}\tZalo: ${e.zaloName || "-"}`).join("\n");
    files.push({ name: "danh-sach.txt", data: new TextEncoder().encode(ids) });
    const url = URL.createObjectURL(buildZip(files));
    const a = document.createElement("a");
    a.href = url;
    a.download = `logo-${b.title}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });

  const codeZip = (b: Board) => run(`code-${b.id}`, async () => {
    const json = await boardNameCodeFn({ data: { boardId: b.id } });
    const url = URL.createObjectURL(buildZip([{ name: "PlayerNameOverwrite.json", data: new TextEncoder().encode(json) }]));
    const a = document.createElement("a");
    a.href = url;
    a.download = `code-ten-${b.title}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });

  const visible = (q.data ?? []).filter((b) => b.kind === kind && b.playDate === playDate);

  return (
    <>
      <div className="flex flex-wrap items-end gap-2">
        <Button variant={kind === "giai" ? "neon" : "ghostNeon"} onClick={() => setKind("giai")}>Phòng giải</Button>
        <Button variant={kind === "thuong" ? "neon" : "ghostNeon"} onClick={() => setKind("thuong")}>Phòng thường</Button>
        <label className="ms-auto space-y-1 text-xs text-muted-foreground">
          Ngày bắn
          <Input aria-label="Ngày bắn" type="date" value={playDate} onChange={(e) => setPlayDate(e.target.value)} />
        </label>
      </div>
      <Panel title="Link đăng ký" action={<Button type="button" variant="ghostNeon" size="sm" onClick={() => { void navigator.clipboard.writeText(link); toast.success("Đã chép link."); }}><Copy /> Chép link</Button>}>
        <p className="break-all font-mono text-sm">{link}</p>
      </Panel>
      <div className="grid gap-4 border-y border-border py-4 sm:grid-cols-[150px_minmax(0,1fr)]">
        <div>
          <div className="relative h-64 overflow-hidden rounded-md border border-border">
            <img src={scoreboardBackground.url} alt="ScoreboardBackground đỏ than với các hàng nghiêng kiểu bảng LIVE" width={939} height={1675} className="h-full w-full object-cover" />
            <img src={scoreboardTab.url} alt="" width={169} height={22} className="absolute left-[2.5%] top-[3%] h-auto w-[44%]" />
          </div>
          <p className="mt-1 text-center text-xs text-muted-foreground">ScoreboardBackground + ScoreboardTab</p>
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-4">
          <div>
            <p className="mb-1 text-xs text-muted-foreground">ScoreboardTab</p>
            <div className="w-fit rounded-md border border-border bg-background/60 p-3"><img src={scoreboardTab.url} alt="ScoreboardTab vàng nghiêng mới" width={169} height={22} className="h-auto w-40" /></div>
          </div>
          <div>
            <p className="mb-1 text-xs text-muted-foreground">MapTeamBG</p>
            <img src={mapTeam.url} alt="Khung HUB PIC MapTeamBG cân đối" width={292} height={122} className="w-48 max-w-full" />
          </div>
          <Button variant="ghostNeon" size="sm" className="w-fit" asChild><a href={hubPack.url} download="HUB-PIC-goc-can-khop.zip"><Download /> Tải HUB PIC</a></Button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card/40 px-4 py-3 text-sm">
        <span><b>B1 cố định mỗi ngày.</b> Chỉ cần thêm B2, B3 khi bảng đầu gần đủ.</span>
        <span className="text-xs text-muted-foreground">Tự chốt trước 5 phút · Admin đóng/mở lại bất cứ lúc nào</span>
      </div>
      {q.isLoading && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải…</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        {slots.map((slot) => {
          const boards = visible.filter((b) => b.timeSlot === slot).sort((a, b) => a.boardNo - b.boardNo);
          return (
            <Panel key={slot} title={`${slot} · ${boards.length} bảng`} action={
              <Button type="button" size="sm" variant="neon" disabled={busy === `add-${slot}`} onClick={() => void addBoard(slot, boards)}>
                {busy === `add-${slot}` ? <Loader2 className="animate-spin" /> : <Plus />} Thêm bảng
              </Button>
            }>
              {!boards.length ? <p className="text-sm text-muted-foreground">B1 sẽ tự xuất hiện sau khi tải lại.</p> : (
                <div className="space-y-2">
                  {boards.map((b) => (
                    <details key={b.id} className="group rounded-lg border border-border bg-background/40">
                      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-3">
                        <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
                        <span className="font-display text-lg font-bold">B{b.boardNo}</span>
                        <span className="text-sm text-muted-foreground">{b.count}/{b.seats} team</span>
                        <span className={`ms-auto text-xs ${b.isOpen ? "text-primary" : "text-destructive"}`}>{b.isOpen ? (b.registrationOverride ? "Admin đã mở lại" : "Đang nhận") : "Đã đóng"}</span>
                      </summary>
                      <div className="border-t border-border p-3">
                        <div className="mb-3 flex flex-wrap gap-2">
                          <Button type="button" size="sm" variant="ghostNeon" disabled={busy === b.id} onClick={() => void toggle(b)}>
                            {b.isOpen ? <><Lock /> Đóng nhận</> : <><Unlock /> Mở nhận</>}
                          </Button>
                          {b.kind === "giai" && <>
                            <Button type="button" size="sm" variant="ghostNeon" disabled={!b.entries.length || busy === `zip-${b.id}`} onClick={() => void zip(b)}>
                              {busy === `zip-${b.id}` ? <Loader2 className="animate-spin" /> : <FileArchive />} ZIP logo
                            </Button>
                            <Button type="button" size="sm" variant="ghostNeon" disabled={!b.entries.length || busy === `code-${b.id}`} onClick={() => void codeZip(b)}><FileArchive /> ZIP code tên</Button>
                          </>}
                          {b.boardNo > 1 && <Button type="button" size="icon" variant="ghost" aria-label={`Xoá B${b.boardNo}`} onClick={() => { if (confirm(`Xoá B${b.boardNo} và toàn bộ đăng ký?`)) void run(b.id, () => deleteLogoBoardFn({ data: { id: b.id } }), "Đã xoá bảng."); }}><Trash2 /></Button>}
                        </div>
                        {!b.entries.length ? <p className="text-sm text-muted-foreground">Chưa có team đăng ký.</p> : (
                          <ul className="grid gap-2 sm:grid-cols-2">
                            {b.entries.map((e, i) => (
                              <li key={e.id} className="flex items-center gap-2 rounded-lg border border-border p-2">
                                <span className="w-6 text-center font-display font-bold text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                                {e.logo ? <img src={e.logo} alt={`Logo ${e.teamName}`} className="size-10 rounded-full object-cover" /> : <span className="size-10 rounded-full bg-muted" />}
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-semibold">{e.teamName}</div>
                                  <div className="truncate font-mono text-xs text-muted-foreground">{e.gameIds.join(" · ") || "Chưa có ID"}</div>
                                </div>
                                <Button type="button" variant="ghost" size="icon" aria-label={`Xoá ${e.teamName}`} onClick={() => void run(e.id, () => {
                                  if (b.kind === "giai") {
                                    const teamId = e.id.split(":")[1];
                                    if (!teamId) throw new Error("Không thấy đội");
                                    return removeTournamentEntryFn({ data: { boardId: b.id, teamId } });
                                  }
                                  return deleteLogoEntryFn({ data: { id: e.id } });
                                })}><Trash2 /></Button>
                              </li>
                            ))}
                          </ul>
                        )}
                        {b.kind === "giai" && <details className="mt-3 border-t border-border pt-3">
                          <summary className="cursor-pointer text-sm font-semibold text-primary">Bảng logo · {slot} B{b.boardNo}</summary>
                          <div className="mt-3"><RoomTable slot={`${slot} B${b.boardNo}`} playDate={b.playDate} rows={b.entries.map((e, i) => ({ id: e.id, no: i + 1, gameName: e.gameName || e.teamName, displayName: e.teamName, avatar: ROOM_AVATARS[i] ?? null }))} /></div>
                        </details>}
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </Panel>
          );
        })}
      </div>
    </>
  );
}
