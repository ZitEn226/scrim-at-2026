import { useQuery } from "@tanstack/react-query";

import { DEFAULT_TIME_SLOTS, type TimeSlotDef } from "./time-slots";
import { getTimeSlotsFn } from "./time-slots.functions";

export const TIME_SLOTS_KEY = ["time-slots"] as const;

/** Admin-created time slots (falls back to the default list while loading or offline). */
export function useTimeSlots(): TimeSlotDef[] {
  const q = useQuery({ queryKey: TIME_SLOTS_KEY, queryFn: () => getTimeSlotsFn(), staleTime: 60_000, retry: 1 });
  return q.data ?? DEFAULT_TIME_SLOTS;
}

export function useSlotCodes(): string[] {
  return useTimeSlots().map((s) => s.code);
}
