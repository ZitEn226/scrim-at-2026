import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ImagePlus, Loader2, Plus, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { LogoCropDialog } from "@/components/reg/LogoCropDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";
import { adminAddTeamFn, adminListTeamsFn, adminSetTeamSlotFn } from "@/lib/live-match/team-sharing.functions";
import { overlayOrigin } from "@/lib/obs-origin";
import { cn } from "@/lib/utils";

type Slot = string;

function SlotPicker({ value, onChange, label }: { value: Slot[]; onChange: (v: Slot[]) => void; label: string }) {
  const LIVE_TIME_SLOTS = useSlotCodes();
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {LIVE_TIME_SLOTS.map((t) => {
        const on = value.includes(t);
        return (
          <button key={t} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== t) : [...value, t])}
            className={cn("rounded-full border px-3 py-1 font-display text-base font-bold transition-all", on ? "border-primary bg-primary text-primary-foreground shadow-neon" : "border-border text-foreground hover:border-primary/60")}>
            {t}
          </button>
        );
      })}
    </div>
  );
}

/** Admin adds teams that registered by private message, and puts existing teams into today's slots. */
export function AdminAddTeam({ onAdded }: { onAdded?: () => void }) {
  const qc = useQueryClient();
  const [gameName, setGameName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [logo, setLogo] = useState<{ logo: string; logoHd: string | undefined } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [existing, setExisting] = useState("");
  const [existingSlots, setExistingSlots] = useState<Slot[]>([]);
  const list = useQuery({ queryKey: ["admin-teams"], queryFn: () => adminListTeamsFn(), retry: 1 });

  const add = async () => {
    if (!gameName.trim() || !displayName.trim()) { toast.error("Nhập tên dài và tên ngắn của team."); return; }
    setBusy(true);
    try {
      const res = await adminAddTeamFn({ data: { gameName: gameName.trim(), displayName: displayName.trim(), logo: logo?.logo ?? null, logoHd: logo?.logoHd, slots } });
      setLink(`${overlayOrigin()}/team/${res.id}#${res.key}`);
      toast.success(`Đã thêm team ${displayName.trim()}${slots.length ? ` vào ${slots.join(", ")}` : ""}.`);
      setGameName(""); setDisplayName(""); setLogo(null); setFile(null); setSlots([]);
      void qc.invalidateQueries({ queryKey: ["admin-teams"] });
      onAdded?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không thêm được team.");
    } finally { setBusy(false); }
  };

  const assign = async () => {
    if (!existing || !existingSlots.length) { toast.error("Chọn team và ít nhất một khung giờ."); return; }
    setBusy(true);
    try {
      for (const slot of existingSlots) await adminSetTeamSlotFn({ data: { teamId: existing, slot, join: true } });
      toast.success("Đã xếp team vào khung giờ.");
      setExistingSlots([]);
      onAdded?.();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Không xếp được team."); }
    finally { setBusy(false); }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <h3 className="flex items-center gap-2 font-semibold"><UserPlus className="size-4 text-primary" /> Thêm team đăng ký qua tin nhắn</h3>
        <div className="flex gap-4">
          <label className="grid size-24 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-primary/50 bg-background text-muted-foreground hover:border-primary hover:text-primary">
            {logo ? <img src={logo.logo} alt="Logo team" className="size-full object-contain" /> : <span className="flex flex-col items-center gap-1 text-xs"><ImagePlus className="size-6" /> Logo</span>}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setFile(f); }} />
          </label>
          <div className="min-w-0 flex-1 space-y-2">
            <Input value={gameName} onChange={(e) => setGameName(e.target.value)} maxLength={80} placeholder="Tên dài trong phòng (VD: FLUHN ESPORTS)" aria-label="Tên dài của team" />
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} placeholder="Tên ngắn trên bảng điểm (VD: FLUHN)" aria-label="Tên ngắn của team" />
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Khung giờ hôm nay</div>
          <SlotPicker value={slots} onChange={setSlots} label="Khung giờ của team mới" />
        </div>
        <Button type="submit" variant="neon" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} Thêm team</Button>
        {link && (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Link sửa riêng của team vừa thêm (gửi cho đội để họ tự up thành viên):</p>
            <div className="flex gap-2">
              <Input readOnly value={link} className="min-w-0 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} aria-label="Link sửa của team vừa thêm" />
              <Button type="button" variant="ghostNeon" size="icon" aria-label="Sao chép link" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Đã sao chép."), () => toast.error("Hãy tự chọn và sao chép."))}><Copy /></Button>
            </div>
          </div>
        )}
        <LogoCropDialog file={file} onCancel={() => setFile(null)} onDone={(out) => { setLogo(out); setFile(null); }} />
      </form>

      <div className="space-y-4">
        <h3 className="flex items-center gap-2 font-semibold"><Plus className="size-4 text-primary" /> Xếp team đã có vào khung giờ</h3>
        <select value={existing} onChange={(e) => setExisting(e.target.value)} aria-label="Chọn team" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
          <option value="">— Chọn team —</option>
          {(list.data?.teams ?? []).filter((t) => !t.revoked).map((t) => <option key={t.id} value={t.id}>{t.displayName || t.gameName} ({t.gameName})</option>)}
        </select>
        <SlotPicker value={existingSlots} onChange={setExistingSlots} label="Khung giờ cho team đã có" />
        <Button type="button" variant="ghostNeon" disabled={busy} onClick={assign}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} Xếp vào khung giờ</Button>
        <p className="text-xs text-muted-foreground">Team hiện ngay trong phòng của khung giờ đó (bên dưới) và tự vào bảng điểm LIVE khi chọn khung giờ.</p>
      </div>
    </div>
  );
}
