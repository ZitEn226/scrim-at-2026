import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Copy, Download, FileJson, Loader2, Pencil, Search } from "lucide-react";
import { toast } from "sonner";

import { AdminPage, Panel } from "@/components/AppNav";
import { SyncBadge } from "@/components/SyncBadge";
import { ColorPicker, NamePreview } from "@/components/namecode/ColorPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireAdminRoute } from "@/lib/admin/guard";
import { useSharedWorkspace } from "@/lib/admin/use-shared-workspace";
import { downloadBlob } from "@/lib/download";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";
import { adminNameCodeTeamsFn, adminSetNameCodeFn } from "@/lib/live-match/team-sharing.functions";
import { DEFAULT_NAME_CODE_OPTIONS, buildNameCodeFile, fileSlug, memberCode, nameCodeJson, normalizeHex, type NameCodeOptions, type NameCodeTeam } from "@/lib/name-code/name-code";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/code-ten")({
  beforeLoad: requireAdminRoute,
  head: () => ({
    meta: [
      { title: "Code tên thành viên — Custom AT Control" },
      { name: "description", content: "Xuất file PlayerNameOverwrite.json theo team hoặc cả phòng, chọn màu tên code để dán thẳng vào data game Free Fire." },
      { property: "og:title", content: "Code tên thành viên — Custom AT Control" },
      { property: "og:description", content: "Tên code, màu chữ và file PlayerNameOverwrite cho từng team, từng phòng." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: NameCodePage,
});

type Team = Awaited<ReturnType<typeof adminNameCodeTeamsFn>>["teams"][number];

const toCodeTeam = (t: Team): NameCodeTeam => ({ nation: t.nation.trim() || t.displayName || t.gameName, color: t.color, members: t.members });

function saveFile(json: string, name: string) {
  downloadBlob(new Blob([json], { type: "application/json;charset=utf-8" }), name);
}

function NameCodePage() {
  const qc = useQueryClient();
  const LIVE_TIME_SLOTS = useSlotCodes();
  const [slot, setSlot] = useState<string>("all");
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState<NameCodeOptions>(DEFAULT_NAME_CODE_OPTIONS);
  const sync = useSharedWorkspace("name-code", opts, setOpts, { fromShared: (raw) => ({ ...DEFAULT_NAME_CODE_OPTIONS, ...((raw ?? {}) as Partial<NameCodeOptions>) }) });
  const list = useQuery({ queryKey: ["name-code-teams"], queryFn: () => adminNameCodeTeamsFn(), refetchInterval: 6000 });
  const teams = useMemo(() => {
    const all = list.data?.teams ?? [];
    const inSlot = slot === "all" ? all : all.filter((t) => t.slots[slot]).sort((a, b) => (a.slots[slot]?.order ?? 999) - (b.slots[slot]?.order ?? 999) || (a.slots[slot]?.joined ?? "").localeCompare(b.slots[slot]?.joined ?? ""));
    const k = q.trim().toLowerCase();
    return k ? inSlot.filter((t) => `${t.gameName} ${t.displayName} ${t.nation} ${t.members.map((m) => `${m.gameId} ${memberCode(m)}`).join(" ")}`.toLowerCase().includes(k)) : inSlot;
  }, [list.data, slot, q]);
  const [saving, setSaving] = useState<string | null>(null);

  const set = async (ids: string[], patch: { color?: string; nation?: string }, msg: string) => {
    if (!ids.length) return;
    setSaving(ids.length > 1 ? "bulk" : (ids[0] ?? null));
    try {
      await adminSetNameCodeFn({ data: { teamIds: ids, ...patch } });
      await qc.invalidateQueries({ queryKey: ["name-code-teams"] });
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không lưu được.");
    } finally {
      setSaving(null);
    }
  };

  const roomFile = () => nameCodeJson(buildNameCodeFile(teams.map(toCodeTeam), opts));
  const players = teams.reduce((n, t) => n + t.members.filter((m) => m.gameId && memberCode(m)).length, 0);
  const label = slot === "all" ? "tat-ca-team" : `phong-${slot}`;

  return (
    <AdminPage
      kicker="Data game · PlayerNameOverwrite"
      title="Code tên"
      accent="thành viên"
      wide
      intro={
        <>
          Hồ sơ team được lưu lâu dài. File được tạo từ ID, tên code, tên team và màu hiện tại; thay đổi các thông tin này sẽ thay đổi file. <Link to="/sua-team" className="font-semibold text-foreground underline underline-offset-2">Sửa thông tin team</Link>.
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <div className="ad-plate flex flex-wrap items-center gap-1 p-1" role="group" aria-label="Chọn phòng">
            {["all", ...LIVE_TIME_SLOTS].map((s) => {
              const n = s === "all" ? list.data?.teams.length ?? 0 : (list.data?.teams ?? []).filter((t) => t.slots[s]).length;
              return (
                <button key={s} type="button" aria-pressed={slot === s} onClick={() => setSlot(s)} className={cn("rounded-lg px-3 py-1.5 font-display text-sm font-bold uppercase transition-all", slot === s ? "bg-gradient-neon text-primary-foreground shadow-neon" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                  {s === "all" ? "Tất cả team" : `Phòng ${s}`} <span className="opacity-70">({n})</span>
                </button>
              );
            })}
            <div className="relative ml-auto w-full sm:w-56">
              <Search className="absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm team, ID, tên…" className="h-9 pl-8" aria-label="Tìm team" />
            </div>
          </div>

          {list.isLoading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải team…</p>
          ) : list.isError ? (
            <p className="text-sm text-destructive">Không tải được danh sách team.</p>
          ) : teams.length === 0 ? (
            <p className="ad-panel p-5 text-sm text-muted-foreground">{slot === "all" ? "Chưa có team nào đăng ký." : `Chưa có team nào vào phòng ${slot}.`}</p>
          ) : (
            <div className="space-y-3">
              {teams.map((t, i) => (
                <TeamCard key={t.id} team={t} seat={slot === "all" ? null : i + 1} busy={saving === t.id || saving === "bulk"} opts={opts} onSet={(patch, msg) => set([t.id], patch, msg)} />
              ))}
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Panel title="Tải file">
            <p className="mb-3 text-sm text-muted-foreground">
              {slot === "all" ? "Tất cả team" : `Phòng ${slot}`}: <b className="text-foreground">{teams.length}</b> team · <b className="text-foreground">{players}</b> người có tên code.
            </p>
            <div className="grid gap-2">
              <Button variant="neon" size="lg" disabled={!players} onClick={() => saveFile(roomFile(), `PlayerNameOverwrite-${label}.json`)}>
                <Download /> Tải file {slot === "all" ? "tất cả team" : `cả phòng ${slot}`}
              </Button>
              <Button variant="ghostNeon" disabled={!players} onClick={() => void navigator.clipboard.writeText(roomFile()).then(() => toast.success("Đã copy nội dung file — dán thẳng vào data game."), () => toast.error("Không copy được."))}>
                <Copy /> Copy nội dung file
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">File giữ đúng cấu trúc game: <code>PlayerNameList</code> (ID, tên code, tên team, màu) và <code>TeamRegionList</code>. Mỗi team cũng có nút tải file riêng.</p>
          </Panel>
          <Panel title="Đổi màu hàng loạt">
            <p className="mb-2 text-sm text-muted-foreground">Áp một màu cho mọi team đang hiện ({teams.length}).</p>
            <ColorPicker value="#FFFFFF" disabled={!teams.length || saving === "bulk"} label="Màu cho tất cả" onChange={(hex) => void set(teams.map((t) => t.id), { color: hex }, `Đã đổi màu ${teams.length} team sang ${hex}.`)} />
          </Panel>
          <Panel title="Khu vực phòng (TeamRegion)">
            <div className="space-y-3">
              <label className="block space-y-1 text-xs font-semibold uppercase text-muted-foreground">
                Tên khu vực
                <Input value={opts.region} maxLength={30} onChange={(e) => setOpts({ ...opts, region: e.target.value })} className="h-9 font-semibold normal-case" />
              </label>
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1 text-xs font-semibold uppercase text-muted-foreground">
                  Màu khu vực
                  <ColorPicker value={opts.regionColor} onChange={(regionColor) => setOpts({ ...opts, regionColor })} label="Màu khu vực" />
                </div>
                <label className="space-y-1 text-xs font-semibold uppercase text-muted-foreground">
                  Số đội
                  <Input type="number" min={1} max={60} value={opts.seats} onChange={(e) => setOpts({ ...opts, seats: Math.max(1, Math.min(60, Number(e.target.value) || 15)) })} className="h-9 w-20" />
                </label>
              </div>
              <SyncBadge status={sync} />
            </div>
          </Panel>
        </aside>
      </div>
    </AdminPage>
  );
}

function TeamCard({ team, seat, busy, opts, onSet }: { team: Team; seat: number | null; busy: boolean; opts: NameCodeOptions; onSet: (patch: { color?: string; nation?: string }, msg: string) => void }) {
  const [nation, setNation] = useState(team.nation);
  const [editing, setEditing] = useState(false);
  const shownNation = team.nation.trim() || team.displayName || team.gameName;
  const coded = team.members.filter((m) => m.gameId || m.name || m.codeName);
  const missing = coded.filter((m) => !m.gameId).length;
  const color = normalizeHex(team.color);
  const download = () => saveFile(nameCodeJson(buildNameCodeFile([toCodeTeam(team)], opts)), `PlayerNameOverwrite-${fileSlug(shownNation)}.json`);
  return (
    <article className="ad-panel grid gap-3 p-4 md:grid-cols-[minmax(180px,240px)_1fr_auto] md:items-center">
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-center gap-2">
          {seat != null && <span className="grid h-7 min-w-7 place-items-center rounded bg-primary px-1 font-display text-sm font-black text-primary-foreground">{String(seat).padStart(2, "0")}</span>}
          <b className="truncate font-display text-lg uppercase">{team.displayName || team.gameName}</b>
        </div>
        {editing ? (
          <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); setEditing(false); if (nation.trim() !== team.nation) onSet({ nation: nation.trim() }, "Đã lưu tên team trong file."); }}>
            <Input autoFocus value={nation} maxLength={40} onChange={(e) => setNation(e.target.value)} placeholder={team.displayName || team.gameName} className="h-8 text-sm" aria-label="Tên team trong file (PlayerNation)" />
            <Button type="submit" size="sm" variant="ghostNeon">Lưu</Button>
          </form>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary" title="Tên team ghi vào PlayerNation">
            Tên team trong file: <b className="text-foreground">{shownNation}</b> <Pencil className="size-3" />
          </button>
        )}
        <ColorPicker value={color} disabled={busy} label="Màu tên code" onChange={(hex) => onSet({ color: hex }, `Đã đổi màu ${team.displayName || team.gameName} sang ${hex}.`)} />
      </div>
      <div className="min-w-0">
        {coded.length === 0 ? (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><AlertTriangle className="size-4 text-primary" /> Team chưa nhập thành viên.</p>
        ) : (
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {coded.map((m, i) => (
              <li key={i} className="flex min-w-0 items-center gap-2 rounded-md bg-muted/40 px-2 py-1">
                <span className={cn("w-[92px] shrink-0 font-mono text-xs", m.gameId ? "text-muted-foreground" : "text-destructive")}>{m.gameId || "thiếu ID"}</span>
                <NamePreview text={memberCode(m)} color={color} />
              </li>
            ))}
          </ul>
        )}
        {missing > 0 && <p className="mt-1 text-xs text-destructive">{missing} người thiếu ID game sẽ không có trong file.</p>}
      </div>
      <div className="flex gap-2 md:flex-col">
        <Button variant="ghostNeon" size="sm" disabled={!coded.some((m) => m.gameId)} onClick={download}><FileJson /> File team</Button>
        {busy && <Loader2 className="size-4 animate-spin text-primary" />}
      </div>
    </article>
  );
}

