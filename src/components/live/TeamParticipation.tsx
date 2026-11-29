import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { listTournamentBoardsFn } from "@/lib/logo-boards/logo-boards.functions";
import { TournamentBoardPicker } from "@/components/reg/TournamentBoardPicker";
import { useTimeSlots } from "@/lib/time-slots/use-time-slots";
import { getMyParticipationFn, joinTournamentBoardFn } from "@/lib/live-match/team-sharing.functions";

type Access = { id: string; key: string };

export function TeamParticipation({ access }: { access: Access }) {
  const timeSlots = useTimeSlots();
  const boards = useQuery({ queryKey: ["tournament-boards"], queryFn: () => listTournamentBoardsFn(), refetchInterval: 15000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const profile = useQuery({
    queryKey: ["my-participation", access.id, access.key],
    queryFn: () => getMyParticipationFn({ data: access }),
    refetchInterval: 15000,
    retry: false,
  });

  const toggle = async (boardId: string) => {
    if (!profile.data) return;
    setBusy(boardId);
    setError("");
    try {
      await joinTournamentBoardFn({ data: { ...access, boardId, join: !profile.data.boardIds.includes(boardId) } });
      await profile.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đăng ký được.");
      await profile.refetch();
    } finally {
      setBusy(null);
    }
  };

  if (profile.isPending) return <p role="status" className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> Đang tải hồ sơ team…</p>;
  if (!profile.data) return <p role="alert" className="text-destructive">Không tải được hồ sơ hoặc quyền tham gia đã bị thu hồi.</p>;
  const p = profile.data;

  return (
    <div className="space-y-6">
      <section className="rg-panel p-5 sm:p-7">
        <span className="rg-tag">Team của bạn</span>
        <div className="mt-5 flex items-center gap-4">
          <div className="rg-logo-pick">
            {p.logo ? <img src={p.logo} alt="Logo đã lưu" className="size-full object-contain p-3" /> : <span className="ms-xt text-3xl text-primary">AT</span>}
          </div>
          <div className="min-w-0">
            <div className="rg-hint">Tên dài trong phòng</div>
            <div className="ms-xt break-words text-2xl sm:text-3xl">{p.gameName}</div>
            <div className="rg-hint mt-2">Tên ngắn trong phòng</div>
            <div className="ms-xt break-words text-xl text-primary">{p.displayName || p.gameName}</div>
          </div>
        </div>
        <h3 className="rg-label mt-7">Chọn khung giờ custom</h3>
        <p className="rg-hint mt-1">{p.open ? "Bấm khung giờ để mở các bảng, rồi chọn B1/B2/B3" : "Đăng ký khung giờ đang đóng"}</p>
        <div className="mt-3">
          <TournamentBoardPicker
            timeSlots={timeSlots}
            boards={boards.data ?? []}
            selected={p.boardIds}
            busyId={busy}
            disabled={!p.open}
            onToggle={(board) => void toggle(board.id)}
          />
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      </section>
    </div>
  );
}
