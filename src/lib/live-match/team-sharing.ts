import { z } from "zod";
// type-only: keeps the board engine and Free Fire catalog out of the public registration pages
import type { LiveEditorState } from "./board";
import { teamKey } from "./standings";
import { CODE_NAME_MAX, CODE_NAME_RE, MEMBER_ID_RE, MEMBER_NAME_RE, MEMBER_SLOTS, type TeamMember } from "./members";

export const teamAccessSchema = z.object({ id: z.string().uuid(), key: z.string().regex(/^[a-f0-9]{48}$/) });
const dataImage = (max: number) => z.string().max(max).regex(/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/);
/** One member slot as sent by the edit page: "keep" keeps the stored photo of that slot. */
export const memberInputSchema = z.object({
  name: z.string().trim().max(40).regex(MEMBER_NAME_RE, "Tên thành viên chỉ gồm chữ không dấu, số và dấu . _ - (VD: AT.MQUAN)."),
  gameId: z.string().trim().regex(MEMBER_ID_RE, "ID game chỉ gồm chữ số."),
  photo: z.union([z.literal("keep"), dataImage(600_000), z.null()]),
  codeName: z.string().trim().max(CODE_NAME_MAX).regex(CODE_NAME_RE, "Tên code không được có dấu ngoặc kép hoặc dấu \\.").optional(),
});
export type MemberInput = z.infer<typeof memberInputSchema>;
export const teamDetailsSchema = z.object({
  /** new long name (omitted = unchanged) */
  gameName: z.string().trim().min(1).max(80).optional(),
  displayName: z.string().trim().min(1).max(80),
  logo: dataImage(90_000).nullable(),
  /** sharp logo copy for the room-logo ZIP: new image, or omitted = keep the stored one */
  logoHd: dataImage(1_800_000).optional(),
  /** member slots (omitted = unchanged) */
  members: z.array(memberInputSchema).max(MEMBER_SLOTS).optional(),
});
export function randomTeamKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
}
export async function hashTeamKey(value: string) {
  const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}
export async function canEditTeam(row: { token_hash: string; revoked: boolean } | null, key: string) {
  return !!row && !row.revoked && row.token_hash === await hashTeamKey(key);
}
export interface SharedTeam { id: string; game_name: string; display_name: string; logo: string | null; updated_at: string; revoked: boolean; members?: TeamMember[] }
const sameMembers = (a: TeamMember[] | undefined, b: TeamMember[] | undefined) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
/** Teams of one time slot; with no slot picked yet, every team that joined any slot (so logos are never missing). */
export function teamsForSlot<T extends { slots: string[] }>(teams: T[], slot: string | null): T[] {
  return slot ? teams.filter((team) => team.slots.includes(slot)) : teams.filter((team) => team.slots.length > 0);
}
export function mergeSharedTeams(state: LiveEditorState, teams: SharedTeam[]): LiveEditorState {
  let next = state;
  for (const team of teams) {
    const key = teamKey(team.game_name);
    const name = team.display_name || team.game_name;
    const members = (team.members ?? []).filter((m) => m.photo || m.gameId || m.name);
    if (next.names[key] === name && (next.logos[key] ?? null) === team.logo && sameMembers(next.members?.[key], members.length ? members : undefined) && next.roster.some((r) => teamKey(r) === key)) continue;
    const logos = { ...next.logos };
    if (team.logo) logos[key] = team.logo; else delete logos[key];
    const all = { ...next.members };
    if (members.length) all[key] = members; else delete all[key];
    next = { ...next, logos, members: all, names: { ...next.names, [key]: name }, roster: next.roster.some((r) => teamKey(r) === key) ? next.roster : [...next.roster, team.game_name] };
  }
  return next;
}