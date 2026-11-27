import { z } from "zod";

/** One custom time slot the admin created: its code ("13H", "23H40") and play window. */
export interface TimeSlotDef {
  code: string;
  start: string;
  end: string;
}

/** Slot codes look like "10H", "13H", "23H40". */
export const SLOT_CODE_RE = /^[0-9]{1,2}H([0-9]{2})?$/;
export const slotCodeSchema = z.string().trim().toUpperCase().regex(SLOT_CODE_RE, "Khung giờ dạng 13H hoặc 23H40");
const hhmm = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "Giờ dạng HH:MM");
export const timeSlotDefSchema = z.object({ code: slotCodeSchema, start: hhmm, end: hhmm });

/** Used until the admin saves a list: the usual Custom AT slots plus the new 10H. */
export const DEFAULT_TIME_SLOTS: TimeSlotDef[] = [
  { code: "10H", start: "10:00", end: "12:00" },
  { code: "13H", start: "13:00", end: "15:00" },
  { code: "15H", start: "15:00", end: "17:00" },
  { code: "18H", start: "17:00", end: "19:40" },
  { code: "20H", start: "20:00", end: "21:30" },
  { code: "22H", start: "21:40", end: "23:30" },
  { code: "23H40", start: "23:40", end: "01:30" },
  { code: "1H", start: "01:40", end: "03:30" },
];

/** "23H40" → "23:40", "1H" → "01:00": the start time a slot code names. */
export function codeStart(code: string): string {
  const m = SLOT_CODE_RE.exec(code) ? /^([0-9]{1,2})H([0-9]{2})?$/.exec(code) : null;
  if (!m?.[1]) return "00:00";
  return `${m[1].padStart(2, "0")}:${m[2] ?? "00"}`;
}

/** Day order for a Custom AT schedule: the day starts at 06:00, so 01H comes after 23H40. */
export function slotOrderKey(code: string) {
  const [h, m] = codeStart(code).split(":").map(Number) as [number, number];
  const minutes = h * 60 + m;
  return minutes < 6 * 60 ? minutes + 24 * 60 : minutes;
}

export const sortSlots = (list: TimeSlotDef[]) => [...list].sort((a, b) => slotOrderKey(a.code) - slotOrderKey(b.code));

/** "13H" + "13:00-15:00" label used in menus. */
export const slotRange = (s: TimeSlotDef) => `${s.start}-${s.end}`;
