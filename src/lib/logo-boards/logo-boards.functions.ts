import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { boardRefusal, logoBoardInputSchema, logoEntryInputSchema, type LogoBoard, type LogoEntry } from "./logo-boards";

const BUCKET = "team-logos";
const SIGNED_FOR = 60 * 60 * 6;

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function admin() {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  return db();
}

function decodeImage(dataUrl: string) {
  const [header, encoded] = dataUrl.split(",");
  if (!header || !encoded) throw new Error("Logo không hợp lệ.");
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
  const webp = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const mime = png ? "image/png" : webp ? "image/webp" : jpeg ? "image/jpeg" : null;
  if (!mime || !header.includes(mime)) throw new Error("Logo phải là ảnh PNG, WebP hoặc JPG.");
  return { bytes, mime, ext: mime === "image/jpeg" ? "jpg" : mime.split("/")[1]! };
}

type BoardRow = { id: string; title: string; time_slot: string | null; seats: number; is_open: boolean };
const toBoard = (r: BoardRow, count: number): LogoBoard => ({ id: r.id, title: r.title, timeSlot: r.time_slot, seats: r.seats, isOpen: r.is_open, count });

async function boardsWithCounts(onlyOpen: boolean) {
  const client = await db();
  let q = client.from("logo_boards").select("id, title, time_slot, seats, is_open").order("sort_order").order("created_at");
  if (onlyOpen) q = q.eq("is_open", true);
  const { data, error } = await q;
  if (error) throw new Error("Không tải được danh sách bảng.");
  const ids = (data ?? []).map((b) => b.id);
  const { data: entries } = ids.length ? await client.from("logo_entries").select("board_id").in("board_id", ids) : { data: [] };
  return (data ?? []).map((b) => toBoard(b, (entries ?? []).filter((e) => e.board_id === b.id).length));
}

/** Public: boards that still take logos (players pick one before filling the form). */
export const listOpenLogoBoardsFn = createServerFn({ method: "GET" }).handler(async () => boardsWithCounts(true));

/** Public: a team sends its logo, name and 1–2 game IDs to one board. */
export const submitLogoEntryFn = createServerFn({ method: "POST" })
  .inputValidator(logoEntryInputSchema)
  .handler(async ({ data }) => {
    const client = await db();
    const { data: board, error } = await client.from("logo_boards").select("id, is_open, seats").eq("id", data.boardId).maybeSingle();
    if (error || !board) throw new Error("Không tìm thấy bảng này.");
    const { data: entries } = await client.from("logo_entries").select("team_name").eq("board_id", board.id);
    const refusal = boardRefusal(board, entries ?? [], data.teamName);
    if (refusal) throw new Error(refusal);
    const img = decodeImage(data.logo);
    const id = crypto.randomUUID();
    const path = `logo-boards/${board.id}/${id}.${img.ext}`;
    const { error: upError } = await client.storage.from(BUCKET).upload(path, img.bytes, { contentType: img.mime });
    if (upError) throw new Error("Không tải được logo lên.");
    const { error: insError } = await client.from("logo_entries").insert({ id, board_id: board.id, team_name: data.teamName, zalo_name: data.zaloName, game_ids: data.gameIds, logo_path: path });
    if (insError) {
      await client.storage.from(BUCKET).remove([path]);
      throw new Error("Không lưu được đăng ký.");
    }
    return { ok: true };
  });

/** Admin: every board with its entries (logos as short-lived links). */
export const listAdminLogoBoardsFn = createServerFn({ method: "GET" }).handler(async () => {
  const client = await admin();
  const boards = await boardsWithCounts(false);
  const { data: rows, error } = await client.from("logo_entries").select("id, board_id, team_name, zalo_name, game_ids, logo_path, created_at").order("created_at");
  if (error) throw new Error("Không tải được logo.");
  const paths = (rows ?? []).map((r) => r.logo_path).filter((p): p is string => !!p);
  const signed = paths.length ? (await client.storage.from(BUCKET).createSignedUrls(paths, SIGNED_FOR)).data ?? [] : [];
  const entries: Record<string, LogoEntry[]> = {};
  for (const r of rows ?? []) (entries[r.board_id] ??= []).push({ id: r.id, teamName: r.team_name, zaloName: r.zalo_name, gameIds: r.game_ids, logo: signed.find((s) => s.path === r.logo_path)?.signedUrl ?? null, createdAt: r.created_at });
  return boards.map((b) => ({ ...b, entries: entries[b.id] ?? [] }));
});

export const createLogoBoardFn = createServerFn({ method: "POST" }).inputValidator(logoBoardInputSchema).handler(async ({ data }) => {
  const client = await admin();
  if (data.timeSlot) { const { assertSlot } = await import("@/lib/time-slots/time-slots.functions"); await assertSlot(data.timeSlot); }
  const { count } = await client.from("logo_boards").select("id", { count: "exact", head: true });
  const { error } = await client.from("logo_boards").insert({ title: data.title, time_slot: data.timeSlot, seats: data.seats, is_open: data.isOpen, sort_order: count ?? 0 });
  if (error) throw new Error("Không tạo được bảng.");
  return { ok: true };
});

export const updateLogoBoardFn = createServerFn({ method: "POST" }).inputValidator(logoBoardInputSchema.extend({ id: z.string().uuid() })).handler(async ({ data }) => {
  const client = await admin();
  const { error } = await client.from("logo_boards").update({ title: data.title, time_slot: data.timeSlot, seats: data.seats, is_open: data.isOpen, updated_at: new Date().toISOString() }).eq("id", data.id);
  if (error) throw new Error("Không lưu được bảng.");
  return { ok: true };
});

export const deleteLogoBoardFn = createServerFn({ method: "POST" }).inputValidator(z.object({ id: z.string().uuid() })).handler(async ({ data }) => {
  const client = await admin();
  const { data: rows } = await client.from("logo_entries").select("logo_path").eq("board_id", data.id);
  const paths = (rows ?? []).map((r) => r.logo_path).filter((p): p is string => !!p);
  if (paths.length) await client.storage.from(BUCKET).remove(paths);
  const { error } = await client.from("logo_boards").delete().eq("id", data.id);
  if (error) throw new Error("Không xoá được bảng.");
  return { ok: true };
});

export const deleteLogoEntryFn = createServerFn({ method: "POST" }).inputValidator(z.object({ id: z.string().uuid() })).handler(async ({ data }) => {
  const client = await admin();
  const { data: row } = await client.from("logo_entries").select("logo_path").eq("id", data.id).maybeSingle();
  if (row?.logo_path) await client.storage.from(BUCKET).remove([row.logo_path]);
  const { error } = await client.from("logo_entries").delete().eq("id", data.id);
  if (error) throw new Error("Không xoá được team.");
  return { ok: true };
});
