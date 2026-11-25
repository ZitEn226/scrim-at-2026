import { useEffect, useRef, useState } from "react";
import { ClipboardPaste, ImagePlus, Loader2, Trash2, UserRound } from "lucide-react";

import { imageHasBackground } from "@/components/live/board-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cutoutPhoto } from "@/lib/live-match/image";
import { CODE_NAME_MAX, CODE_NAME_RE, MEMBER_ID_RE, MEMBER_NAME_RE, MEMBER_SLOTS, type TeamMember } from "@/lib/live-match/members";
import { parseQuickPaste, plainName } from "@/lib/name-code/name-code";
import { preloadPhotoRemover, removePhotoBackground } from "@/lib/live-match/remove-bg";
import type { MemberInput } from "@/lib/live-match/team-sharing";

/** One member slot on the edit page; `changed` = the photo was replaced/removed since loading. */
export interface MemberDraft { name: string; gameId: string; photo: string | null; changed: boolean; codeName: string }

export const PHOTO_MAX = 600_000;

export function draftsFrom(members: TeamMember[] | undefined): MemberDraft[] {
  return Array.from({ length: MEMBER_SLOTS }, (_, i) => {
    const m = members?.[i];
    return { name: m?.name ?? "", gameId: m?.gameId ?? "", photo: m?.photo ?? null, changed: false, codeName: m?.codeName ?? "" };
  });
}

/** Payload for the save call: untouched stored photos are sent as "keep". */
export function membersPayload(drafts: MemberDraft[]): MemberInput[] {
  return drafts.map((m) => ({ name: m.name.trim(), gameId: m.gameId.trim(), photo: m.changed ? m.photo : m.photo ? "keep" : null, codeName: m.codeName.trim() }));
}

export function memberError(m: MemberDraft, i: number): string | null {
  if (!MEMBER_NAME_RE.test(m.name.trim())) return `Thành viên ${i + 1}: tên chỉ gồm chữ không dấu, số và dấu . _ - (VD: AT.MQUAN).`;
  if (!MEMBER_ID_RE.test(m.gameId.trim())) return `Thành viên ${i + 1}: ID game chỉ gồm chữ số.`;
  if (m.photo && !m.gameId.trim()) return `Thành viên ${i + 1}: nhập ID game để ảnh tự hiện khi MVP / BOOYAH.`;
  if (!CODE_NAME_RE.test(m.codeName)) return `Thành viên ${i + 1}: tên code không được có dấu ngoặc kép " hoặc dấu \\.`;
  if (m.codeName.trim() && !m.gameId.trim()) return `Thành viên ${i + 1}: nhập ID game để tên code hiện trong game.`;
  return null;
}

/** Five member cards: photo (background removed automatically), game ID, member name. */
export function MemberSlots({ value, onChange, disabled, onTeamName }: { value: MemberDraft[]; onChange: (next: MemberDraft[]) => void; disabled?: boolean; onTeamName?: (name: string) => void }) {
  const [working, setWorking] = useState<{ i: number; label: string } | null>(null);
  const [note, setNote] = useState("");
  const [paste, setPaste] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const readPaste = () => {
    const r = parseQuickPaste(paste);
    if (!r.members.length) { setNote("Chưa đọc được dòng nào. Mỗi dòng ghi: ID GAME rồi TÊN CODE (VD: 12345678 AT.MQUAN)."); return; }
    const next = value.map((m) => ({ ...m }));
    let slot = 0;
    for (const p of r.members) {
      // same ID already in a slot → update it; otherwise the next empty slot
      let i = next.findIndex((m) => m.gameId === p.gameId);
      if (i < 0) { while (slot < next.length && (next[slot]?.gameId || next[slot]?.name)) slot++; i = slot; }
      if (i >= next.length) break;
      const current = next[i];
      if (!current) continue;
      next[i] = { ...current, gameId: p.gameId, codeName: p.codeName, name: current.name || plainName(p.codeName) };
    }
    onChange(next);
    if (r.team && onTeamName) onTeamName(r.team);
    setNote(`Đã điền ${Math.min(r.members.length, MEMBER_SLOTS)} thành viên từ ô nhập nhanh${r.team && onTeamName ? `, tên team: ${r.team}` : ""}. Kiểm tra lại rồi bấm Lưu.`);
    setPaste(""); setPasteOpen(false);
  };
  const files = useRef<(HTMLInputElement | null)[]>([]);
  // fetch the background remover while the team fills in names, so a photo takes seconds, not a minute
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => void preloadPhotoRemover());
    else setTimeout(() => void preloadPhotoRemover(), 1500);
  }, []);
  const set = (i: number, patch: Partial<MemberDraft>, base = value) => onChange(base.map((m, j) => (j === i ? { ...m, ...patch } : m)));

  const pick = async (i: number, file: File) => {
    setNote("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 15 * 1024 * 1024) { setNote("Chọn ảnh PNG, JPG hoặc WebP dưới 15 MB."); return; }
    setWorking({ i, label: "Đang đọc ảnh…" });
    try {
      let src = await cutoutPhoto(file, 600, 860, PHOTO_MAX);
      if (await imageHasBackground(src)) {
        setWorking({ i, label: "Đang xoá nền…" });
        try { src = await removePhotoBackground(src, 600, 860, PHOTO_MAX); }
        catch { setNote(`Không xoá nền được ảnh thành viên ${i + 1}, ảnh sẽ được đặt trong khung.`); }
      }
      set(i, { photo: src, changed: true });
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Không đọc được ảnh.");
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rg-member p-3">
        <button type="button" className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setPasteOpen((o) => !o)} aria-expanded={pasteOpen}>
          <span className="flex items-center gap-2 rg-label"><ClipboardPaste className="size-4 text-primary" /> Nhập nhanh ID + tên code</span>
          <span className="rg-hint">{pasteOpen ? "Thu gọn" : "Dán cả danh sách 1 lần"}</span>
        </button>
        {pasteOpen && (
          <div className="mt-3 space-y-2">
            <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} disabled={disabled} className="rg-input w-full rounded-md border p-2 font-mono text-sm" placeholder={"SIX SEVEN\n1465844308 SS.MAGIC\n412223790 SS.SONKER\n2804566992 SS.WI\n2141005813 SS.KAISER"} aria-label="Nhập nhanh danh sách thành viên" />
            <p className="rg-hint">Mỗi dòng 1 người: <b>ID GAME</b> rồi <b>TÊN CODE</b> (hoặc ngược lại, ngăn bằng dấu cách / - / .). Dòng không có ID là tên team. Tên code giữ nguyên chữ hoa/thường, dấu tiếng Việt và khoảng trắng.</p>
            <Button type="button" variant="ghostNeon" size="sm" disabled={disabled || !paste.trim()} onClick={readPaste}><ClipboardPaste /> Đọc ô nhập nhanh</Button>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {value.map((m, i) => {
          const busy = working?.i === i;
          return (
            <div key={i} className="rg-member space-y-3 p-3">
              <div className="flex h-7 items-center justify-between">
                <span className="rg-label">Thành viên {i + 1}</span>
                {m.photo && <Button type="button" variant="ghost" size="icon" className="size-7" disabled={disabled || !!working} aria-label={`Xoá ảnh thành viên ${i + 1}`} onClick={() => set(i, { photo: null, changed: true })}><Trash2 /></Button>}
              </div>
              <button type="button" className="rg-member-photo" disabled={disabled || !!working} aria-label={`Tải ảnh thành viên ${i + 1}`} onClick={() => files.current[i]?.click()}>
                {busy ? <span className="flex flex-col items-center gap-2 text-sm"><Loader2 className="size-6 animate-spin text-primary" />{working?.label}</span>
                  : m.photo ? <img src={m.photo} alt={`Ảnh thành viên ${i + 1}`} className="absolute inset-0 size-full object-contain object-bottom" />
                  : <span className="flex flex-col items-center gap-2 text-muted-foreground"><UserRound className="size-10" /><span className="flex items-center gap-1 text-xs"><ImagePlus className="size-3.5" /> Up ảnh</span></span>}
              </button>
              <input ref={(el) => { files.current[i] = el; }} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void pick(i, f); }} />
              <div className="space-y-1">
                <label htmlFor={`m-id-${i}`} className="rg-hint">ID game</label>
                <Input id={`m-id-${i}`} inputMode="numeric" value={m.gameId} maxLength={20} disabled={disabled} onChange={(e) => set(i, { gameId: e.target.value.replace(/\D/g, "") })} className="rg-input h-10 text-sm" placeholder="VD: 12345678" />
              </div>
              <div className="space-y-1">
                <label htmlFor={`m-name-${i}`} className="rg-hint">Tên thành viên</label>
                <Input id={`m-name-${i}`} value={m.name} maxLength={40} disabled={disabled} onChange={(e) => set(i, { name: e.target.value })} aria-invalid={!MEMBER_NAME_RE.test(m.name.trim())} className="rg-input h-10 text-sm" placeholder="VD: AT.MQUAN" />
              </div>
              <div className="space-y-1">
                <label htmlFor={`m-code-${i}`} className="rg-hint">Tên code (hiện trong game, BOOYAH, MVP)</label>
                <Input id={`m-code-${i}`} value={m.codeName} maxLength={CODE_NAME_MAX} disabled={disabled} onChange={(e) => set(i, { codeName: e.target.value })} aria-invalid={!CODE_NAME_RE.test(m.codeName)} className="rg-input rg-keep-case h-10 text-sm" placeholder={m.name || "VD: AT. Minh Quân"} />
              </div>
            </div>
          );
        })}
      </div>
      {note && <p role="status" className="rg-note text-sm">{note}</p>}
    </div>
  );
}
