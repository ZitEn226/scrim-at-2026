import { useState } from "react";
import { ClipboardPaste } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CODE_NAME_MAX } from "@/lib/live-match/members";
import type { MemberCodeRow } from "@/lib/live-match/member-codes";
import { parseQuickPaste } from "@/lib/name-code/name-code";

/** Light member list for the public registration form: game ID + name code for up to 5 players (no photos). */
export function RegMemberCodes({ value, onChange, disabled, onTeamName }: { value: MemberCodeRow[]; onChange: (next: MemberCodeRow[]) => void; disabled?: boolean; onTeamName?: (name: string) => void }) {
  const [paste, setPaste] = useState("");
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const set = (i: number, patch: Partial<MemberCodeRow>) => onChange(value.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const readPaste = () => {
    const r = parseQuickPaste(paste);
    if (!r.members.length) { setNote("Chưa đọc được dòng nào. Mỗi dòng ghi: ID GAME rồi TÊN CODE (VD: 12345678 AT.MQUAN)."); return; }
    const next = value.map((m) => ({ ...m }));
    for (const p of r.members) {
      let i = next.findIndex((m) => m.gameId === p.gameId);
      if (i < 0) i = next.findIndex((m) => !m.gameId && !m.codeName);
      if (i < 0) break;
      next[i] = { gameId: p.gameId, codeName: p.codeName };
    }
    onChange(next);
    if (r.team && onTeamName) onTeamName(r.team);
    setNote(`Đã điền ${Math.min(r.members.length, value.length)} thành viên. Kiểm tra lại rồi bấm Gửi.`);
    setPaste(""); setOpen(false);
  };
  return (
    <div className="space-y-3">
      <div className="rg-member p-3">
        <button type="button" className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <span className="flex items-center gap-2 rg-label"><ClipboardPaste className="size-4 text-primary" /> Nhập nhanh ID + tên code</span>
          <span className="rg-hint">{open ? "Thu gọn" : "Dán cả danh sách 1 lần"}</span>
        </button>
        {open && (
          <div className="mt-3 space-y-2">
            <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} disabled={disabled} className="rg-input w-full rounded-md border p-2 font-mono text-sm" placeholder={"SIX SEVEN\n1465844308 SS.MAGIC\n412223790 SS.SONKER"} aria-label="Nhập nhanh danh sách thành viên" />
            <p className="rg-hint">Mỗi dòng 1 người: <b>ID GAME</b> rồi <b>TÊN CODE</b>. Dòng không có ID là tên team.</p>
            <Button type="button" variant="ghostNeon" size="sm" disabled={disabled || !paste.trim()} onClick={readPaste}><ClipboardPaste /> Đọc ô nhập nhanh</Button>
          </div>
        )}
      </div>
      <div className="space-y-2">
        {value.map((r, i) => (
          <div key={i} className="rg-member grid gap-2 p-3 sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1.3fr)] sm:items-end">
            <span className="rg-label sm:pb-3">Thành viên {i + 1}</span>
            <div className="space-y-1">
              <label htmlFor={`reg-id-${i}`} className="rg-hint">ID game</label>
              <Input id={`reg-id-${i}`} inputMode="numeric" value={r.gameId} maxLength={20} disabled={disabled} onChange={(e) => set(i, { gameId: e.target.value.replace(/\D/g, "") })} className="rg-input h-10 text-sm" placeholder="VD: 12345678" />
            </div>
            <div className="space-y-1">
              <label htmlFor={`reg-code-${i}`} className="rg-hint">Tên code (hiện trong game, BOOYAH, MVP)</label>
              <Input id={`reg-code-${i}`} value={r.codeName} maxLength={CODE_NAME_MAX} disabled={disabled} onChange={(e) => set(i, { codeName: e.target.value })} className="rg-input rg-keep-case h-10 text-sm" placeholder="VD: AT. Minh Quân" />
            </div>
          </div>
        ))}
      </div>
      {note && <p role="status" className="rg-note text-sm">{note}</p>}
    </div>
  );
}
