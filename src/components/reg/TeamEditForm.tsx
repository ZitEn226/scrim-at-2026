import { useRef, useState } from "react";
import { Crop, ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MemberSlots, draftsFrom, memberError, membersPayload, type MemberDraft } from "@/components/reg/MemberSlots";
import { LogoCropDialog } from "@/components/reg/LogoCropDialog";
import { teamDetailsSchema } from "@/lib/live-match/team-sharing";
import type { TeamMember } from "@/lib/live-match/members";
import type { z } from "zod";

export type TeamDetails = z.infer<typeof teamDetailsSchema>;
export type TeamProfile = { gameName: string; displayName: string; logo: string | null; logoHd?: string | null; members: TeamMember[] };

/** The team profile form, shared by the team's own edit page and the admin edit dialog. */
export function TeamEditForm({ initial, onSave, idPrefix = "team", note = true }: {
  initial: TeamProfile;
  /** saves and returns the fresh members (so kept photos show again) */
  onSave: (details: TeamDetails) => Promise<TeamMember[] | undefined>;
  idPrefix?: string;
  note?: boolean;
}) {
  const [name, setName] = useState(initial.displayName || initial.gameName);
  const [longName, setLongName] = useState(initial.gameName);
  const [members, setMembers] = useState<MemberDraft[]>(() => draftsFrom(initial.members));
  const [logo, setLogo] = useState<string | null>(initial.logo);
  const [logoHd, setLogoHd] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [cropping, setCropping] = useState(false);
  // re-cropping always starts from the original picture (new file, else the saved sharp copy), never from an earlier crop
  const cropSource: File | string | null = logoFile ?? (logo ? (initial.logoHd || initial.logo) : null);
  const save = async () => {
    const bad = members.map(memberError).find(Boolean);
    if (bad) { setMessage(bad); return; }
    if (!longName.trim()) { setMessage("Nhập tên dài của team trong phòng."); return; }
    const details = teamDetailsSchema.safeParse({ gameName: longName.trim(), displayName: name, logo, logoHd, members: membersPayload(members) });
    if (!details.success) { setMessage("Nhập tên dài, tên ngắn (1–80 ký tự) và chọn ảnh hợp lệ."); return; }
    setBusy(true); setMessage("");
    try {
      const fresh = await onSave(details.data);
      setLogoHd(undefined);
      if (fresh) setMembers(draftsFrom(fresh));
      setMessage("Đã lưu thông tin team và thành viên.");
    }
    catch (e) { setMessage(e instanceof Error ? e.message : "Không lưu được, hãy thử lại."); }
    finally { setBusy(false); }
  };
  return (
    <form className="rg-panel space-y-6 p-5 sm:p-8" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <span className="rg-tag">Sửa thông tin team</span>
      <div className="space-y-2"><label htmlFor={`${idPrefix}-long-name`} className="rg-label">Tên dài của team trong phòng</label><Input id={`${idPrefix}-long-name`} value={longName} onChange={(e) => setLongName(e.target.value)} maxLength={80} required disabled={busy} className="rg-input" /><p className="rg-hint">Đúng tên team hiển thị trong phòng custom</p></div>
      <div className="flex flex-wrap items-center gap-5">
        <button type="button" className="rg-logo-pick" aria-label="Tải logo team" disabled={busy} onClick={() => fileRef.current?.click()}>{logo ? <img src={logo} alt="Logo team" className="size-full object-contain" /> : <ImagePlus className="size-9 text-primary" />}</button>
        <div className="space-y-2"><span className="rg-label">Logo team</span><div className="flex flex-wrap gap-2"><Button type="button" variant="ghostNeon" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}><ImagePlus /> Chọn ảnh</Button>{cropSource && <Button type="button" variant="ghostNeon" size="sm" disabled={busy} onClick={() => setCropping(true)}><Crop /> Chỉnh ảnh</Button>}{logo && <Button type="button" variant="ghost" size="icon" disabled={busy} aria-label="Xoá logo team" onClick={() => { setLogo(null); setLogoHd(undefined); setLogoFile(null); }}><Trash2 /></Button>}</div></div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => {
          const file = e.target.files?.[0]; e.target.value = "";
          if (!file) return;
          if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) { setMessage("Chọn ảnh PNG, JPG hoặc WebP dưới 10 MB."); return; }
          setMessage(""); setLogoFile(file); setCropping(true);
        }} />
        <LogoCropDialog file={cropping ? cropSource : null} onCancel={() => setCropping(false)} onDone={(out) => { setLogo(out.logo); setLogoHd(out.logoHd); setCropping(false); }} />
      </div>
      <div className="space-y-2"><label htmlFor={`${idPrefix}-display-name`} className="rg-label">Tên ngắn của team trong phòng</label><Input id={`${idPrefix}-display-name`} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required disabled={busy} className="rg-input" /><p className="rg-hint">Tên này hiện trên bảng điểm</p></div>
      <div className="space-y-3 border-t border-border pt-6">
        <span className="rg-tag">Thành viên (tối đa 5)</span>
        {note && <p className="rg-note text-sm">Up ảnh, ghi <b>ĐÚNG ID GAME</b>, tên thành viên không dấu (VD: <b>AT.MQUAN</b>) và <b>tên code</b> muốn hiện trong game (được viết có dấu, VD: <b>AT. Minh Quân</b>; để trống = dùng tên thành viên). Thông tin được lưu vĩnh viễn cho team, lần sau không cần nhập lại. Tên code cũng là tên hiện trên màn hình <b>MVP</b> và <b>BOOYAH</b>. Thành viên được MVP sẽ tự hiện ảnh trên bảng điểm; thành viên có ảnh cùng thi đấu sẽ hiện trên màn hình <b>BOOYAH</b> khi team thắng.</p>}
        <MemberSlots value={members} onChange={setMembers} disabled={busy} onTeamName={(t) => { if (!name.trim()) setName(t); }} />
      </div>
      <Button type="submit" variant="neon" className="rg-sweep h-14 w-full text-lg" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Lưu thông tin team</Button>
      {message && <p role="status" className="rg-note break-words text-sm">{message}</p>}
    </form>
  );
}
