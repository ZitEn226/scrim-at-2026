import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { vnDate } from "@/lib/honors/honors";
import { sortSlots } from "@/lib/time-slots/time-slots";
import { dailyBoardRows } from "./daily-boards";

/** Idempotent day rollover; the existing unique identity also protects concurrent callers. */
export async function ensureDailyBoards(client: SupabaseClient<Database>, playDate = vnDate()) {
  const { data: slots, error: slotError } = await client
    .from("time_slots").select("code,starts_at,ends_at").limit(24);
  if (slotError) throw new Error("Không tải được khung giờ.");
  const rows = dailyBoardRows(sortSlots((slots ?? []).map((s) => ({
    code: s.code, start: s.starts_at, end: s.ends_at,
  }))), playDate);
  const { data: existing, error: readError } = await client.from("logo_boards")
    .select("kind,time_slot,board_no").eq("play_date", playDate).eq("board_no", 1).limit(100);
  if (readError) throw new Error("Không tải được bảng mặc định.");
  const missing = rows.filter((r) => !(existing ?? []).some((b) =>
    b.kind === r.kind && b.time_slot === r.time_slot));
  if (!missing.length) return;
  // The identity index is partial, so insert rather than a PostgREST onConflict upsert.
  for (const row of missing) {
    const { error } = await client.from("logo_boards").insert(row);
    if (error && error.code !== "23505") throw new Error("Không tạo được B1 hằng ngày.");
  }
}