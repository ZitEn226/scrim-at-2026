import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BookOpen, Copy, Loader2, Plus, Save, Send, Terminal, Trash2, Users } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

import { AdminPage, Panel } from "@/components/AppNav";
import { BotConnection } from "@/components/zalo/BotConnection";
import { PayQrPanel } from "@/components/zalo/PayQrPanel";
import { ReminderPanel } from "@/components/zalo/ReminderPanel";
import { BoxesPanel } from "@/components/zalo/BoxesPanel";
import { TurnsPanel } from "@/components/scoring/TurnsPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireAdminRoute } from "@/lib/admin/guard";
import { vnDate } from "@/lib/honors/honors";
import { BOARD_KINDS, DEFAULT_TEMPLATES, KIND_LABEL, boardMessage, memberCode, slotClock, slotMinutes, type BoardKind, type BoardTemplates } from "@/lib/zalo/boards";
import { addEntryFn, createBoardFn, deleteBoardFn, getBoardsPanelFn, moveEntryFn, postBoardFn, removeEntryFn, saveTemplatesFn, setGroupEnabledFn, updateBoardFn, updateEntryFn } from "@/lib/zalo/boards.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/bang-zalo")({
  beforeLoad: requireAdminRoute,
  head: () => ({ meta: [
    { title: "Bot Zalo — Custom AT Control" },
    { name: "description", content: "Bot Zalo Custom AT: box chính, box ID-MK từng bảng, bảng đấu phòng giải 25K và phòng thường 8K, chống phá box, nhắc giờ, /tongtran." },
    { property: "og:title", content: "Bot Zalo — Custom AT Control" },
    { property: "og:description", content: "Quản lý bot Zalo: box, bảng đấu, chống phá và nhắc giờ cho Custom AT." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: BoardsTab,
});

type PanelData = Awaited<ReturnType<typeof getBoardsPanelFn>>;
type Board = PanelData["boards"][number];
type Group = PanelData["groups"][number];

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Có lỗi, thử lại.");
const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Đã sao chép bảng."), () => toast.error("Không sao chép được."));

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1", className)}>
      <span className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function BoardsTab() {
  const [date, setDate] = useState("");
  useEffect(() => setDate(vnDate()), []);
  const qc = useQueryClient();
  const panel = useQuery({ queryKey: ["boards-panel", date], queryFn: () => getBoardsPanelFn({ data: { date } }), enabled: !!date, refetchInterval: 8_000 });
  const refresh = () => qc.invalidateQueries({ queryKey: ["boards-panel", date] });
  const d = panel.data;

  const bySlot = useMemo(() => {
    const out: Record<BoardKind, Board[]> = { giai: [], thuong: [] };
    for (const b of d?.boards ?? []) out[b.kind as BoardKind].push(b);
    for (const k of BOARD_KINDS) out[k].sort((a, b) => slotMinutes(a.time_slot) - slotMinutes(b.time_slot) || a.board_no - b.board_no);
    return out;
  }, [d]);

  return (
    <AdminPage wide kicker="Zalo" title="Bot" accent="Zalo" intro={<>Người chơi gửi bill trong <b>box chính</b> → admin <b>reply</b> tin đó bằng <code className="rounded bg-muted px-1">AT 13H B1 25K</code> (25K = phòng giải, 8K = phòng thường) → bot gửi bảng kèm link <b>box ID-MK</b> của bảng → người đã đăng ký xin vào box thì bot tự duyệt và nhắn riêng link đăng ký tên team, logo, code tên → trước giờ bắn 1 tiếng bot nhắc → xong 4 trận gõ <code className="rounded bg-muted px-1">/tongtran</code>. <Link to="/huong-dan" hash="guide-bot" className="font-semibold text-primary">Xem hướng dẫn chi tiết →</Link></>}>
      <BotConnection />
      <PayQrPanel />

      {!d ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải…</p>
      ) : (
        <>
          <BoxesPanel boxes={d.boxes} onChange={refresh} />
          <TurnsPanel />
          <ReminderPanel key={JSON.stringify(d.guard)} initial={d.guard} onDone={refresh} />
          <div className="flex flex-wrap items-end gap-3 pt-2">
            <h2 className="font-display text-2xl font-black uppercase">5 · Bảng đấu</h2>
            <Field label="Ngày"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" /></Field>
          </div>
          <NewBoard date={date} onDone={refresh} />
          {BOARD_KINDS.map((k) => (
            <Panel key={k} title={`${KIND_LABEL[k]} ${d.templates[k].price}K`}>
              {!bySlot[k].length ? (
                <p className="text-sm text-muted-foreground">Chưa có bảng. Bot tự tạo khi admin trả lời “… {d.templates[k].price}K”, hoặc bấm “Tạo bảng”.</p>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                  {bySlot[k].map((b) => <BoardCard key={b.id} board={b} groups={d.groups} boxes={d.boxes} onChange={refresh} />)}
                </div>
              )}
            </Panel>
          ))}
          <div className="grid gap-6 xl:grid-cols-2">
            <Templates initial={d.templates} onDone={refresh} />
            <Groups groups={d.groups} onChange={refresh} />
          </div>
          <Members members={d.members} total={d.memberCount} />
          <Commands />
        </>
      )}
    </AdminPage>
  );
}

function NewBoard({ date, onDone }: { date: string; onDone: () => void }) {
  const [kind, setKind] = useState<BoardKind>("giai");
  const [slot, setSlot] = useState("20H");
  const [no, setNo] = useState(1);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try { await createBoardFn({ data: { date, kind, slot, boardNo: no } }); toast.success("Đã tạo bảng."); onDone(); }
    catch (e) { toast.error(errMsg(e)); }
    finally { setBusy(false); }
  };
  return (
    <Panel title="Tạo bảng">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Phòng">
          <div className="flex gap-1">
            {BOARD_KINDS.map((k) => <Button key={k} type="button" size="sm" variant={kind === k ? "neon" : "outline"} onClick={() => setKind(k)}>{KIND_LABEL[k]}</Button>)}
          </div>
        </Field>
        <Field label="Khung giờ"><Input value={slot} onChange={(e) => setSlot(e.target.value)} className="w-28" placeholder="20H" /></Field>
        <Field label="Bảng số"><Input type="number" min={1} max={30} value={no} onChange={(e) => setNo(Number(e.target.value) || 1)} className="w-24" /></Field>
        <Button variant="neon" disabled={busy || !date} onClick={create}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} Tạo bảng</Button>
      </div>
    </Panel>
  );
}

type Box = PanelData["boxes"][number];
function BoardCard({ board, groups, boxes, onChange }: { board: Board; groups: Group[]; boxes: Box[]; onChange: () => void }) {
  const roomBox = boxes.find((x) => x.role === "room" && x.kind === board.kind && x.time_slot === board.time_slot && x.board_no === board.board_no);
  const mains = boxes.filter((x) => x.role === "main" && x.group_id && x.enabled);
  const [h, setH] = useState({ title: board.title, fee: board.fee, prizes: [board.prizes[0] ?? "", board.prizes[1] ?? "", board.prizes[2] ?? ""] as [string, string, string], caster: board.caster, extra: board.extra, seats: board.seats, groupLink: board.group_link });
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (dirty) return;
    setH({ title: board.title, fee: board.fee, prizes: [board.prizes[0] ?? "", board.prizes[1] ?? "", board.prizes[2] ?? ""], caster: board.caster, extra: board.extra, seats: board.seats, groupLink: board.group_link });
  }, [board, dirty]);
  const set = (patch: Partial<typeof h>) => { setH((x) => ({ ...x, ...patch })); setDirty(true); };
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (what: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(what);
    try { await fn(); if (ok) toast.success(ok); onChange(); return true; }
    catch (e) { toast.error(errMsg(e)); return false; }
    finally { setBusy(null); }
  };
  const [group, setGroup] = useState(board.post_group_id);
  const [newTeam, setNewTeam] = useState("");
  const text = boardMessage({ ...h, time_slot: board.time_slot, board_no: board.board_no, group_link: h.groupLink || roomBox?.link || "" }, board.entries);
  const approved = board.entries.filter((e) => e.approved_at).length;

  return (
    <div className="space-y-3 rounded-xl border border-border bg-background/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-xl font-black">{slotClock(board.time_slot)} · B{board.board_no}</span>
        <span className="text-xs text-muted-foreground">{board.entries.length}/{board.seats} team · {approved} đã vào box</span>
        <Button className="ml-auto" size="icon" variant="ghost" aria-label="Xoá bảng" disabled={!!busy} onClick={() => { if (confirm("Xoá cả bảng này?")) void run("del", () => deleteBoardFn({ data: { id: board.id } }), "Đã xoá bảng."); }}><Trash2 /></Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label="Tiêu đề" className="col-span-2"><Input value={h.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="Phí"><Input value={h.fee} onChange={(e) => set({ fee: e.target.value })} /></Field>
        <Field label="BLV"><Input value={h.caster} onChange={(e) => set({ caster: e.target.value })} /></Field>
        <Field label="Dòng phụ" className="col-span-2"><Input value={h.extra} onChange={(e) => set({ extra: e.target.value })} /></Field>
        <div className="col-span-2 grid grid-cols-3 gap-2">
          {(["🥇", "🥈", "🥉"] as const).map((m, i) => (
            <Field key={m} label={`Giải ${m}`}><Input value={h.prizes[i]} onChange={(e) => { const p = [...h.prizes] as [string, string, string]; p[i] = e.target.value; set({ prizes: p }); }} /></Field>
          ))}
        </div>
        <Field label="Số slot"><Input type="number" min={1} max={30} value={h.seats} onChange={(e) => set({ seats: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })} /></Field>
        <Field label={roomBox ? "Box ID-MK: đã có (đổi ở mục 3)" : "⚠️ Chưa có box ID-MK"}><Input value={h.groupLink} placeholder={roomBox?.link || "Thêm ở mục 3 hoặc gõ /boxidmk"} onChange={(e) => set({ groupLink: e.target.value })} title="Để trống = dùng box ID-MK của bảng (mục 3). Chỉ điền khi hôm nay muốn dùng link khác." /></Field>
      </div>
      {dirty && (
        <div className="flex gap-2">
          <Button size="sm" variant="neon" disabled={!!busy} onClick={async () => { if (await run("save", () => updateBoardFn({ data: { id: board.id, ...h } }), "Đã lưu bảng.")) setDirty(false); }}>{busy === "save" ? <Loader2 className="animate-spin" /> : <Save />} Lưu thông tin bảng</Button>
          <Button size="sm" variant="ghost" onClick={() => setDirty(false)}>Huỷ</Button>
        </div>
      )}

      <ol className="space-y-1">
        {Array.from({ length: board.seats }, (_, i) => i + 1).map((seat) => {
          const e = board.entries.find((x) => x.seat === seat);
          return <EntryRow key={seat} seat={seat} entry={e} max={board.seats} busy={!!busy} run={run} />;
        })}
      </ol>
      <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); if (newTeam.trim()) void run("add", () => addEntryFn({ data: { boardId: board.id, teamName: newTeam.trim() } }), "Đã thêm team.").then((ok) => ok && setNewTeam("")); }}>
        <Input value={newTeam} onChange={(e) => setNewTeam(e.target.value)} placeholder="Thêm team bằng tay" maxLength={40} />
        <Button size="sm" variant="outline" disabled={!!busy || !newTeam.trim()}><Plus /> Thêm</Button>
      </form>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <Button size="sm" variant="outline" onClick={() => copy(text)}><Copy /> Sao chép bảng</Button>
        <select className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Box để gửi bảng">
          <option value="">— Chọn box gửi bảng —</option>
          {mains.map((m) => <option key={m.id} value={m.group_id!}>⭐ Box chính: {m.name || m.group_id}</option>)}
          {roomBox?.group_id && <option value={roomBox.group_id}>🔑 Box ID-MK của bảng này</option>}
          {groups.filter((g) => g.enabled && !boxes.some((x) => x.group_id === g.group_id)).map((g) => <option key={g.group_id} value={g.group_id}>{g.name || g.group_id}</option>)}
        </select>
        <Button size="sm" variant="neon" disabled={!!busy || !group} onClick={() => void run("post", () => postBoardFn({ data: { id: board.id, groupId: group } }), "Bot sẽ gửi bảng vào box trong vài giây.")}><Send /> Gửi lại bảng</Button>
      </div>
      <details>
        <summary className="cursor-pointer text-xs text-muted-foreground">Xem trước tin nhắn</summary>
        <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-xs">{text}</pre>
      </details>
    </div>
  );
}

function EntryRow({ seat, entry, max, busy, run }: { seat: number; entry: Board["entries"][number] | undefined; max: number; busy: boolean; run: (what: string, fn: () => Promise<unknown>, ok?: string) => Promise<boolean> }) {
  const [name, setName] = useState(entry?.team_name ?? "");
  const [uid, setUid] = useState(entry?.zalo_uid ?? "");
  useEffect(() => { setName(entry?.team_name ?? ""); setUid(entry?.zalo_uid ?? ""); }, [entry?.team_name, entry?.zalo_uid]);
  if (!entry) return <li className="flex items-center gap-2 text-sm text-muted-foreground"><span className="w-7 text-right font-mono">{String(seat).padStart(2, "0")}</span><span className="opacity-60">— trống —</span></li>;
  const changed = name.trim() !== entry.team_name || uid.trim() !== (entry.zalo_uid ?? "");
  return (
    <li className="flex items-center gap-1.5 text-sm">
      <span className="w-7 text-right font-mono text-muted-foreground">{String(seat).padStart(2, "0")}</span>
      <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8 flex-1" maxLength={40} aria-label={`Tên team số ${seat}`} />
      <Input value={uid} onChange={(e) => setUid(e.target.value)} className="h-8 w-32 font-mono text-xs" placeholder="ID Zalo" aria-label={`ID Zalo team số ${seat}`} title={entry.zalo_name ? `Người đăng ký: ${entry.zalo_name}` : undefined} />
      <span className={cn("w-16 shrink-0 text-center text-[10px] font-bold uppercase", entry.is_virtual ? "text-booyah" : entry.link_sent_at ? "text-primary" : entry.approved_at ? "text-chrome" : "text-muted-foreground")} title={entry.memberNo ? memberCode(entry.memberNo) : undefined}>
        {entry.is_virtual ? "Slot ảo" : entry.link_sent_at ? "Đã gửi link" : entry.approved_at ? "Đã vào box" : entry.memberNo ? memberCode(entry.memberNo) : "Chờ"}
      </span>
      {changed && <Button size="icon" variant="neon" className="size-8" aria-label="Lưu" disabled={busy} onClick={() => void run("edit", () => updateEntryFn({ data: { id: entry.id, teamName: name.trim(), zaloUid: uid.trim() } }), "Đã sửa.")}><Save /></Button>}
      <Button size="icon" variant="ghost" className="size-8" aria-label="Lên" disabled={busy || seat === 1} onClick={() => void run("mv", () => moveEntryFn({ data: { id: entry.id, seat: seat - 1 } }))}><ArrowUp /></Button>
      <Button size="icon" variant="ghost" className="size-8" aria-label="Xuống" disabled={busy || seat === max} onClick={() => void run("mv", () => moveEntryFn({ data: { id: entry.id, seat: seat + 1 } }))}><ArrowDown /></Button>
      <Button size="icon" variant="ghost" className="size-8" aria-label="Xoá team" disabled={busy} onClick={() => { if (confirm(`Xoá ${entry.team_name} khỏi bảng?`)) void run("rm", () => removeEntryFn({ data: { id: entry.id } }), "Đã xoá team."); }}><Trash2 /></Button>
    </li>
  );
}

function Templates({ initial, onDone }: { initial: BoardTemplates; onDone: () => void }) {
  const [t, setT] = useState<BoardTemplates>(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: BoardKind, patch: Partial<BoardTemplates[BoardKind]>) => setT((x) => ({ ...x, [k]: { ...x[k], ...patch } }));
  const save = async () => {
    setBusy(true);
    try { await saveTemplatesFn({ data: t }); toast.success("Đã lưu mẫu bảng (áp dụng cho bảng mới)."); onDone(); }
    catch (e) { toast.error(errMsg(e)); }
    finally { setBusy(false); }
  };
  return (
    <Panel title="Mẫu bảng mặc định" action={<div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setT(DEFAULT_TEMPLATES)}>Mặc định</Button><Button size="sm" variant="neon" disabled={busy} onClick={save}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Lưu</Button></div>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {BOARD_KINDS.map((k) => (
          <div key={k} className="space-y-2 rounded-lg border border-border p-3">
            <div className="font-display text-sm font-bold uppercase">{KIND_LABEL[k]}</div>
            <Field label="Giá admin gõ (K)"><Input type="number" min={1} max={999} value={t[k].price} onChange={(e) => set(k, { price: Number(e.target.value) || 1 })} /></Field>
            <Field label="Tiêu đề"><Input value={t[k].title} onChange={(e) => set(k, { title: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Phí"><Input value={t[k].fee} onChange={(e) => set(k, { fee: e.target.value })} /></Field>
              <Field label="Số slot"><Input type="number" min={1} max={30} value={t[k].seats} onChange={(e) => set(k, { seats: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })} /></Field>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => <Field key={i} label={`Giải ${i + 1}`}><Input value={t[k].prizes[i]} onChange={(e) => { const p = [...t[k].prizes] as [string, string, string]; p[i] = e.target.value; set(k, { prizes: p }); }} /></Field>)}
            </div>
            <Field label="BLV"><Input value={t[k].caster} onChange={(e) => set(k, { caster: e.target.value })} /></Field>
            <Field label="Dòng phụ"><Input value={t[k].extra} onChange={(e) => set(k, { extra: e.target.value })} /></Field>
            <Field label="Khung giờ quảng cáo trên ảnh bảng điểm /td (cách nhau bằng dấu -)"><Input value={t[k].slots} maxLength={200} placeholder={k === "giai" ? "VD: 10H-13H-15H-20H-22H" : "VD: 10H-1H-1H CPR-3H"} onChange={(e) => set(k, { slots: e.target.value })} /></Field>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Groups({ groups, onChange }: { groups: Group[]; onChange: () => void }) {
  const toggle = async (g: Group) => {
    try { await setGroupEnabledFn({ data: { groupId: g.group_id, enabled: !g.enabled } }); onChange(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Panel title={`Box bot đang ở (${groups.length})`}>
      {!groups.length ? <p className="text-sm text-muted-foreground">Bật bot, thêm bot vào các box (làm phó nhóm để duyệt người vào). Box hiện ở đây khi bot thấy tin nhắn.</p> : (
        <ul className="max-h-96 space-y-1 overflow-auto text-sm">
          {groups.map((g) => (
            <li key={g.group_id} className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5">
              <span className="min-w-0 flex-1 truncate">{g.name || g.group_id}</span>
              <Button size="sm" variant={g.enabled ? "neon" : "outline"} onClick={() => void toggle(g)}>{g.enabled ? "Đang bật" : "Đã tắt"}</Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Members({ members, total }: { members: PanelData["members"]; total: number }) {
  return (
    <Panel title={`ID thành viên Zalo (${total})`}>
      <p className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Users className="size-3.5" /> Mỗi tài khoản Zalo có một ID riêng, dù ở nhiều box. Người chơi gõ /id để xem ID của mình.</p>
      {!members.length ? <p className="text-sm text-muted-foreground">Chưa có ai.</p> : (
        <div className="grid gap-1 text-sm sm:grid-cols-2 xl:grid-cols-3">
          {members.map((m) => (
            <div key={m.uid} className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5">
              <span className="font-mono font-bold text-primary">{memberCode(m.member_no)}</span>
              <span className="min-w-0 flex-1 truncate">{m.display_name || "(chưa có tên)"}</span>
              <span className="text-[11px] text-muted-foreground">{m.group_ids.length} box</span>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function Commands() {
  const rows: [string, string][] = [
    ["Reply bill: AT 13H B1 25K", "Admin: xếp team ngay. Bảng chỉ tự gửi nếu khung đã bật /autobang và chưa qua mốc tên khung +8 phút."],
    ["/autobang 18H · /autobang 18H,20H", "Admin, box lệnh: gửi ngay mọi bảng của một hoặc nhiều khung từ lúc bật; 18H tự dừng từ 18:08. Bảng thêm sau cũng được áp dụng."],
    ["/stopautobang", "Admin, box lệnh: dừng tự gửi mọi khung hôm nay; /stopautobang 18H,20H chỉ dừng các khung được chọn."],
    ["/them AT,VCA,BCE", "Admin trong box ID-MK: thêm nhiều team thật theo giờ/bảng/loại phòng của box. Hoặc gõ /them AT,VCA,BCE 20H B2 8K để chọn bảng rõ ràng."],
    ["Reply /huy · /huy 13H B1", "Admin, trong box chính: trả lời tin của người chơi để huỷ slot hôm nay của người đó. Có nhiều slot thì ghi rõ giờ/bảng; cũng có thể ghi giá hoặc tên team, VD /huy AT 20H 8K."],
    ["/bang 13H B1 25K", "Admin: gửi lại bảng đó vào box đang chat."],
    ["/xoabang 10H B1 25K, 13H B2 25K", "Admin, box chính/box lệnh: xoá một hoặc nhiều bảng hôm nay, không xoá hồ sơ đội hoặc box Zalo."],
    ["/guiall 10H · /guiall all", "Admin: gửi tất cả bảng khung đó hoặc mọi khung giờ chưa kết thúc vào các box chính, gồm giải/thường."],
    ["/guiall 10H B1 25K, 13H B2 25K", "Admin: gửi các bảng cụ thể còn đang chạy hoặc sắp diễn ra."],
    ["/tongtran", "Admin: gửi ảnh bảng điểm tổng + MVP tổng (sau khi trang LIVE đủ 4 trận). Trong box ID-MK tự hiểu khung giờ; ở box chính gõ /tongtran 20H."],
    ["/boxchinh", "Admin: đặt box đang chat làm box chính."],
    ["/boxtinhdiem", "Admin: đặt box đang chat làm box tính điểm (ai cũng dùng /td ở đó)."],
    ["/td + ID game", "Box tính điểm: ai cũng dùng (trừ 1 lượt miễn phí). Chọn khung giờ → bot gửi ảnh bảng điểm. Box ID-MK: chỉ admin, trưởng/phó nhóm, tự tính đúng khung giờ của box (box 13H → 13:00-15:00)."],
    ["/td ID hqua · hkia · 3ngay · 20/11", "Tính trận của ngày trước: hôm qua, hôm kia, 3 ngày trước, hoặc đúng ngày 20/11 (tối đa 30 ngày)."],
    ["/td ID xoa2 · xoa1,2", "Bỏ trận khỏi bảng điểm: xoa2 = chỉ bỏ trận 2, xoa1,2 = bỏ trận 1 và 2, xoa2-4 = bỏ trận 2, 3, 4. Ghép được với ngày: /td ID hqua xoa1."],
    ["/td ID cpr55", "Champion Rush mốc 55 (số tuỳ chọn): đội đủ mốc được vương miện kích hoạt; phải BOOYAH ở trận sau mới vô địch và nhận vương miện vàng. Ghép được với ngày/xoá trận."],
    ["/diemdanh · /luot", "Ai cũng dùng: điểm danh mỗi ngày +3 lượt tính điểm; xem số lượt. Đăng ký phòng thường +4, phòng giải +8 (cộng dồn)."],
    ["/mualuot", "Người chơi mua 100 lượt giá 10K: bot gửi mã chuyển khoản + QR, người chơi gửi ảnh bill, admin bấm Xác nhận ở mục Lượt tính điểm."],
    ["Reply /congluot · /truluot", "Admin trả lời tin người chơi: /congluot = +100 lượt (gói 10K), /congluot 10 = +10, /truluot 3 = trừ 3."],
    ["/boxidmk 20H B1 25K", "Admin: đặt box đang chat làm box ID-MK của 20:00 bảng 1 phòng giải."],
    ["/kickall → /kickall OK", "Admin, trong box ID-MK: mời hết thành viên ra (trừ trưởng/phó nhóm, admin). Phải gõ OK trong 60 giây."],
    ["/khoabox", "Admin: khoá đổi tên/ảnh box, ghim, ghi chú, bình chọn; bật duyệt thành viên."],
    ["/khoachat · /mochat", "Admin: tắt/mở chat của thành viên."],
    ["/slot", "Ai cũng dùng: xem bảng nào còn chỗ."],
    ["/id", "Ai cũng dùng: xem ID thành viên (AT0001…) và ID Zalo."],
    ["/link (nhắn riêng bot)", "Người chơi: nhận lại link đăng ký tên team, logo, code tên."],
    ["/help", "Danh sách lệnh (admin thấy cả lệnh admin)."],
  ];
  return (
    <Panel title="Lệnh của bot">
      <p className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Terminal className="size-3.5" /> Gõ trong Zalo. <Link to="/huong-dan" hash="guide-bot" className="inline-flex items-center gap-1 font-semibold text-primary"><BookOpen className="size-3.5" /> Hướng dẫn từng bước</Link></p>
      <ul className="grid gap-1.5 text-sm md:grid-cols-2">
        {rows.map(([cmd, what]) => <li key={cmd} className="rounded-md border border-border px-2.5 py-1.5"><code className="font-bold text-primary">{cmd}</code><span className="block text-xs text-muted-foreground">{what}</span></li>)}
      </ul>
    </Panel>
  );
}
