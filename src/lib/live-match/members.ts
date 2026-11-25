/** Team members (up to 5) a team uploads on its edit page: photo, game ID, in-game member name. */
export interface TeamMember {
  name: string;
  gameId: string;
  photo: string | null;
  /** in-game name code (PlayerNameOverwrite): any letters, accents and spaces; empty = use `name` */
  codeName?: string;
}

export const MEMBER_SLOTS = 5;
/** Member names are plain in-game names: letters without accents, digits, dot, underscore, dash (VD: AT.MQUAN). */
export const MEMBER_NAME_RE = /^[A-Za-z0-9._-]*$/;
export const MEMBER_ID_RE = /^\d{0,20}$/;
/** Longest in-game name code. */
export const CODE_NAME_MAX = 30;
/** Name code: printable text without line breaks, quotes or backslashes (kept exactly as typed). */
export const CODE_NAME_RE = /^[^\u0000-\u001f"\\]*$/;
/** Stored photo object path inside the team-logos bucket. */
export const MEMBER_PATH_RE = /^[0-9a-f-]{36}\/m-[0-9a-f-]{36}\.(png|webp|jpeg)$/;
/** Same-origin URL that streams a member photo (works in the editor, OBS and PNG export). */
export const MEMBER_URL_RE = /^\/member-photo\/[0-9a-f-]{36}\/m-[0-9a-f-]{36}\.(png|webp|jpeg)$/;
export const memberPhotoUrl = (path: string) => `/member-photo/${path}`;

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** A member is the player with the same game ID; members without an ID fall back to the same name. */
export function memberMatches(m: TeamMember, p: { id?: string | undefined; name: string }) {
  // a player without an ID in the results can still be recognised by the same member name
  if (m.gameId && p.id) return p.id === m.gameId;
  const target = norm(p.name);
  return !!target && [m.name, m.codeName ?? ""].some((n) => norm(n) === target);
}

/** Name shown for a member on the board, BOOYAH and MVP: the name code they chose (same as in game), else the member name. */
export const memberDisplayName = (m: TeamMember) => (m.codeName ?? "").trim() || m.name.trim();

/** Photo of the uploaded member who is this player (any team), or null. */
export function findMemberPhoto(all: Record<string, TeamMember[]> | undefined, p: { id?: string | undefined; name: string }): string | null {
  for (const list of Object.values(all ?? {})) for (const m of list) if (m.photo && memberMatches(m, p)) return m.photo;
  return null;
}

/** Registered name code (or member name) of this player, matched like the photo, or null — shown instead of the in-game name. */
export function findMemberName(all: Record<string, TeamMember[]> | undefined, p: { id?: string | undefined; name: string }): string | null {
  for (const list of Object.values(all ?? {})) for (const m of list) { const shown = memberDisplayName(m); if (shown && memberMatches(m, p)) return shown; }
  return null;
}

export interface SquadPlayer { name: string; kills: number; damage: number; photo: string }

/**
 * The booyah team's squad poster: every player of the winning team who is an uploaded member with a
 * photo (same game ID, or same name when the result has no ID), up to 4, top killer first.
 * `others` are members of every registered team, used when the winning team's own list did not
 * match (IDs are unique, so a member is found even if the team name was typed differently).
 */
export function booyahSquad(
  members: TeamMember[] | undefined,
  players: { id?: string | undefined; name: string; kills: number; damage: number }[],
  others: TeamMember[] = [],
): SquadPlayer[] {
  const own = (members ?? []).filter((m) => m.photo);
  const rest = others.filter((m) => m.photo && m.gameId);
  const used = new Set<string>();
  const hits: SquadPlayer[] = [];
  for (const p of players) {
    const m = own.find((x) => memberMatches(x, p)) ?? (p.id ? rest.find((x) => x.gameId === p.id) : undefined);
    if (!m?.photo || used.has(m.photo)) continue;
    used.add(m.photo);
    hits.push({ name: (memberDisplayName(m) || p.name).slice(0, 40), kills: p.kills, damage: p.damage, photo: m.photo });
  }
  return hits.sort((a, b) => b.kills - a.kills || b.damage - a.damage).slice(0, 4);
}

/**
 * Champion squad with stand-ins: when at least one player of the top team has a photo, the other
 * players (top killers first, up to 4 people in total) come back as `extras` so the CHAMPION scene
 * shows them as faceless arms-crossed silhouettes. No photo at all → no extras (logo hero stays).
 */
export function championSquad(
  members: TeamMember[] | undefined,
  players: { id?: string | undefined; name: string; kills: number; damage: number }[],
  others: TeamMember[] = [],
): { squad: SquadPlayer[]; extras: { name: string; kills: number; damage: number }[] } {
  const squad = booyahSquad(members, players, others);
  if (!squad.length) return { squad, extras: [] };
  const own = (members ?? []).filter((m) => m.photo);
  const rest = others.filter((m) => m.photo && m.gameId);
  const shown = new Set(squad.map((p) => p.photo));
  const extras = [...players]
    .filter((p) => {
      const m = own.find((x) => memberMatches(x, p)) ?? (p.id ? rest.find((x) => x.gameId === p.id) : undefined);
      return !(m?.photo && shown.has(m.photo));
    })
    .sort((a, b) => b.kills - a.kills || b.damage - a.damage)
    .slice(0, Math.max(0, 4 - squad.length))
    .map((p) => ({ name: (findMemberName({ x: members ?? [] }, p) || p.name).slice(0, 40), kills: p.kills, damage: p.damage }));
  return { squad, extras };
}
