import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { DEFAULT_TIME_SLOTS, sortSlots, timeSlotDefSchema, type TimeSlotDef } from "./time-slots";

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Server-side read shared by every feature that lists or checks slots. */
export async function loadTimeSlots(): Promise<TimeSlotDef[]> {
  const client = await db();
  const { data, error } = await client.from("time_slots").select("code, starts_at, ends_at, sort_order");
  if (error) throw new Error("Không tải được khung giờ.");
  if (!data?.length) return DEFAULT_TIME_SLOTS;
  return sortSlots(data.map((r) => ({ code: r.code, start: r.starts_at, end: r.ends_at })));
}

/** Throws when a slot code is not one the admin created. */
export async function assertSlot(code: string) {
  const list = await loadTimeSlots();
  if (!list.some((s) => s.code === code)) throw new Error(`Khung giờ ${code} không có trong danh sách.`);
}

/** Public: every page that shows or picks a time slot reads this list. */
export const getTimeSlotsFn = createServerFn({ method: "GET" }).handler(async () => loadTimeSlots());

/** Admin: replace the whole list (add, remove, change times). */
export const saveTimeSlotsFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ slots: z.array(timeSlotDefSchema).min(1).max(24) }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("@/lib/admin/admin-session.server");
    await requireAdmin();
    const codes = data.slots.map((s) => s.code);
    if (new Set(codes).size !== codes.length) throw new Error("Có khung giờ bị trùng.");
    const client = await db();
    const sorted = sortSlots(data.slots);
    const { error: delError } = await client.from("time_slots").delete().not("code", "in", `(${codes.map((c) => `"${c}"`).join(",")})`);
    if (delError) throw new Error("Không lưu được khung giờ.");
    const { error } = await client.from("time_slots").upsert(sorted.map((s, i) => ({ code: s.code, starts_at: s.start, ends_at: s.end, sort_order: i })), { onConflict: "code" });
    if (error) throw new Error("Không lưu được khung giờ.");
    return sorted;
  });
