import { useState } from "react";
import { AlertTriangle, Check, Copy, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Panel } from "@/components/AppNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BOARD_KINDS, KIND_LABEL, slotClock, slotMinutes, type BoardKind } from "@/lib/zalo/boards";
import { addBoxFn, deleteBoxFn, setBoxEnabledFn, type getBoardsPanelFn } from "@/lib/zalo/boards.functions";
import { cn } from "@/lib/utils";

type Box = Awaited<ReturnType<typeof getBoardsPanelFn>>["boxes"][number];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Có lỗi, thử lại.");

function BoxRow({ box, label, onChange }: { box: Box; label: string; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); onChange(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); } };
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-md border border-border px-2.5 py-2 text-sm">
      <span className="font-display font-bold">{label}</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{box.name || box.link || "(chưa có link)"}</span>
      {box.resolve_error ? (
        <span className="inline-flex items-center gap-1 text-[11px] text-destructive" title={box.resolve_error}><AlertTriangle className="size-3.5" /> {box.resolve_error}</span>
      ) : box.group_id ? (
        <span className="inline-flex items-center gap-1 text-[11px] text-primary"><Check className="size-3.5" /> Bot đã nhận</span>
      ) : (
        <span className="text-[11px] text-muted-foreground">Chờ bot đọc link (≤ 1 phút)</span>
      )}
      {box.link && <Button size="icon" variant="ghost" className="size-8" aria-label="Sao chép link box" onClick={() => void navigator.clipboard.writeText(box.link).then(() => toast.success("Đã sao chép link box."))}><Copy /></Button>}
      <Button size="sm" variant={box.enabled ? "neon" : "outline"} disabled={busy} onClick={() => void run(() => setBoxEnabledFn({ data: { id: box.id, enabled: !box.enabled } }))}>{box.enabled ? "Đang bật" : "Đã tắt"}</Button>
      <Button size="icon" variant="ghost" className="size-8" aria-label="Xoá box khỏi danh sách" disabled={busy} onClick={() => { if (confirm("Bỏ box này khỏi danh sách? (Bot vẫn ở trong nhóm Zalo, chỉ thôi làm việc ở đây.)")) void run(() => deleteBoxFn({ data: { id: box.id } })); }}><Trash2 /></Button>
    </li>
  );
}

/** Main boxes (bills, admin replies, board posts) and the ID/password box of every board. */
export function BoxesPanel({ boxes, onChange }: { boxes: Box[]; onChange: () => void }) {
  const mains = boxes.filter((b) => b.role === "main");
  const commands = boxes.filter((b) => b.role === "command");
  const scores = boxes.filter((b) => b.role === "score");
  const rooms = boxes.filter((b) => b.role === "room").sort((a, b) => slotMinutes(a.time_slot ?? "") - slotMinutes(b.time_slot ?? "") || (a.board_no ?? 0) - (b.board_no ?? 0));
  const [mainLink, setMainLink] = useState("");
  const [commandLink, setCommandLink] = useState("");
  const [room, setRoom] = useState<{ kind: BoardKind; slot: string; boardNo: number; link: string }>({ kind: "giai", slot: "20H", boardNo: 1, link: "" });
  const [busy, setBusy] = useState("");
  const add = async (what: string, data: Parameters<typeof addBoxFn>[0]["data"], done: () => void) => {
    setBusy(what);
    try { await addBoxFn({ data }); toast.success("Đã thêm box — bot đọc link trong vòng 1 phút."); done(); onChange(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel title={`2 · Box chính (${mains.length})`}>
        <p className="mb-3 text-xs text-muted-foreground">
          Box chính là nơi người chơi gửi bill/chat. Admin <b>reply</b> tin của họ bằng <code>AT 13H B1 25K</code> → bảng mới gửi tới tất cả box chính. Thêm bao nhiêu box chính cũng được. Cách nhanh nhất: vào box đó trên Zalo, gõ <code>/boxchinh</code>.
        </p>
        <ul className="mb-3 space-y-1.5">{mains.map((b) => <BoxRow key={b.id} box={b} label="Box chính" onChange={onChange} />)}</ul>
        <p className="mb-1.5 mt-4 text-xs text-muted-foreground"><b>Box tính điểm</b>: mọi người gõ <code>/td + ID game</code> để tự tính điểm bằng lượt miễn phí. Vào box đó trên Zalo, admin gõ <code>/boxtinhdiem</code>.</p>
        <ul className="mb-3 space-y-1.5">{scores.map((b) => <BoxRow key={b.id} box={b} label="Box tính điểm" onChange={onChange} />)}</ul>
        {!scores.length && <p className="mb-3 text-xs text-booyah">Chưa có box tính điểm.</p>}
        {!mains.length && <p className="mb-3 text-xs text-booyah">Chưa có box chính: tạm thời bot nhận lệnh reply ở mọi box (trừ box ID-MK).</p>}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add("main", { role: "main", link: mainLink.trim() }, () => setMainLink("")); }}>
          <Input value={mainLink} onChange={(e) => setMainLink(e.target.value)} placeholder="Link mời box chính: https://zalo.me/g/…" />
          <Button variant="neon" size="sm" disabled={!!busy || !mainLink.trim()}>{busy === "main" ? <Loader2 className="animate-spin" /> : <Plus />} Thêm</Button>
        </form>
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="font-display font-bold">Box lệnh admin ({commands.length})</h3>
          <p className="mb-2 mt-1 text-xs text-muted-foreground">Vào box điều khiển gõ <code>/boxlenh</code>. Tại đây dùng <code>/bang</code>, <code>/thay</code>, <code>/xoa</code>, <code>/slotao</code>; kết quả xuất hiện ở mọi box chính.</p>
          <ul className="mb-3 space-y-1.5">{commands.map((b) => <BoxRow key={b.id} box={b} label="Box lệnh" onChange={onChange} />)}</ul>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add("command", { role: "command", link: commandLink.trim() }, () => setCommandLink("")); }}>
            <Input value={commandLink} onChange={(e) => setCommandLink(e.target.value)} placeholder="Link box lệnh admin" />
            <Button variant="neon" size="sm" disabled={!!busy || !commandLink.trim()}>{busy === "command" ? <Loader2 className="animate-spin" /> : <Plus />} Thêm</Button>
          </form>
        </div>
      </Panel>

      <Panel title={`3 · Box ID-MK từng bảng (${rooms.length})`}>
        <p className="mb-3 text-xs text-muted-foreground">
          Mỗi bảng (khung giờ + số bảng + phòng giải/phòng thường) có <b>1 box ID-MK riêng</b>, dùng lại mỗi ngày. Link box này tự nằm cuối tin bảng. Ai xin vào box mà đúng người đã đăng ký bảng đó thì bot tự duyệt. Cách nhanh: vào box đó, gõ <code>/boxidmk 20H B1 25K</code>.
        </p>
        {BOARD_KINDS.map((k) => {
          const list = rooms.filter((r) => r.kind === k);
          return (
            <div key={k} className="mb-3">
              <div className="mb-1 font-display text-xs font-bold uppercase text-muted-foreground">{KIND_LABEL[k]}</div>
              {list.length ? <ul className="space-y-1.5">{list.map((b) => <BoxRow key={b.id} box={b} label={`${slotClock(b.time_slot ?? "")} B${b.board_no}`} onChange={onChange} />)}</ul> : <p className="text-xs text-muted-foreground">Chưa có box ID-MK nào.</p>}
            </div>
          );
        })}
        <form className="grid gap-2 sm:grid-cols-[auto_6rem_5rem_minmax(0,1fr)_auto]" onSubmit={(e) => { e.preventDefault(); void add("room", { role: "room", link: room.link.trim(), kind: room.kind, slot: room.slot, boardNo: room.boardNo }, () => setRoom((r) => ({ ...r, link: "" }))); }}>
          <div className="flex gap-1">
            {BOARD_KINDS.map((k) => <Button key={k} type="button" size="sm" variant={room.kind === k ? "neon" : "outline"} onClick={() => setRoom((r) => ({ ...r, kind: k }))}>{k === "giai" ? "Giải" : "Thường"}</Button>)}
          </div>
          <Input value={room.slot} onChange={(e) => setRoom((r) => ({ ...r, slot: e.target.value }))} placeholder="20H" aria-label="Khung giờ" />
          <Input type="number" min={1} max={30} value={room.boardNo} onChange={(e) => setRoom((r) => ({ ...r, boardNo: Number(e.target.value) || 1 }))} aria-label="Số bảng" />
          <Input value={room.link} onChange={(e) => setRoom((r) => ({ ...r, link: e.target.value }))} placeholder="Link mời box ID-MK" aria-label="Link box ID-MK" />
          <Button variant="neon" size="sm" disabled={!!busy || !room.link.trim()} className={cn("whitespace-nowrap")}>{busy === "room" ? <Loader2 className="animate-spin" /> : <Plus />} Lưu</Button>
        </form>
      </Panel>
    </div>
  );
}
