import { useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Crown, Loader2, Swords, Trophy, UserRound } from "lucide-react";

import { addDays, vnDate, weekStart } from "@/lib/honors/honors";
import { getWeeklyHonorsFn } from "@/lib/honors/honors.functions";
import { cn } from "@/lib/utils";

const fmt = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

/** Public weekly honours: teams and players of the week, from every Custom AT room played that week. */
export function WeeklyHonors({ className }: { className?: string }) {
  const thisWeek = weekStart(vnDate());
  const [week, setWeek] = useState(thisWeek);
  const q = useQuery({ queryKey: ["weekly-honors", week], queryFn: () => getWeeklyHonorsFn({ data: { week } }), staleTime: 60_000 });
  const d = q.data;
  return (
    <section className={cn("rg-panel space-y-5 p-5 sm:p-7", className)} aria-label="Bảng vàng tuần">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="rg-tag flex items-center gap-2"><Trophy className="size-4" /> Bảng vàng tuần</span>
        <div className="flex items-center gap-1">
          <button type="button" className="rg-week-btn" aria-label="Tuần trước" onClick={() => setWeek(addDays(week, -7))}><ChevronLeft className="size-4" /></button>
          <span className="rg-label min-w-[130px] text-center">{fmt(week)} – {fmt(addDays(week, 6))}</span>
          <button type="button" className="rg-week-btn" aria-label="Tuần sau" disabled={week >= thisWeek} onClick={() => setWeek(addDays(week, 7))}><ChevronRight className="size-4" /></button>
        </div>
      </div>
      {q.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" /> Đang tải bảng vàng…</p>
      ) : q.isError ? (
        <p role="alert" className="text-sm">Chưa tải được bảng vàng, thử lại sau.</p>
      ) : !d || !d.rooms ? (
        <p className="rg-hint">Tuần này chưa có phòng nào kết thúc. Thi đấu để có tên trên bảng vàng!</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <h3 className="rg-label flex items-center gap-2"><Crown className="size-4 text-primary" /> Team của tuần · {d.rooms} phòng</h3>
            <p className="rg-hint">Mỗi phòng: Top 1 tổng +5 · Top 2 +3 · Top 3 +1 · mỗi Booyah +1</p>
            <ol className="ms-panel overflow-visible">
              {d.teams.map((t, i) => (
                <li key={t.key} className={cn("rg-honor-row", i === 0 && "rg-honor-top")} style={{ "--i": i } as CSSProperties}>
                  <span className="rg-honor-rank">{String(i + 1).padStart(2, "0")}</span>
                  <span className="rg-honor-avatar">{t.logo ? <img src={t.logo} alt="" className="size-full object-contain" /> : <Trophy className="size-4 opacity-60" />}</span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate">{t.name}</b>
                    <span className="rg-hint block truncate">{[`${t.rooms} phòng`, ...t.podiums.map((n, k) => (n ? `Top${k + 1} ×${n}` : "")), `${t.booyah} booyah`].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="rg-honor-score">{t.points}<small>điểm</small></span>
                </li>
              ))}
            </ol>
          </div>
          <div className="space-y-3">
            <h3 className="rg-label flex items-center gap-2"><Swords className="size-4 text-primary" /> Tuyển thủ của tuần</h3>
            <ol className="ms-panel overflow-visible">
              {d.players.map((p, i) => (
                <li key={`${p.name}-${i}`} className={cn("rg-honor-row", i === 0 && "rg-honor-top")} style={{ "--i": i } as CSSProperties}>
                  <span className="rg-honor-rank">{String(i + 1).padStart(2, "0")}</span>
                  <span className="rg-honor-avatar">{p.photo ? <img src={p.photo} alt="" className="size-full object-cover object-top" /> : p.logo ? <img src={p.logo} alt="" className="size-full object-contain" /> : <UserRound className="size-4 opacity-60" />}</span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate">{p.name}</b>
                    <span className="rg-hint block truncate">{p.team} · {p.damage} dmg · {p.rooms} phòng</span>
                  </span>
                  <span className="rg-honor-score">{p.kills}<small>kill</small></span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
