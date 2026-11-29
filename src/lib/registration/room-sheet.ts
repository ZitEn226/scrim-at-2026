import { ROOM_AVATARS } from "@/lib/live-match/room-table";
import { TDB_FONTS } from "@/lib/scoring/td-board";
export const ROOM_SHEET_WIDTH = 980;
export const ROOM_SHEET_HEIGHT = 1230;
export const ROOM_SHEET_FONTS = TDB_FONTS;
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c] ?? c));
// Raster export palette mirrors the ink/chrome/primary semantic roles in styles.css.
const C = { ink: "#101012", row: "#1d1d20", line: "#454549", chrome: "#eeeeef", muted: "#b0b0b5", primary: "#f0313c" };
export type SheetTeam = { name: string; gameName?: string };
export function roomSheetSvg(label: string, day: string, teams: SheetTeam[], seats = 15) {
  const text = (x: number, y: number, value: string, size = 22, color = C.chrome, family = "AT Wide") => `<text x="${x}" y="${y}" fill="${color}" font-family="${family}" font-size="${size}">${escape(value)}</text>`;
  const rows = Array.from({ length: seats }, (_, i) => {
    const y = 198 + i * 58;
    const t = teams[i]; const avatar = ROOM_AVATARS[i];
    return `<rect x="32" y="${y}" width="916" height="52" fill="${C.row}"/><path d="M32 ${y}h916" stroke="${C.line}"/>` + text(45, y + 34, String(i + 1).padStart(2, "0"), 24, C.primary, "AT Mono Bold") + text(105, y + 34, (t?.gameName || t?.name || "— Trống —").slice(0, 30), 20) + text(560, y + 34, (t?.name ?? "").slice(0, 15), 20, C.primary) + text(790, y + 34, avatar?.name ?? "Dự bị", 18, C.muted);
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="980" height="${ROOM_SHEET_HEIGHT}" viewBox="0 0 980 ${ROOM_SHEET_HEIGHT}"><defs></defs><rect width="980" height="${ROOM_SHEET_HEIGHT}" fill="${C.ink}"/><path d="M32 32h916v100H32z" fill="${C.row}" stroke="${C.primary}" stroke-width="2"/>${text(52, 66, "CUSTOM AT · DANH SÁCH PHÒNG", 18, C.muted)}${text(52, 111, label, 34)}${text(730, 66, day, 18, C.muted)}${text(45, 180, "STT", 16, C.muted)}${text(105, 180, "TÊN DÀI", 16, C.muted)}${text(560, 180, "TÊN NGẮN", 16, C.muted)}${text(790, 180, "AVATAR", 16, C.muted)}${rows}${text(32, 1120, "Ghi đúng tên dài, tên ngắn và mang đúng avatar theo số thứ tự.", 20)}${text(32, 1160, "MUỐN CÓ TƯƠNG LAI — ĐĂNG KÝ CUSTOM AT", 18, C.primary)}</svg>`;
}