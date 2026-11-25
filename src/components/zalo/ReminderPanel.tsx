import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { Panel } from "@/components/AppNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveGuardFn } from "@/lib/zalo/boards.functions";
import type { GuardSettings } from "../../../zalo-bot/guard.mjs";

/** Pre-match reminder time (the bot's anti-spam kicking is switched off for good). */
export function ReminderPanel({ initial, onDone }: { initial: GuardSettings; onDone: () => void }) {
  const [min, setMin] = useState(initial.remindBeforeMin);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await saveGuardFn({ data: { ...initial, enabled: false, remindBeforeMin: min } }); toast.success("Đã lưu — bot dùng trong vòng 1 phút."); onDone(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Không lưu được."); }
    finally { setBusy(false); }
  };
  return (
    <Panel title="4 · Nhắc giờ" action={<Button variant="neon" size="sm" disabled={busy} onClick={save}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Lưu</Button>}>
      <label className="block max-w-sm space-y-1 text-sm">
        <span className="text-xs font-semibold uppercase text-muted-foreground">Nhắc trước giờ bắn (phút)</span>
        <Input type="number" min={0} max={240} value={min} onChange={(e) => setMin(Math.max(0, Math.min(240, Math.round(Number(e.target.value) || 0))))} />
        <span className="block text-[11px] text-muted-foreground">Bot vào box ID-MK của từng bảng, tag tất cả, nhắc làm LOGO, TÊN TEAM, CODE TÊN và liệt kê team nào còn thiếu. 0 = tắt.</span>
      </label>
    </Panel>
  );
}
