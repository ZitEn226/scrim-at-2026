import { z } from "zod";

/** One finished room (date + time slot) as kept for the weekly honours board. */
export const roomTeamSchema = z.object({ key: z.string().max(80), name: z.string().max(80), points: z.number().int(), kills: z.number().int(), booyah: z.number().int() });
export const roomPlayerSchema = z.object({ name: z.string().max(80), team: z.string().max(80), teamKey: z.string().max(80), id: z.string().max(24).optional(), kills: z.number().int(), damage: z.number().int(), assists: z.number().int() });
export type RoomTeam = z.infer<typeof roomTeamSchema>;
export type RoomPlayer = z.infer<typeof roomPlayerSchema>;
export interface RoomResult { playedOn: string; slot: string; teams: RoomTeam[]; players: RoomPlayer[] }

/** Vietnam calendar date (YYYY-MM-DD) of a moment; the custom rooms run on Vietnam time. */
export function vnDate(at: Date = new Date()): string {
  return new Date(at.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

/** Monday (YYYY-MM-DD) of the week a Vietnam date belongs to. */
export function weekStart(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "dd / mm / yyyy" (board date) → "yyyy-mm-dd", or null. */
export function parseBoardDate(text: string): string | null {
  const m = text.match(/(\d{1,2})\D+(\d{1,2})\D+(\d{4})/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) ? null : iso;
}

/** Gold-board points per room: 1 per Booyah, plus 5 / 3 / 1 for finishing 1st / 2nd / 3rd on that room's total. */
export const GOLD_POINTS = { booyah: 1, place: [5, 3, 1] } as const;
/** `points` = gold-board points; `roomPoints` = in-game points summed (only breaks ties). */
export interface HonorTeam { key: string; name: string; points: number; roomPoints: number; kills: number; booyah: number; rooms: number; wins: number; podiums: [number, number, number] }
export interface HonorPlayer { key: string; name: string; team: string; teamKey: string; id?: string | undefined; kills: number; damage: number; assists: number; rooms: number }

/**
 * Week ranking: teams by total points over every room they played (booyah, then kills break ties),
 * "wins" = rooms finished top 1; players by total kills (damage breaks ties).
 */
export function weeklyRanking(rooms: RoomResult[]) {
  const teams = new Map<string, HonorTeam>();
  const players = new Map<string, HonorPlayer>();
  for (const room of rooms) {
    const order = [...room.teams].filter((t) => t.key).sort((a, b) => b.points - a.points || b.booyah - a.booyah || b.kills - a.kills);
    order.forEach((t, place) => {
      const cur = teams.get(t.key) ?? { key: t.key, name: t.name, points: 0, roomPoints: 0, kills: 0, booyah: 0, rooms: 0, wins: 0, podiums: [0, 0, 0] as [number, number, number] };
      cur.points += t.booyah * GOLD_POINTS.booyah + (GOLD_POINTS.place[place] ?? 0);
      cur.roomPoints += t.points;
      cur.kills += t.kills;
      cur.booyah += t.booyah;
      cur.rooms += 1;
      if (place === 0 || place === 1 || place === 2) cur.podiums[place] += 1;
      if (place === 0) cur.wins += 1;
      cur.name = t.name || cur.name;
      teams.set(t.key, cur);
    });
    for (const p of room.players) {
      const key = p.id || p.name.trim().toUpperCase();
      if (!key) continue;
      const cur = players.get(key) ?? { key, name: p.name, team: p.team, teamKey: p.teamKey, id: p.id, kills: 0, damage: 0, assists: 0, rooms: 0 };
      cur.kills += p.kills;
      cur.damage += p.damage;
      cur.assists += p.assists;
      cur.rooms += 1;
      cur.name = p.name || cur.name;
      cur.team = p.team || cur.team;
      players.set(key, cur);
    }
  }
  return {
    teams: [...teams.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || b.booyah - a.booyah || b.roomPoints - a.roomPoints || b.kills - a.kills),
    players: [...players.values()].sort((a, b) => b.kills - a.kills || b.damage - a.damage),
  };
}
