import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { codeStart, sortSlots, timeSlotDefSchema, type TimeSlotDef } from "@/lib/time-slots/time-slots";
import { saveTimeSlotsFn } from "@/lib/time-slots/time-slots.functions";
import { TIME_SLOTS_KEY, useTimeSlots } from "@/lib/time-slots/use-time-slots";

/** Admin: create, edit and remove the custom time slots every page shows. */
export function TimeSlotsAdmin() {
  const qc = useQueryClient();
  const saved = useTimeSlots();
  const [rows, setRows] = useState<TimeSlotDef[]>(saved);
  const [busy, setBusy] = useState(false);
  useEffect(() => setRows(saved), [saved]);
  const set = (i: number, patch: Partial<TimeSlotDef>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const add = () => setRows((r) => [...r, { code: "", start: "", end: "" }]);
  const save = async () => {
    const parsed = rows.map((r) => timeSlotDefSchema.safeParse(r));
    const bad = parsed.findIndex((p) => !p.success);
    if (bad >= 0) { toast.error(`Dòng ${bad + 1}: ${parsed[bad]!.success ? "" : parsed[bad]!.error.issues[0]?.message ?? "chưa đúng"}`); return; }
    setBusy(true);
    try {
      const next = await saveTimeSlotsFn({ data: { slots: sortSlots(parsed.map((p) => p.data!)) } });
      qc.setQueryData(TIME_SLOTS_KEY, next);
      toast.success("Đã lưu khung giờ — mọi trang đăng ký, bảng điểm và màn chờ dùng danh sách này.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Không lưu được khung giờ."); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Mã khung giờ dạng <b>13H</b> hoặc <b>23H40</b>. Giờ bắt đầu/kết thúc dùng khi tính điểm theo khung giờ.</p>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
            <label className="space-y-1 text-xs text-muted-foreground">Mã
              <Input value={r.code} aria-label={`Mã khung giờ ${i + 1}`} placeholder="10H" maxLength={6} onChange={(e) => { const code = e.target.value.toUpperCase().replace(/[^0-9H]/g, ""); set(i, { code, ...(r.start ? {} : /H/.test(code) ? { start: codeStart(code) } : {}) }); }} />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">Bắt đầu
              <Input type="time" value={r.start} aria-label={`Giờ bắt đầu ${i + 1}`} onChange={(e) => set(i, { start: e.target.value })} />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">Kết thúc
              <Input type="time" value={r.end} aria-label={`Giờ kết thúc ${i + 1}`} onChange={(e) => set(i, { end: e.target.value })} />
            </label>
            <Button type="button" variant="ghost" size="icon" aria-label={`Xoá khung ${r.code || i + 1}`} onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><Trash2 /></Button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={add}><Plus /> Thêm khung giờ</Button>
        <Button type="button" variant="neon" onClick={save} disabled={busy || !rows.length}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Lưu khung giờ</Button>
      </div>
    </div>
  );
}
