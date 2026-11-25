import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Json } from "@/integrations/supabase/types";

import { liveDataSchema, type LiveData } from "./schema";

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

/** Creates a live board for the OBS overlay; the edit key proves ownership on later updates. */
export const createLiveBoardFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ data: liveDataSchema }))
  .handler(async ({ data }) => {
    const editKey = randomKey();
    const db = await admin();
    const { data: row, error } = await db
      .from("live_boards")
      .insert({ edit_key_hash: await sha256(editKey), data: data.data as unknown as Json })
      .select("id")
      .single();
    if (error || !row) {
      console.error(error);
      throw new Error("Không tạo được link OBS, vui lòng thử lại.");
    }
    return { id: row.id, editKey };
  });

export const updateLiveBoardFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      editKey: z.string().min(16).max(128),
      data: liveDataSchema.optional(),
      replay: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: row, error } = await db.from("live_boards").select("edit_key_hash").eq("id", data.id).maybeSingle();
    if (error) {
      console.error(error);
      return { ok: false as const, reason: "error" as const };
    }
    if (!row || row.edit_key_hash !== (await sha256(data.editKey))) return { ok: false as const, reason: "forbidden" as const };
    const now = new Date().toISOString();
    const patch: { updated_at: string; data?: Json; replay_at?: string } = { updated_at: now };
    if (data.data) patch.data = data.data as unknown as Json;
    if (data.replay) patch.replay_at = now;
    const { error: upErr } = await db.from("live_boards").update(patch).eq("id", data.id);
    if (upErr) {
      console.error(upErr);
      return { ok: false as const, reason: "error" as const };
    }
    return { ok: true as const, updatedAt: now };
  });

/**
 * Read used by the OBS overlay. Polled every few seconds: when `since` matches the
 * stored version only the version stamps are returned, not the (large) board data.
 */
export const getLiveBoardFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), since: z.string().max(64).nullable().optional() }))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: meta, error } = await db
      .from("live_boards")
      .select("updated_at, replay_at")
      .eq("id", data.id)
      .maybeSingle();
    if (error) {
      console.error(error);
      return { found: false as const };
    }
    if (!meta) return { found: false as const };
    const version = meta.updated_at;
    if (data.since && data.since === version) {
      return { found: true as const, version, replayAt: meta.replay_at, data: null };
    }
    const { data: full } = await db.from("live_boards").select("data").eq("id", data.id).maybeSingle();
    const parsed = liveDataSchema.safeParse(full?.data);
    return {
      found: true as const,
      version,
      replayAt: meta.replay_at,
      data: parsed.success ? (parsed.data as LiveData) : null,
    };
  });
