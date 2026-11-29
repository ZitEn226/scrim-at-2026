import type { TimeSlotDef } from "@/lib/time-slots/time-slots";

export const REGISTRATION_LEAD_MINUTES = 5;
export function registrationDeadline(
  day: string,
  slot: string | null,
  slots: TimeSlotDef[],
): number | null {
  const window = slots.find((s) => s.code === slot);
  if (!window) return null;
  return Date.parse(`${day}T${window.start}:00+07:00`) - REGISTRATION_LEAD_MINUTES * 60_000;
}
export function registrationClosed(
  day: string,
  slot: string | null,
  slots: TimeSlotDef[],
  now = Date.now(),
) {
  const at = registrationDeadline(day, slot, slots);
  return at !== null && now >= at;
}

/** The normal cutoff always wins unless an admin explicitly reopened this board. */
export function registrationIsOpen(
  board: {
    is_open: boolean;
    registration_override: boolean;
    play_date: string;
    time_slot: string | null;
  },
  slots: TimeSlotDef[],
  now = Date.now(),
) {
  return board.is_open && (
    board.registration_override ||
    !registrationClosed(board.play_date, board.time_slot, slots, now)
  );
}
