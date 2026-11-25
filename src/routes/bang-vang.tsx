import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { AdminPage, Panel } from "@/components/AppNav";
import { WeeklyHonors } from "@/components/honors/WeeklyHonors";
import { Button } from "@/components/ui/button";
import { requireAdminRoute } from "@/lib/admin/guard";
import { addDays, vnDate, weekStart } from "@/lib/honors/honors";
import { deleteRoomResultFn, listRoomResultsFn } from "@/lib/honors/honors.functions";

export const Route = createFileRoute("/bang-vang")({
  beforeLoad: requireAdminRoute,
  head: () => ({ meta: [
    { title: "Bảng vàng tuần — Custom AT Control" },
    { name: "description", content: "Bảng xếp hạng tuần vinh danh team và tuyển thủ Custom AT, tổng hợp từ mọi phòng đã kết thúc trong tuần." },
    { property: "og:title", content: "Bảng vàng tuần — Custom AT Control" },
    { property: "og:description", content: "Vinh danh team và tuyển thủ của tuần trên Custom AT." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: HonorsTab,
});

function HonorsTab() {
  const qc = useQueryClient();
  const thisWeek = weekStart(vnDate());
  const [week, setWeek] = useState(thisWeek);
  const rooms = useQuery({ queryKey: ["room-results", week], queryFn: () => listRoomResultsFn({ data: { week } }) });
  const remove = async (playedOn: string, slot: string) => {
    try {
      await deleteRoomResultFn({ data: { playedOn, slot } });
      toast.success("Đã bỏ phòng khỏi bảng vàng.");
      void rooms.refetch();
      void qc.invalidateQueries({ queryKey: ["weekly-honors"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Không xoá được."); }
  };
  return (
    <AdminPage kicker="Vinh danh" title="Bảng vàng" accent="tuần" intro="Mỗi phòng đủ 4 trận được tự lưu từ tab Điều khiển LIVE. Bảng vàng cộng điểm team và kill tuyển thủ của cả tuần (thứ Hai → Chủ nhật) và hiện trên trang đăng ký team.">
      <WeeklyHonors />
      <Panel title="Các phòng đã lưu" action={
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Tuần trước" onClick={() => setWeek(addDays(week, -7))}><ChevronLeft /></Button>
          <span className="min-w-[120px] text-center text-sm font-semibold">{week.slice(8)}/{week.slice(5, 7)} – {addDays(week, 6).slice(8)}/{addDays(week, 6).slice(5, 7)}</span>
          <Button variant="ghost" size="icon" aria-label="Tuần sau" disabled={week >= thisWeek} onClick={() => setWeek(addDays(week, 7))}><ChevronRight /></Button>
        </div>
      }>
        {rooms.isPending ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải…</p>
          : !rooms.data?.rooms.length ? <p className="text-sm text-muted-foreground">Tuần này chưa lưu phòng nào.</p>
          : <ul className="divide-y divide-border">
              {rooms.data.rooms.map((r) => (
                <li key={`${r.playedOn}-${r.slot}`} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="w-28 font-display font-bold">{r.playedOn.slice(8)}/{r.playedOn.slice(5, 7)} · {r.slot}</span>
                  <span className="min-w-0 flex-1 text-sm text-muted-foreground">{r.teams} đội · top 1: <b className="text-foreground">{r.leader || "—"}</b></span>
                  <Button variant="ghost" size="sm" onClick={() => remove(r.playedOn, r.slot)}><Trash2 /> Bỏ</Button>
                </li>
              ))}
            </ul>}
      </Panel>
    </AdminPage>
  );
}
