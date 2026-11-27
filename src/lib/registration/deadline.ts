import type { TimeSlotDef } from "@/lib/time-slots/time-slots";

export const REGISTRATION_LEAD_MINUTES = 20;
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
