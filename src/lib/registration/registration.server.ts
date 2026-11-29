import { registrationClosed } from "./deadline";
import { loadTimeSlots } from "@/lib/time-slots/time-slots.functions";
import type { db } from "@/lib/zalo/bot.server";

export async function assertTeamRegistrationEditable(
  client: Awaited<ReturnType<typeof db>>,
  teamId: string,
) {
  const { data: memberships } = await client
    .from("registration_teams")
    .select("board_id")
    .eq("team_id", teamId);
  if (!memberships?.length) return;
  const { data: boards, error } = await client
    .from("logo_boards")
    .select("play_date,time_slot,registration_override")
    .in(
      "id",
      memberships.map((m) => m.board_id),
    );
  if (error) throw new Error("Không kiểm tra được hạn đăng ký.");
  const slots = await loadTimeSlots();
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  if (
    boards?.some((b) => b.play_date >= today && !b.registration_override && registrationClosed(b.play_date, b.time_slot, slots))
  ) {
    throw new Error("Bảng đã khóa logo, tên team và code tên trước giờ bắn 5 phút.");
  }
}
