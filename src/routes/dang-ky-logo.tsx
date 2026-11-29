import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, Crop, ImagePlus, Loader2, Plus, Send, Trash2 } from "lucide-react";

import { LogoCropDialog } from "@/components/reg/LogoCropDialog";
import { RegShell } from "@/components/reg/RegShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { boardShortName, groupBoardsBySlot, logoEntryInputSchema } from "@/lib/logo-boards/logo-boards";
import { deleteOwnLogoEntryFn, getOwnLogoEntryFn, listOpenLogoBoardsFn, moveOwnLogoEntryFn, submitLogoEntryFn } from "@/lib/logo-boards/logo-boards.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dang-ky-logo")({
  head: () => ({ meta: [
    { title: "Gửi logo phòng thường — Custom AT" },
    { name: "description", content: "Chọn bảng, gửi logo, tên team và 1–2 ID game cho phòng Custom AT thường." },
    { property: "og:title", content: "Gửi logo phòng thường — Custom AT" },
    { property: "og:description", content: "Chọn đúng bảng và gửi logo team cho phòng Custom AT thường." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: LogoSignupPage,
});

function LogoSignupPage() {
  const boards = useQuery({ queryKey: ["open-logo-boards"], queryFn: () => listOpenLogoBoardsFn(), refetchInterval: 30_000 });
  const [boardId, setBoardId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("");
  const [zaloName, setZaloName] = useState("");
  const [codeNames,setCodeNames] = useState<string[]>(["", ""]);
  const [ids, setIds] = useState<string[]>([""]);
  const [logo, setLogo] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [cropping, setCropping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [access, setAccess] = useState<{ id: string; key: string } | null>(null);
  const [registeredBoard, setRegisteredBoard] = useState<string | null>(null);
  useEffect(() => {
    const saved = localStorage.getItem("at-logo-registration");
    if (!saved) return;
    try {
      const value = JSON.parse(saved) as { id: string; key: string };
      if (typeof value.id !== "string" || typeof value.key !== "string") return;
      void getOwnLogoEntryFn({ data: value }).then((entry) => {
        const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
        if (entry.playDate !== today) { localStorage.removeItem("at-logo-registration"); return; }
        setAccess(value); setRegisteredBoard(entry.boardId); setBoardId(entry.boardId);
        setSlotKey(entry.timeSlot ?? ""); setDone(entry.title);
      }).catch(() => localStorage.removeItem("at-logo-registration"));
    } catch { localStorage.removeItem("at-logo-registration"); }
  }, []);
  const fileRef = useRef<HTMLInputElement>(null);
  const board = boards.data?.find((b) => b.id === boardId) ?? null;
  const groups = groupBoardsBySlot(boards.data ?? []);
  const [slotKey, setSlotKey] = useState<string | null>(null);
  const group = groups.find((g) => (g.slot ?? "") === slotKey) ?? null;
  const formRef = useRef<HTMLFormElement>(null);
  // Only one time slot open: pick it straight away.
  const onlySlot = groups.length === 1 ? (groups[0]?.slot ?? "") : null;
  useEffect(() => { if (slotKey === null && onlySlot !== null) setSlotKey(onlySlot); }, [onlySlot, slotKey]);

  const pickSlot = (key: string) => { setSlotKey(key); if (board && (board.timeSlot ?? "") !== key) setBoardId(null); };
  const pickBoard = (id: string) => {
    setBoardId(id);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const submit = async () => {
    setMsg("");
    if (access) return setMsg("Bạn đã có một bảng. Chọn bảng mới rồi bấm Chuyển bảng, hoặc xoá đăng ký cũ.");
    const parsed = logoEntryInputSchema.safeParse({ boardId, teamName, zaloName, gameIds: ids.map((x) => x.trim()).filter(Boolean), codeNames:codeNames.slice(0,ids.length), logo });
    if (!boardId) return setMsg("Hãy chọn bảng trước.");
    if (!logo) return setMsg("Hãy tải logo team.");
    if (!parsed.success) return setMsg(parsed.error.issues[0]?.message ?? "Thông tin chưa đúng.");
    setBusy(true);
    try {
      const result = await submitLogoEntryFn({ data: parsed.data });
      const saved = { id: result.id, key: result.key };
      setAccess(saved); setRegisteredBoard(result.boardId);
      localStorage.setItem("at-logo-registration", JSON.stringify(saved));
      setDone(board?.title ?? "bảng");
      setTeamName(""); setIds([""]); setLogo(null); setFile(null);
      void boards.refetch();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Không gửi được."); }
    finally { setBusy(false); }
  };
  const changeRegistration = async (remove: boolean) => {
    if (!access || (!remove && !boardId)) return;
    setBusy(true); setMsg("");
    try {
      if (remove) {
        await deleteOwnLogoEntryFn({ data: access });
        setAccess(null); setRegisteredBoard(null); setDone(null); localStorage.removeItem("at-logo-registration");
      } else if (boardId) {
        await moveOwnLogoEntryFn({ data: { ...access, boardId } });
        setRegisteredBoard(boardId); setDone(board?.title ?? "bảng mới");
      }
      await boards.refetch();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Không đổi được bảng."); }
    finally { setBusy(false); }
  };

  return (
    <RegShell kicker="Custom AT · Phòng thường" title="Gửi" accent="Logo">
      <div className="space-y-6">
        {done && (
          <div role="status" className="rg-panel flex items-start gap-3 p-5">
            <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-primary" />
            <div className="min-w-0 flex-1"><p className="text-lg font-semibold">Đã gửi logo vào {done}!</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="neon" size="sm" disabled={busy || !boardId || boardId === registeredBoard} onClick={() => void changeRegistration(false)}>Chuyển bảng</Button>
                <Button variant="ghostNeon" size="sm" disabled={busy} onClick={() => { if (confirm("Xoá đăng ký logo của bạn khỏi bảng này?")) void changeRegistration(true); }}><Trash2 /> Xoá đăng ký</Button>
              </div>
            </div>
          </div>
        )}
        <section className="rg-panel space-y-4 p-5 sm:p-8">
          <span className="rg-tag">1 · Chọn khung giờ</span>
          {boards.isLoading ? <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải bảng…</p>
            : !groups.length ? <p className="text-muted-foreground">Hiện chưa có bảng nào mở nhận logo.</p>
            : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Chọn khung giờ">
                {groups.map((g) => {
                  const key = g.slot ?? "";
                  const on = slotKey === key;
                  return (
                    <Button key={key} variant="ghost" type="button" role="radio" aria-checked={on} disabled={busy} onClick={() => pickSlot(key)}
                      className={cn("h-auto flex-col rounded-lg border px-2 py-3 text-center transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/60", !g.open && !on && "opacity-50")}>
                      <div className="font-display text-xl font-bold uppercase leading-none">{g.slot ?? "Khác"}</div>
                      <div className={cn("mt-1 text-xs", on ? "text-primary-foreground/85" : "text-muted-foreground")}>{g.open ? `${g.open} bảng trống` : "Đã đủ"}</div>
                    </Button>
                  );
                })}
              </div>
            )}

          {group && (
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center gap-2"><Clock className="size-4 shrink-0 text-primary" /><span className="rg-label">2 · Chọn bảng khung {group.slot ?? "khác"}</span></div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label={`Chọn bảng khung ${group.slot ?? "khác"}`}>
                {group.boards.map((b) => {
                  const full = b.count >= b.seats;
                  const on = boardId === b.id;
                  return (
                    <Button key={b.id} variant="ghost" type="button" role="radio" aria-checked={on} aria-label={b.title} disabled={busy || (full && b.id !== registeredBoard)} onClick={() => pickBoard(b.id)}
                      className={cn("h-auto flex-col items-stretch rounded-lg border p-3 text-left transition-colors disabled:opacity-45", on ? "border-primary bg-primary/15" : "border-border hover:border-primary/60")}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-display text-lg font-bold uppercase">{boardShortName(b.title, group.slot)}</span>
                        {on && <CheckCircle2 className="size-5 shrink-0 text-primary" />}
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (b.count / b.seats) * 100)}%` }} />
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">{full ? "Đã đủ team" : `${b.playDate} · ${b.count}/${b.seats} team`}</div>
                    </Button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {msg && <p role="alert" className="rg-note text-sm">{msg}</p>}
        {!access && <form ref={formRef} className={cn("rg-panel scroll-mt-4 space-y-6 p-5 sm:p-8", !board && "pointer-events-none opacity-60")} aria-disabled={!board} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <span className="rg-tag">3 · Thông tin team{board ? ` — ${board.title}` : ""}</span>
          <div className="flex items-center gap-4">
            <button type="button" className="rg-logo-pick" aria-label="Tải logo team" disabled={busy} onClick={() => fileRef.current?.click()}>{logo ? <img src={logo} alt="Logo team" className="size-full object-contain" /> : <ImagePlus className="size-9 text-primary" />}</button>
            <div className="space-y-2">
              <span className="rg-label">Logo team</span>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="ghostNeon" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}><ImagePlus /> Chọn ảnh</Button>
                {file && <Button type="button" variant="ghostNeon" size="sm" disabled={busy} onClick={() => setCropping(true)}><Crop /> Chỉnh ảnh</Button>}
              </div>
              <p className="rg-hint">Nền logo được tự xoá và thay mới, logo tự căn vừa khung.</p>
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => {
              const f = e.target.files?.[0]; e.target.value = "";
              if (!f) return;
              if (!["image/png", "image/jpeg", "image/webp"].includes(f.type) || f.size > 10 * 1024 * 1024) { setMsg("Chọn ảnh PNG, JPG hoặc WebP dưới 10 MB."); return; }
              setFile(f); setCropping(true);
            }} />
            <LogoCropDialog file={cropping ? file : null} onCancel={() => setCropping(false)} onDone={(out) => { setLogo(out.logoHd ?? out.logo); setCropping(false); }} />
          </div>
          <div className="space-y-2">
            <label htmlFor="logo-team-name" className="rg-label">Tên team</label>
            <Input id="logo-team-name" value={teamName} onChange={(e) => setTeamName(e.target.value)} maxLength={40} required disabled={busy} className="rg-input" />
          </div>
          <div className="space-y-2">
            <label htmlFor="logo-zalo-name" className="rg-label">Tên Zalo của bạn</label>
            <Input id="logo-zalo-name" value={zaloName} onChange={(e) => setZaloName(e.target.value)} maxLength={80} required disabled={busy} placeholder="Đúng tên Zalo đang dùng" className="rg-input" />
            <p className="rg-hint">Để admin kiểm tra đúng người đăng ký.</p>
          </div>
          <div className="space-y-2">
            <span className="rg-label">ID game (1–2 ID)</span>
            {ids.map((v, i) => (
              <div key={i} className="flex gap-2">
                <Input value={v} inputMode="numeric" aria-label={`ID game ${i + 1}`} placeholder="VD: 1234567890" onChange={(e) => setIds((x) => x.map((y, j) => (j === i ? e.target.value.replace(/\D/g, "") : y)))} maxLength={15} disabled={busy} className="rg-input" />
                <Input value={codeNames[i] ?? ""} aria-label={`Code tên ${i+1}`} placeholder="Code tên (tùy chọn)" maxLength={30} onChange={(e)=>setCodeNames((x)=>x.map((v,j)=>j===i?e.target.value:v))} className="rg-input min-w-0" />
                {i > 0 && <Button type="button" variant="ghost" size="icon" aria-label="Bỏ ID thứ 2" onClick={() => setIds((x) => x.slice(0, 1))}><Trash2 /></Button>}
              </div>
            ))}
            {ids.length < 2 && <Button type="button" variant="ghostNeon" size="sm" onClick={() => setIds((x) => [...x, ""])}><Plus /> Thêm ID thứ 2</Button>}
          </div>
          <Button type="submit" variant="neon" className="rg-sweep h-14 w-full text-lg" disabled={busy || !board}>{busy ? <Loader2 className="animate-spin" /> : <Send />} Gửi logo</Button>
          {msg && <p role="alert" className="rg-note text-sm">{msg}</p>}
        </form>}
      </div>
    </RegShell>
  );
}
