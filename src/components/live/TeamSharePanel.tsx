import { useState } from "react";
import { Copy, Link2, Loader2, Unlink, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { overlayOrigin } from "@/lib/obs-origin";
import { SlotRoomsAdmin } from "@/components/live/SlotRoomsAdmin";
import { useMainTeams } from "@/lib/live-match/use-team-sync";
import { restoreTeamInviteFn, revokeTeamInviteFn, setTeamRegistrationFn } from "@/lib/live-match/team-sharing.functions";

/** Main sign-up link, the room of each time slot, and teams whose edit rights were revoked. */
export function TeamSharePanel({ onSlotReset }: { onSlotReset?: (slot: string) => void }) {
  const { access, open, setOpen, load, teams, error } = useMainTeams();
  const [busy, setBusy] = useState(false);
  const url = access ? `${overlayOrigin()}/dang-ky-team` : "";
  const run = async (fn: () => Promise<unknown>, ok?: string, fail = "Không thực hiện được.") => {
    setBusy(true);
    try { await fn(); if (ok) toast.success(ok); }
    catch (e) { toast.error(e instanceof Error ? e.message : fail); }
    finally { setBusy(false); }
  };
  const openReg = () => run(async () => { const c = access ?? await load(); await setTeamRegistrationFn({ data: { id: c.id, key: c.key, open: true } }); setOpen(true); }, "Đã mở link đăng ký chung cho các đội.");
  const closeReg = () => run(async () => { if (!access) return; await setTeamRegistrationFn({ data: { ...access, open: false } }); setOpen(false); }, undefined, "Không đóng được đăng ký.");
  const revoke = (id: string) => run(async () => { if (!access) return; await revokeTeamInviteFn({ data: { ...access, teamId: id } }); await teams.refetch(); }, "Đã thu hồi quyền sửa của team; giữ thông tin trên bảng điểm.");
  const restore = (id: string) => run(async () => { if (!access) return; await restoreTeamInviteFn({ data: { ...access, teamId: id } }); await teams.refetch(); }, "Đã cấp lại quyền. Đội có thể dùng link cũ để chỉnh sửa và tham gia.");
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast.success("Đã sao chép link đăng ký."); } catch { toast.error("Hãy chọn và sao chép link bên dưới."); } };
  return <div className="space-y-4">
    <h3 className="flex items-center gap-2 font-semibold"><Link2 className="size-4 text-primary" /> Link đăng ký chung</h3>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="neon" disabled={busy || !access || open} onClick={openReg}>{busy ? <Loader2 className="animate-spin" /> : <Link2 />} Mở đăng ký</Button>
      {open && <Button variant="ghost" disabled={busy} onClick={closeReg}><Unlink /> Đóng đăng ký mới</Button>}
    </div>
    {url && <div className="flex gap-2"><Input readOnly value={url} aria-label="Link đăng ký chung" className="min-w-0 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} /><Button variant="ghostNeon" size="icon" aria-label="Sao chép link chung" onClick={copy}><Copy /></Button></div>}
    {teams.isError && <p role="alert" className="text-sm text-destructive">Không nhận được cập nhật từ team. <Button variant="ghost" size="sm" onClick={() => teams.refetch()}>Thử lại</Button></p>}
    {teams.data && access && <SlotRoomsAdmin access={access} teams={teams.data.teams} current={null} refetch={() => teams.refetch()} onRevoke={revoke} onSlotReset={onSlotReset} />}
    {!!teams.data?.revokedTeams.length && <section className="space-y-2 border-t border-border pt-3">
      <h4 className="font-semibold">Đội đã bị thu hồi quyền</h4>
      {teams.data.revokedTeams.map((team) => <div key={team.id} className="flex flex-wrap items-center gap-2 py-1">
        <span className="min-w-0 flex-1 break-words">{team.displayName || team.gameName}</span>
        <Button variant="ghostNeon" size="sm" disabled={busy} aria-label={`Cấp lại quyền ${team.gameName}`} onClick={() => restore(team.id)}><ShieldCheck /> Cấp lại quyền</Button>
      </div>)}
    </section>}
  </div>;
}
