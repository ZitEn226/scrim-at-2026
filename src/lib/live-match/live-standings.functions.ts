import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Json } from "@/integrations/supabase/types";

import { SHOW_SCENES, commandScene, showSceneOf } from "@/lib/live/show-director";
import { WAIT_VIDEO_BUCKET, WAIT_VIDEO_EXTS, WAIT_VIDEO_MAX_MB, parseWaitVideos, serializeWaitVideos, uploadedVideoPath, waitVideoLink } from "@/lib/live/wait-video";

import { boardViewSchema, type BoardView } from "./board";

/** Scenes the editor can ask OBS to replay from. */
export const REPLAY_SCENES = ["booyah", "mvp", "match", "total", "mvpRace", "mvpTotal", "recap", "champion"] as const;
export type ReplayScene = (typeof REPLAY_SCENES)[number];
const replaySceneOf = (v: string | null | undefined): ReplayScene | null =>
  (REPLAY_SCENES as readonly string[]).includes(v ?? "") ? (v as ReplayScene) : null;

async function sha256(value: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function randomKey() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
type Admin = Awaited<ReturnType<typeof admin>>;

/** "ok" when `editKey` owns board `id` */
async function checkEditKey(db: Admin, id: string, editKey: string): Promise<"ok" | "forbidden" | "error"> {
  const { data: row, error } = await db.from("live_standings").select("edit_key_hash").eq("id", id).maybeSingle();
  if (error) {
    console.error(error);
    return "error";
  }
  return row && row.edit_key_hash === (await sha256(editKey)) ? "ok" : "forbidden";
}

/** Removes this board's uploaded videos that are no longer in its playlist. */
async function pruneWaitVideos(db: Admin, id: string, keep: Set<string>) {
  const { data: files } = await db.storage.from(WAIT_VIDEO_BUCKET).list(id, { limit: 100 });
  const old = (files ?? []).map((f) => `${id}/${f.name}`).filter((p) => !keep.has(p));
  if (old.length) await db.storage.from(WAIT_VIDEO_BUCKET).remove(old);
}

/**
 * Gives the editor a one-time upload slot for a waiting-screen video, so the browser sends the
 * file straight to storage (too large to pass through a server function).
 */
export const createWaitVideoUploadFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      editKey: z.string().min(16).max(128),
      ext: z.enum(WAIT_VIDEO_EXTS),
      size: z.number().int().positive().max(WAIT_VIDEO_MAX_MB * 1024 * 1024),
    }),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const check = await checkEditKey(db, data.id, data.editKey);
    if (check !== "ok") return { ok: false as const, reason: check };
    const path = `${data.id}/${randomKey()}.${data.ext}`;
    const { data: slot, error } = await db.storage.from(WAIT_VIDEO_BUCKET).createSignedUploadUrl(path);
    if (error || !slot) {
      console.error(error);
      return { ok: false as const, reason: "error" as const };
    }
    return { ok: true as const, uploadUrl: slot.signedUrl, link: waitVideoLink(path) };
  });

/** Creates a live standings board for OBS; the edit key proves ownership on later updates. */
export const createLiveStandingsFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ data: boardViewSchema }))
  .handler(async ({ data }) => {
    const editKey = randomKey();
    const db = await admin();
    const { data: row, error } = await db
      .from("live_standings")
      .insert({ edit_key_hash: await sha256(editKey), data: data.data as unknown as Json })
      .select("id")
      .single();
    if (error || !row) {
      console.error(error);
      throw new Error("Không tạo được link OBS, vui lòng thử lại.");
    }
    return { id: row.id, editKey };
  });

export const updateLiveStandingsFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      editKey: z.string().min(16).max(128),
      data: boardViewSchema.optional(),
      replay: z.boolean().optional(),
      /** replay only from this scene on (e.g. the CHAMPION ending); omitted = the whole show */
      replayScene: z.enum(REPLAY_SCENES).optional(),
      /** waiting screen: start a countdown of this many seconds from now (server clock); 0 stops it */
      countdown: z.number().int().min(0).max(3600).optional(),
      /** play the map intro of this match (1-4) on the intro OBS link */
      intro: z.number().int().min(1).max(4).optional(),
      /** waiting-screen playlist (`serializeWaitVideos`: uploads / YouTube / video links, one per line; "" = see-through box) */
      waitVideo: z.string().max(12000).optional(),
      /** switch the all-in-one OBS link to this scene (replay → board and intro → intro switch it too) */
      show: z.enum(SHOW_SCENES).optional(),
      /** all-in-one link: play the next match's intro by itself when the waiting screen reaches 0 */
      autoIntro: z.boolean().optional(),
      /** all-in-one link: after the board show, go on by itself to the waiting screen → intro → game */
      chain: z.boolean().optional(),
      /** MATCH ID of the game being played, for the in-game live standings panel ("" = none) */
      liveMatchId: z.string().regex(/^\d{0,25}$/).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const check = await checkEditKey(db, data.id, data.editKey);
    if (check !== "ok") return { ok: false as const, reason: check };
    if (data.liveMatchId !== undefined) {
      // no updated_at bump: the board itself did not change
      const { error } = await db.from("live_standings").update({ live_match_id: data.liveMatchId || null }).eq("id", data.id);
      if (error) return { ok: false as const, reason: "error" as const };
      if (Object.keys(data).every((k) => k === "id" || k === "editKey" || k === "liveMatchId")) return { ok: true as const, updatedAt: null };
    }
    const now = new Date().toISOString();
    const patch: {
      updated_at: string;
      data?: Json;
      replay_at?: string;
      replay_scene?: string | null;
      countdown_ends_at?: string | null;
      intro_at?: string;
      intro_match?: number;
      wait_video?: string;
      show_scene?: string;
      show_at?: string;
      auto_intro?: boolean;
      show_chain?: boolean;
    } = { updated_at: now };
    const scene = commandScene(data);
    if (scene) {
      patch.show_scene = scene;
      patch.show_at = now;
    }
    if (data.autoIntro !== undefined) patch.auto_intro = data.autoIntro;
    // any scene command decides whether the chain runs: only "phát trọn bộ" turns it on
    if (data.chain !== undefined) patch.show_chain = data.chain;
    else if (scene) patch.show_chain = false;
    if (data.countdown !== undefined) patch.countdown_ends_at = data.countdown > 0 ? new Date(Date.now() + data.countdown * 1000).toISOString() : null;
    if (data.intro !== undefined) {
      patch.intro_at = now;
      patch.intro_match = data.intro;
    }
    if (data.waitVideo !== undefined) patch.wait_video = serializeWaitVideos(parseWaitVideos(data.waitVideo));
    if (data.data) patch.data = data.data as unknown as Json;
    if (data.replay) {
      patch.replay_at = now;
      patch.replay_scene = data.replayScene ?? null;
    }
    const { error: upErr } = await db.from("live_standings").update(patch).eq("id", data.id);
    if (upErr) {
      console.error(upErr);
      return { ok: false as const, reason: "error" as const };
    }
    if (data.waitVideo !== undefined) {
      const keep = new Set(
        parseWaitVideos(patch.wait_video ?? "")
          .map((v) => uploadedVideoPath(v.url))
          .filter((p): p is string => p !== null),
      );
      await pruneWaitVideos(db, data.id, keep).catch((e) => console.error(e));
    }
    return { ok: true as const, updatedAt: now };
  });

/** Polled by the OBS overlay; returns the board only when its version changed. */
export const getLiveStandingsFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), since: z.string().max(64).nullable().optional() }))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: meta, error } = await db
      .from("live_standings")
      .select("updated_at, replay_at, replay_scene, countdown_ends_at, intro_at, intro_match, wait_video, show_scene, show_at, auto_intro, show_chain, live_match_id")
      .eq("id", data.id)
      .maybeSingle();
    if (error) {
      console.error(error);
      return { found: false as const };
    }
    if (!meta) return { found: false as const };
    const version = meta.updated_at;
    const extra = {
      replayAt: meta.replay_at,
      replayScene: replaySceneOf(meta.replay_scene),
      /** server clock, so OBS on another PC with a wrong clock still counts down correctly */
      now: new Date().toISOString(),
      countdownEndsAt: meta.countdown_ends_at,
      introAt: meta.intro_at,
      introMatch: meta.intro_match,
      waitVideo: meta.wait_video ?? "",
      showScene: showSceneOf(meta.show_scene),
      showAt: meta.show_at,
      autoIntro: meta.auto_intro ?? true,
      showChain: meta.show_chain ?? false,
      liveMatchId: meta.live_match_id ?? "",
    };
    if (data.since && data.since === version) return { found: true as const, version, ...extra, data: null };
    const { data: full } = await db.from("live_standings").select("data").eq("id", data.id).maybeSingle();
    const parsed = boardViewSchema.safeParse(full?.data);
    return {
      found: true as const,
      version,
      ...extra,
      data: parsed.success ? (parsed.data as BoardView) : null,
    };
  });

/** 0.1 s per-instance cache + one shared in-flight request keep OBS polling inexpensive. */
const tallyCache = new Map<string, { at: number; value: LiveTally }>();
const tallyPending = new Map<string, Promise<LiveTally>>();
export type LiveTally =
  | { matchId: null }
  | { matchId: string; ready: true; teams: { name: string; kills: number; points: number; eliminated: boolean }[] }
  | { matchId: string; ready: false; message: string };

/**
 * Public (OBS link): the match being played on this board, read from matchstats with the MATCH ID
 * the editor entered. Matchstats only publishes a match once it is recorded, so until then
 * `ready` is false and the panel shows the totals of the earlier matches. Once a recorded result
 * arrives, every non-Booyah team is eliminated; the last surviving team is the Booyah team.
 */
export const getLiveTallyFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }): Promise<LiveTally> => {
    const db = await admin();
    const { data: row } = await db.from("live_standings").select("live_match_id").eq("id", data.id).maybeSingle();
    const matchId = row?.live_match_id ?? null;
    if (!matchId) return { matchId: null };
    const hit = tallyCache.get(matchId);
    if (hit && Date.now() - hit.at < 100) return hit.value;
    const pending = tallyPending.get(matchId);
    if (pending) return pending;
    const request = (async (): Promise<LiveTally> => {
      const { fetchMatch } = await import("./matchstats.server");
      let value: LiveTally;
      try {
        const m = await fetchMatch(matchId);
        value = { matchId, ready: true, teams: m.teams.map((t) => ({ name: t.name, kills: t.kills, points: t.points, eliminated: t.booyah === 0 })) };
      } catch (e) {
        value = { matchId, ready: false, message: e instanceof Error ? e.message : "Chưa có dữ liệu." };
      }
      tallyCache.set(matchId, { at: Date.now(), value });
      if (tallyCache.size > 50) tallyCache.delete(tallyCache.keys().next().value!);
      return value;
    })().finally(() => tallyPending.delete(matchId));
    tallyPending.set(matchId, request);
    return request;
  });
