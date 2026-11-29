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
  // The identity index is partial, so insert rather than a PostgREST onConflict upsert.
  for (const row of missing) {
    const { error } = await client.from("logo_boards").insert(row);
    if (error && error.code !== "23505") throw new Error("Không tạo được B1 hằng ngày.");
  }
  // Extra bot boards also get a board-specific logo roster, not an aggregate B1 list.
  const { data: matchBoards } = await client.from("match_boards").select("kind,time_slot,board_no,seats").eq("play_date", playDate).order("board_no").limit(500);
  const { data: allLogoBoards } = await client.from("logo_boards").select("kind,time_slot,board_no,bot_deleted").eq("play_date", playDate).limit(500);
  for (const b of matchBoards ?? []) {
    if ((allLogoBoards ?? []).some((x) => x.kind === b.kind && x.time_slot === b.time_slot && x.board_no === b.board_no)) continue;
    const { error } = await client.from("logo_boards").insert({ kind: b.kind, time_slot: b.time_slot, board_no: b.board_no, seats: b.seats, play_date: playDate, title: `${b.time_slot} ${b.kind === "giai" ? "PG" : "PT"} - Bảng ${b.board_no}` });
    if (error && error.code !== "23505") throw new Error("Không đồng bộ được bảng logo.");
  }
}