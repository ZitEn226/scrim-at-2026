import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, Lock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getInvitedTeamFn, setTeamPasswordFn } from "@/lib/live-match/team-sharing.functions";
import { teamPasswordSchema } from "@/lib/live-match/team-password";

type Access = { id: string; key: string };

/** Shows the team's login name and lets it set, change or remove its optional password. */
export function TeamPasswordPanel({ access, onKeyChange }: { access: Access; onKeyChange?: (key: string) => void }) {
  const qc = useQueryClient();
  const team = useQuery({ queryKey: ["invited-team", access.id, access.key], queryFn: () => getInvitedTeamFn({ data: access }), retry: false, refetchOnWindowFocus: false });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const apply = async (next: string | null) => {
    if (next !== null) {
      const ok = teamPasswordSchema.safeParse(next);
      if (!ok.success) { setMessage(ok.error.issues[0]?.message ?? "Mật khẩu không hợp lệ."); return; }
      if (next !== confirm) { setMessage("Hai mật khẩu chưa giống nhau."); return; }
    }
    setBusy(true); setMessage("");
    try {
      const res = await setTeamPasswordFn({ data: { ...access, password: next } });
      setPassword(""); setConfirm("");
      if (res.key !== access.key) onKeyChange?.(res.key);
      await qc.invalidateQueries({ queryKey: ["invited-team", access.id] });
      setMessage(next === null ? "Đã xoá mật khẩu. Chỉ link chỉnh sửa riêng mới vào được team." : `Đã lưu mật khẩu. Thành viên đăng nhập bằng tên ${res.loginName} và mật khẩu này.`);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Không lưu được mật khẩu."); }
    finally { setBusy(false); }
  };
  if (!team.data) return team.isError ? null : <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải tên đăng nhập…</p>;
  const { loginName, hasPassword, via } = team.data;
  return (
    <form className="rg-panel space-y-5 p-5 sm:p-7" onSubmit={(e) => { e.preventDefault(); void apply(password); }}>
      <span className="rg-tag">Đăng nhập team</span>
      <div className="space-y-1">
        <span className="rg-label">Tên đăng nhập của team</span>
        <p className="font-display text-3xl tracking-wide text-primary">{loginName}</p>
        <p className="rg-hint">Đội trùng tên sẽ có thêm số phía sau (VD: {loginName.replace(/\d+$/, "")}1, {loginName.replace(/\d+$/, "")}2…).</p>
      </div>
      <p className="rg-note text-sm">
        {hasPassword ? <><Lock className="mr-1 inline size-4" /> Team đã có mật khẩu. Thành viên vào trang <b>Đăng nhập team</b>, nhập tên đăng nhập và mật khẩu để sửa thông tin.</>
          : <>Không bắt buộc: đặt mật khẩu để thành viên khác tự đăng nhập và sửa thông tin team, không cần link riêng.</>}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><label htmlFor="team-pass" className="rg-label">{hasPassword ? "Mật khẩu mới" : "Mật khẩu"}</label><Input id="team-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" maxLength={64} disabled={busy} className="rg-input normal-case" /></div>
        <div className="space-y-2"><label htmlFor="team-pass-2" className="rg-label">Nhập lại mật khẩu</label><Input id="team-pass-2" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" maxLength={64} disabled={busy} className="rg-input normal-case" /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="neon" className="h-12 flex-1" disabled={busy || !password}>{busy ? <Loader2 className="animate-spin" /> : <KeyRound />} {hasPassword ? "Đổi mật khẩu" : "Đặt mật khẩu"}</Button>
        {hasPassword && via === "link" && <Button type="button" variant="ghostNeon" className="h-12" disabled={busy} onClick={() => void apply(null)}><Trash2 /> Xoá mật khẩu</Button>}
      </div>
      {message && <p role="status" className="rg-note break-words text-sm">{message}</p>}
    </form>
  );
}
