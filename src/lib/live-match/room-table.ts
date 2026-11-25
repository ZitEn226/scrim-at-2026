import catalog from "./ff-catalog.json";

/**
 * Fixed in-room avatar for each slot 01–15 (organiser's room sheet). Teams must wear this avatar.
 * `code` is the avatar's HEADPICS id: Free Fire shows `<code>.png` from the observer's BackPackPics folder.
 */
export const ROOM_AVATARS = [
  { name: "Andrew", charId: 241, code: "902000006" },
  { name: "Kelly", charId: 242, code: "902000007" },
  { name: "Olivia", charId: 225, code: "902000008" },
  { name: "Ford", charId: 230, code: "902000009" },
  { name: "Nikita", charId: 227, code: "902000010" },
  { name: "Misha", charId: 234, code: "902000012" },
  { name: "Maxim", charId: 228, code: "902000030" },
  { name: "Kla", charId: 235, code: "902000062" },
  { name: "Paloma", charId: 231, code: "902000080" },
  { name: "Miguel", charId: 239, code: "902000081" },
  { name: "Caroline", charId: 232, code: "902000096" },
  { name: "Antonio", charId: 226, code: "902000102" },
  { name: "Ngộ Không", charId: 236, code: "902000110" },
  { name: "Moco", charId: 233, code: "902000119" },
  { name: "Hayato", charId: 240, code: "902000130" },
] as const;

export const ROOM_SIZE = ROOM_AVATARS.length;

const heads = new Map((catalog as { chars: { id: number; head?: string }[] }).chars.map((c) => [c.id, c.head ?? ""]));
export function avatarHead(charId: number) {
  return heads.get(charId) ?? "";
}

/** `order` is the admin-set seat (null = not arranged yet, goes after arranged teams by join time). */
export interface RoomEntry { id: string; gameName: string; displayName: string; joinedAt: string; order?: number | null | undefined }
export interface RoomRow { no: number; id: string; gameName: string; displayName: string; avatar: (typeof ROOM_AVATARS)[number] | null }

/** Teams of one time slot in admin order, then join order: the first 15 take slots 01–15 with their fixed avatar, the rest wait (no avatar). */
export function buildRoomRows(entries: RoomEntry[]): RoomRow[] {
  return [...entries]
    .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.joinedAt.localeCompare(b.joinedAt) || a.id.localeCompare(b.id))
    .map((e, i) => ({ no: i + 1, id: e.id, gameName: e.gameName, displayName: e.displayName || e.gameName, avatar: ROOM_AVATARS[i] ?? null }));
}

export function roomImageName(slot: string, date = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `phong-custom-at-${slot}-${p(date.getDate())}-${p(date.getMonth() + 1)}.png`;
}
