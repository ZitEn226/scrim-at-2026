import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Json } from "@/integrations/supabase/types";
import { slotCodeSchema } from "@/lib/time-slots/time-slots";
import { MEMBER_PATH_RE, memberPhotoUrl } from "@/lib/live-match/members";

import { addDays, roomPlayerSchema, roomTeamSchema, vnDate, weekStart, weeklyRanking, type RoomResult } from "./honors";

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function admin() {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  return db();
}
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function parseRoom(row: { played_on: string; time_slot: string; teams: Json; players: Json }): RoomResult {
  const teams = z.array(roomTeamSchema).safeParse(row.teams);
  const players = z.array(roomPlayerSchema).safeParse(row.players);
  return { playedOn: row.played_on, slot: row.time_slot, teams: teams.success ? teams.data : [], players: players.success ? players.data : [] };
}

async function roomsOfWeek(start: string) {
  const client = await db();
  const { data, error } = await client.from("room_results").select("played_on, time_slot, teams, players").gte("played_on", start).lte("played_on", addDays(start, 6)).order("played_on").order("time_slot");
  if (error) throw new Error("Không tải được kết quả tuần.");
  return (data ?? []).map(parseRoom);
}

/** Admin: keep (or replace) the result of one finished room for the weekly honours board. */
export const saveRoomResultFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    playedOn: isoDate,
    slot: slotCodeSchema,
    matches: z.number().int().min(1).max(4),
    teams: z.array(roomTeamSchema).max(40),
    players: z.array(roomPlayerSchema).max(200),
  }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { error } = await client.from("room_results").upsert(
      { played_on: data.playedOn, time_slot: data.slot, matches: data.matches, teams: data.teams as unknown as Json, players: data.players as unknown as Json, updated_at: new Date().toISOString() },
      { onConflict: "played_on,time_slot" },
    );
    if (error) {
      console.error(error);
      throw new Error("Không lưu được kết quả phòng.");
    }
    return { ok: true };
  });

/** Admin: remove one room from the weekly board (e.g. a test room). */
export const deleteRoomResultFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ playedOn: isoDate, slot: slotCodeSchema }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { error } = await client.from("room_results").delete().eq("played_on", data.playedOn).eq("time_slot", data.slot);
    if (error) throw new Error("Không xoá được kết quả phòng.");
    return { ok: true };
  });

/** Admin: every room kept in a week. */
export const listRoomResultsFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ week: isoDate.optional() }))
  .handler(async ({ data }) => {
    await admin();
    const start = weekStart(data.week ?? vnDate());
    const rooms = await roomsOfWeek(start);
    return { start, end: addDays(start, 6), rooms: rooms.map((r) => ({ playedOn: r.playedOn, slot: r.slot, teams: r.teams.length, leader: [...r.teams].sort((a, b) => b.points - a.points)[0]?.name ?? "" })) };
  });

/**
 * Public weekly honours: top teams (points over every room) and top players (kills) of a week, with
 * the registered team logo and member photo when there is one. Shown on the registration page.
 */
export const getWeeklyHonorsFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ week: isoDate.optional() }))
  .handler(async ({ data }) => {
    const start = weekStart(data.week ?? vnDate());
    const rooms = await roomsOfWeek(start);
    const ranked = weeklyRanking(rooms);
    const teams = ranked.teams.slice(0, 10);
    const players = ranked.players.slice(0, 10);
    const client = await db();
    const logos: Record<string, string> = {};
    const photos: Record<string, string> = {};
    const { data: main } = await client.from("team_collections").select("id").eq("is_main", true).maybeSingle();
    if (main && (teams.length || players.length)) {
      const keys = [...new Set([...teams.map((t) => t.key), ...players.map((p) => p.teamKey)])].filter(Boolean);
      const { data: subs } = await client.from("team_submissions").select("team_key, logo_url, members, updated_at").eq("collection_id", main.id).order("updated_at", { ascending: false });
      const wanted = new Set(keys);
      const ids = new Set(players.map((p) => p.id).filter((x): x is string => !!x));
      const logoPaths: Record<string, string> = {};
      for (const s of subs ?? []) {
        if (wanted.has(s.team_key) && s.logo_url && !logoPaths[s.team_key]) logoPaths[s.team_key] = s.logo_url;
        if (Array.isArray(s.members)) for (const m of s.members as { gameId?: unknown; photo?: unknown }[]) {
          if (typeof m?.gameId === "string" && ids.has(m.gameId) && typeof m.photo === "string" && MEMBER_PATH_RE.test(m.photo) && !photos[m.gameId]) photos[m.gameId] = memberPhotoUrl(m.photo);
        }
      }
      const paths = Object.entries(logoPaths);
      if (paths.length) {
        const { data: signed } = await client.storage.from("team-logos").createSignedUrls(paths.map(([, p]) => p), 60 * 60 * 6);
        (signed ?? []).forEach((s, i) => { if (s.signedUrl) logos[paths[i]![0]] = s.signedUrl; });
      }
    }
    return {
      start,
      end: addDays(start, 6),
      rooms: rooms.length,
      teams: teams.map((t) => ({ ...t, logo: logos[t.key] ?? null })),
      players: players.map((p) => ({ name: p.name, team: p.team, kills: p.kills, damage: p.damage, assists: p.assists, rooms: p.rooms, photo: p.id ? (photos[p.id] ?? null) : null, logo: logos[p.teamKey] ?? null })),
    };
  });


