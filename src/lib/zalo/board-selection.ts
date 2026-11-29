import { normalizeSlot, parseBoxCommand, type BoardTemplates } from "./boards";
import { codeStart, type TimeSlotDef } from "@/lib/time-slots/time-slots";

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

/** /autobang 18H,20H or /stopautobang 18H 20H — one switch for every board of each slot. */
export function parseAutoSlotsCommand(text: string): string[] | null {
  const value = text.replace(/^\/(?:autobang|stopautobang)\s*/i, "").trim();
  if (!value) return null;
  const tokens = value.split(/[\s,]+/).filter(Boolean);
  if (!tokens.length || tokens.length > 30) return null;
  const slots = tokens.map((token) => normalizeSlot(token));
  if (slots.some((slot) => slot === null)) return null;
  return [...new Set(slots.filter((slot): slot is string => slot !== null))];
}

/** Once admin enables a slot it posts immediately, and always stops at the slot code's named time + 8 minutes. */
export function autoSlotActive(day: string, code: string, slots: TimeSlotDef[], now = Date.now()) {
  if (!slots.some((s) => s.code === code)) return false;
  const cutoff = Date.parse(`${day}T${codeStart(code)}:00+07:00`) + 8 * 60_000;
  return now < cutoff;
}
