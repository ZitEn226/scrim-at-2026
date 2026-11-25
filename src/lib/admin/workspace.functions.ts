import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Json } from "@/integrations/supabase/types";
import { mergeWorkspace } from "./workspace-merge";

/** Shared admin work areas: every signed-in admin reads and writes the same row. */
export const WORKSPACE_KEYS = ["live-editor", "name-code"] as const;
export type WorkspaceKey = (typeof WORKSPACE_KEYS)[number];
/** biggest saved work area (logos travel as small data URLs) */
const MAX_BYTES = 6_000_000;

async function adminDb() {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const keySchema = z.object({ key: z.enum(WORKSPACE_KEYS) });

/** Cheap poll: only the revision number and who saved last. */
export const workspaceRevFn = createServerFn({ method: "POST" })
  .inputValidator(keySchema)
  .handler(async ({ data }) => {
    const db = await adminDb();
    const { data: row } = await db.from("admin_workspace").select("rev, updated_by, updated_at").eq("key", data.key).maybeSingle();
    return { rev: row?.rev ?? 0, by: row?.updated_by ?? "", at: row?.updated_at ?? null };
  });

export const loadWorkspaceFn = createServerFn({ method: "POST" })
  .inputValidator(keySchema)
  .handler(async ({ data }) => {
    const db = await adminDb();
    const { data: row, error } = await db.from("admin_workspace").select("rev, data, updated_by, updated_at").eq("key", data.key).maybeSingle();
    if (error) throw new Error("Không tải được dữ liệu chung của admin.");
    return { rev: row?.rev ?? 0, data: row?.data ?? null, by: row?.updated_by ?? "", at: row?.updated_at ?? null };
  });

/** Saves the whole work area; the newest save wins and bumps the revision. */
export const saveWorkspaceFn = createServerFn({ method: "POST" })
  .inputValidator(
    keySchema.extend({
      json: z.string().max(MAX_BYTES),
      baseJson: z.string().max(MAX_BYTES).optional(),
      by: z.string().trim().max(40),
    }),
  )
  .handler(async ({ data }) => {
    let parsed: Json;
    try {
      parsed = JSON.parse(data.json) as Json;
    } catch {
      throw new Error("Dữ liệu không hợp lệ.");
    }
    const db = await adminDb();
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: cur, error: readError } = await db.from("admin_workspace").select("rev, data").eq("key", data.key).maybeSingle();
      if (readError) throw new Error("Không đọc được phiên bản dữ liệu chung.");
      const merged = cur && data.baseJson ? mergeWorkspace(JSON.parse(data.baseJson), parsed, cur.data) as Json : parsed;
      const now = new Date().toISOString();
      if (!cur) {
        const { error } = await db.from("admin_workspace").insert({ key: data.key, data: parsed, rev: 1, updated_by: data.by, updated_at: now });
        if (!error) return { rev: 1, data: parsed };
        if (error.code !== "23505") throw new Error("Không lưu được dữ liệu chung.");
        continue;
      }
      const next = cur.rev + 1;
      const { data: done } = await db
        .from("admin_workspace")
        .update({ data: merged, rev: next, updated_by: data.by, updated_at: now })
        .eq("key", data.key)
        .eq("rev", cur.rev)
        .select("rev")
        .maybeSingle();
      if (done) return { rev: done.rev, data: merged };
    }
    throw new Error("Nhiều admin đang lưu cùng lúc, thử lại.");
  });
