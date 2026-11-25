import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, Pencil, Search, UserCog } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TeamEditForm, type TeamDetails } from "@/components/reg/TeamEditForm";
import { adminClearTeamPasswordFn, adminGetTeamFn, adminListTeamsFn, adminSaveTeamFn } from "@/lib/live-match/team-sharing.functions";

/** Admin: pick any registered team and edit its name, logo and members for them. */
export function AdminTeamEditor({ onSaved }: { onSaved?: () => void }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["admin-teams"], queryFn: () => adminListTeamsFn(), refetchInterval: 15000, retry: 1 });
  const team = useQuery({
    queryKey: ["admin-team", editing],
    queryFn: () => adminGetTeamFn({ data: { teamId: editing! } }),
    enabled: !!editing,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const save = async (details: TeamDetails) => {
    if (!editing) return undefined;
    await adminSaveTeamFn({ data: { teamId: editing, ...details } });
    toast.success("Đã lưu thông tin team.");
    void qc.invalidateQueries({ queryKey: ["admin-teams"] });
    onSaved?.();
    return (await team.refetch()).data?.members;
  };
  const q = filter.trim().toLowerCase();
  const teams = (list.data?.teams ?? []).filter((t) => !q || `${t.gameName} ${t.displayName} ${t.loginName ?? ""}`.toLowerCase().includes(q));
  return <section className="space-y-3 border-t border-border pt-4">
    <h3 className="flex items-center gap-2 font-semibold"><UserCog className="size-4 text-primary" /> Admin sửa thông tin team</h3>
    <p className="text-sm text-muted-foreground">Sửa tên, logo, thành viên của bất kỳ đội nào đã đăng ký. Bảng điểm tự cập nhật sau khi lưu.</p>
    <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Tìm team…" aria-label="Tìm team" className="pl-9" /></div>
    {list.isLoading && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải danh sách team…</p>}
    {list.isError && <p role="alert" className="text-sm text-destructive">Không tải được danh sách team. <Button variant="ghost" size="sm" onClick={() => list.refetch()}>Thử lại</Button></p>}
    {list.data && !teams.length && <p className="text-sm text-muted-foreground">{q ? "Không có team nào khớp." : "Chưa có team nào đăng ký."}</p>}
    <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border">
      {teams.map((t) => <li key={t.id} className="flex items-center gap-2 px-3 py-2">
        <div className="min-w-0 flex-1"><p className="truncate font-medium">{t.displayName || t.gameName}</p><p className="truncate text-xs text-muted-foreground">{t.gameName}{t.loginName ? ` · đăng nhập: ${t.loginName}` : ""}{t.hasPassword ? " · có mật khẩu" : ""}{t.revoked ? " · đã thu hồi quyền" : ""}</p></div>
        {t.hasPassword && <Button variant="ghost" size="sm" aria-label={`Xoá mật khẩu ${t.loginName ?? t.gameName}`} onClick={async () => {
          if (!window.confirm(`Xoá mật khẩu của team ${t.loginName ?? t.gameName}? Thành viên sẽ phải dùng link riêng hoặc đặt mật khẩu mới.`)) return;
          try { await adminClearTeamPasswordFn({ data: { teamId: t.id } }); toast.success("Đã xoá mật khẩu team."); void qc.invalidateQueries({ queryKey: ["admin-teams"] }); }
          catch (e) { toast.error(e instanceof Error ? e.message : "Không xoá được mật khẩu."); }
        }}><KeyRound /> Xoá MK</Button>}
        <Button variant="ghostNeon" size="sm" aria-label={`Sửa ${t.gameName}`} onClick={() => setEditing(t.id)}><Pencil /> Sửa</Button>
      </li>)}
    </ul>
    <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Sửa team</DialogTitle><DialogDescription>Thay đổi được lưu ngay cho đội này, như khi đội tự sửa bằng link của mình.</DialogDescription></DialogHeader>
        {team.isError ? <p role="alert" className="text-sm text-destructive">{team.error instanceof Error ? team.error.message : "Không tải được team."}</p>
          : !team.data ? <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải team…</p>
          : <TeamEditForm key={editing ?? ""} idPrefix="admin-team" note={false} initial={team.data} onSave={save} />}
      </DialogContent>
    </Dialog>
  </section>;
}
