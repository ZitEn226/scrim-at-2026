import { normalizeSlot, parseBoxCommand, type BoardTemplates } from "./boards";
import type { TimeSlotDef } from "@/lib/time-slots/time-slots";

export type BoardSelection = { type: "all" } | { type: "slot"; slot: string } | { type: "boards"; boards: { slot: string; boardNo: number; kind: string }[] };
export function parseBoardSelection(text: string, templates: BoardTemplates, exact = false): BoardSelection | null {
  const value = text.replace(/^\/(?:guiall|xoabang|autobang|stopautobang)\s*/i, "").trim();
  if (!exact && /^all$/i.test(value)) return { type: "all" };
  const slot = normalizeSlot(value);
  if (!exact && slot) return { type: "slot", slot };
  const parts = value.split(",").map((s) => s.trim());
  if (!parts.length || parts.length > 30 || parts.some((s) => !/\bB(?:ANG|ẢNG)?\d+\b/i.test(s))) return null;
  const boards = parts.map((s) => parseBoxCommand(s, templates));
  if (boards.some((b) => b === null)) return null;
  return { type: "boards", boards: boards.filter((b) => b !== null) };
}
export function boardHasNotEnded(b: { play_date: string; time_slot: string }, slots: TimeSlotDef[], now = Date.now()) {
  const slot = slots.find((s) => s.code === b.time_slot);
  if (!slot) return false;
  const start = Date.parse(`${b.play_date}T${slot.start}:00+07:00`);
  let end = Date.parse(`${b.play_date}T${slot.end}:00+07:00`);
  if (end <= start) end += 86_400_000;
  return now < end;
}
export function missingReminderBucket(day: string, slot: string, slots: TimeSlotDef[], last: string | null, now = Date.now()) {
  const window = slots.find((s) => s.code === slot);
  if (!window) return null;
  const start = Date.parse(`${day}T${window.start}:00+07:00`);
  const first = start - 60 * 60_000;
  if (now < first || now >= start - 5 * 60_000) return null;
  const bucket = first + Math.floor((now - first) / 300_000) * 300_000;
  return last && Date.parse(last) >= bucket ? null : bucket;
}

/** A future board is released eight minutes after the immediately preceding configured start. */
export function boardReleaseAt(day: string, code: string, slots: TimeSlotDef[]): number | null {
  const ordered = [...slots].sort((a, b) => a.start.localeCompare(b.start));
  const index = ordered.findIndex((s) => s.code === code);
  if (index < 0) return null;
  const previous = ordered[index - 1] ?? ordered[ordered.length - 1];
  if (!previous) return null;
  return Date.parse(`${day}T${previous.start}:00+07:00`) - (index === 0 ? 86_400_000 : 0) + 8 * 60_000;
}
export function boardReleased(b: { play_date: string; time_slot: string }, slots: TimeSlotDef[], now = Date.now()) {
  const at = boardReleaseAt(b.play_date, b.time_slot, slots);
  return at !== null && now >= at && boardHasNotEnded(b, slots, now);
}

/** No board posts automatically until an admin explicitly enables that exact board. */
export function boardAutoPostReady(b: { play_date: string; time_slot: string; auto_board_enabled: boolean }, slots: TimeSlotDef[], now = Date.now()) {
  return b.auto_board_enabled && boardReleased(b, slots, now);
}

/** Only the newest due slot may auto-post; missed older slots must never be backfilled later. */
export function automaticReleaseSlot(day: string, slots: TimeSlotDef[], now = Date.now()): string | null {
  let latest: { code: string; at: number } | null = null;
  for (const slot of slots) {
    const at = boardReleaseAt(day, slot.code, slots);
    if (at !== null && at <= now && (!latest || at > latest.at)) latest = { code: slot.code, at };
  }
  return latest?.code ?? null;
}
