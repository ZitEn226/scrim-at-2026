import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  boardRefusal,
  logoBoardInputSchema,
  logoEntryInputSchema,
  type LogoBoard,
  type LogoEntry,
} from "./logo-boards";

const BUCKET = "team-logos";
import { loadTimeSlots } from "@/lib/time-slots/time-slots.functions";
import { registrationClosed, registrationIsOpen } from "@/lib/registration/deadline";
import { vnDate } from "@/lib/honors/honors";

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
  const webp =
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const mime = png ? "image/png" : webp ? "image/webp" : jpeg ? "image/jpeg" : null;
  if (!mime || !header.includes(mime)) throw new Error("Logo phải là ảnh PNG, WebP hoặc JPG.");
  return { bytes, mime, ext: mime === "image/jpeg" ? "jpg" : mime.split("/")[1]! };
}

type BoardRow = {
  id: string;
  title: string;
  time_slot: string | null;
  seats: number;
  is_open: boolean;
  kind: string;
  board_no: number;
  play_date: string;
  registration_override: boolean;
};
const toBoard = (r: BoardRow, count: number): LogoBoard => ({
  id: r.id,
  title: r.title,
  timeSlot: r.time_slot,
  seats: r.seats,
  isOpen: r.is_open,
  count,
  kind: r.kind === "giai" ? "giai" : "thuong",
  boardNo: r.board_no,
  playDate: r.play_date,
  registrationOverride: r.registration_override,
});

async function boardsWithCounts(onlyOpen: boolean, kind?: "giai" | "thuong") {
  const client = await db();
  await (await import("@/lib/registration/daily-boards.server")).ensureDailyBoards(client);
  let q = client
    .from("logo_boards")
    .select("id, title, time_slot, seats, is_open, kind, board_no, play_date, registration_override")
    .eq("bot_deleted", false)
    .order("sort_order")
    .order("created_at");
  if (onlyOpen) q = q.eq("is_open", true).eq("play_date", vnDate());
  if (kind) q = q.eq("kind", kind);
  const { data, error } = await q;
  if (error) throw new Error("Không tải được danh sách bảng.");
  const ids = (data ?? []).map((b) => b.id);
  const { data: entries } = ids.length
    ? await client.from("logo_entries").select("board_id").in("board_id", ids)
    : { data: [] };
  const { data: teams } = ids.length
    ? await client.from("registration_teams").select("board_id").in("board_id", ids)
    : { data: [] };
  const slots = await loadTimeSlots();
  return (data ?? [])
    .map((b) =>
      toBoard(
        { ...b, is_open: registrationIsOpen(b, slots) },
        b.kind === "giai"
          ? (teams ?? []).filter((e) => e.board_id === b.id).length
          : (entries ?? []).filter((e) => e.board_id === b.id).length,
      ),
    )
    .filter((b) => !onlyOpen || b.isOpen);
}

/** Public: boards that still take logos (players pick one before filling the form). */
export const listOpenLogoBoardsFn = createServerFn({ method: "GET" }).handler(async () =>
  boardsWithCounts(true, "thuong"),
);
export const listTournamentBoardsFn = createServerFn({ method: "GET" }).handler(async () =>
  boardsWithCounts(true, "giai"),
);

/** Public: a team sends its logo, name and 1–2 game IDs to one board. */
export const submitLogoEntryFn = createServerFn({ method: "POST" })
  .inputValidator(logoEntryInputSchema)
  .handler(async ({ data }) => {
    const client = await db();
    const { data: board, error } = await client
      .from("logo_boards")
      .select("id, is_open, seats, time_slot, play_date, kind, registration_override")
      .eq("bot_deleted", false)
      .eq("id", data.boardId)
      .maybeSingle();
    if (error || !board || board.kind !== "thuong") throw new Error("Không tìm thấy bảng này.");
    const { data: entries } = await client
      .from("logo_entries")
      .select("team_name")
      .eq("board_id", board.id);
    const refusal = boardRefusal(
      {
        ...board,
        is_open: registrationIsOpen(board, await loadTimeSlots()),
      },
      entries ?? [],
      data.teamName,
    );
    if (refusal) throw new Error(refusal);
    const img = decodeImage(data.logo);
    const id = crypto.randomUUID();
    const { randomTeamKey, hashTeamKey } = await import("@/lib/live-match/team-sharing");
    const editKey = randomTeamKey();
    const path = `logo-boards/${board.id}/${id}.${img.ext}`;
    const { error: upError } = await client.storage
      .from(BUCKET)
      .upload(path, img.bytes, { contentType: img.mime });
    if (upError) throw new Error("Không tải được logo lên.");
    const { error: insError } = await client
      .from("logo_entries")
      .insert({
        id,
        board_id: board.id,
        team_name: data.teamName,
        zalo_name: data.zaloName,
        game_ids: data.gameIds,
        logo_path: path,
        code_names: data.codeNames,
        edit_token_hash: await hashTeamKey(editKey),
      });
    if (insError) {
      await client.storage.from(BUCKET).remove([path]);
      throw new Error(insError.message);
    }
    return { ok: true, id, key: editKey, boardId: board.id };
  });

const logoAccess = z.object({ id: z.string().uuid(), key: z.string().min(24).max(100) });
async function ownLogoEntry(access: z.infer<typeof logoAccess>) {
  const client = await db();
  const { hashTeamKey } = await import("@/lib/live-match/team-sharing");
  const hash = await hashTeamKey(access.key);
  const { data: row, error } = await client.from("logo_entries").select("*").eq("id", access.id).eq("edit_token_hash", hash).maybeSingle();
  if (error || !row) throw new Error("Không tìm thấy đăng ký của bạn trên thiết bị này.");
  return { client, row, hash };
}
export const getOwnLogoEntryFn = createServerFn({ method: "POST" }).inputValidator(logoAccess).handler(async ({ data }) => {
  const { client, row } = await ownLogoEntry(data);
  const { data: board } = await client.from("logo_boards").select("title,play_date,time_slot,bot_deleted").eq("id", row.board_id).single();
  if (!board || board.bot_deleted) throw new Error("Bảng đã được xoá.");
  const logo = row.logo_path ? (await client.storage.from(BUCKET).createSignedUrl(row.logo_path, SIGNED_FOR)).data?.signedUrl : null;
  return { boardId: row.board_id, title: board.title, playDate: board.play_date, timeSlot: board.time_slot, teamName: row.team_name, logo: logo ?? null };
});
export const moveOwnLogoEntryFn = createServerFn({ method: "POST" }).inputValidator(logoAccess.extend({ boardId: z.string().uuid() })).handler(async ({ data }) => {
  const { client, hash } = await ownLogoEntry(data);
  const { error } = await client.rpc("move_logo_entry", { p_id: data.id, p_hash: hash, p_board: data.boardId });
  if (error) throw new Error(error.message);
  return { ok: true };
});
export const deleteOwnLogoEntryFn = createServerFn({ method: "POST" }).inputValidator(logoAccess).handler(async ({ data }) => {
  const { client, row, hash } = await ownLogoEntry(data);
  const { error } = await client.from("logo_entries").delete().eq("id", row.id).eq("edit_token_hash", hash);
  if (error) throw new Error(error.message);
  if (row.logo_path) await client.storage.from(BUCKET).remove([row.logo_path]);
  return { ok: true };
});

/** Admin: every board with its entries (logos as short-lived links). */
export const listAdminLogoBoardsFn = createServerFn({ method: "GET" }).handler(async () => {
  const client = await admin();
  const boards = await boardsWithCounts(false);
  const { data: rows, error } = await client
    .from("logo_entries")
    .select("id, board_id, team_name, zalo_name, game_ids, logo_path, created_at")
    .order("created_at");
  if (error) throw new Error("Không tải được logo.");
  const paths = (rows ?? []).map((r) => r.logo_path).filter((p): p is string => !!p);
  const signed = paths.length
    ? ((await client.storage.from(BUCKET).createSignedUrls(paths, SIGNED_FOR)).data ?? [])
    : [];
  const entries: Record<string, LogoEntry[]> = {};
  for (const r of rows ?? [])
    (entries[r.board_id] ??= []).push({
      id: r.id,
      teamName: r.team_name,
      zaloName: r.zalo_name,
      gameIds: r.game_ids,
      logo: signed.find((s) => s.path === r.logo_path)?.signedUrl ?? null,
      createdAt: r.created_at,
    });
  const { data: joins } = await client
    .from("registration_teams")
    .select("board_id,team_id,created_at")
    .order("created_at")
    .order("team_id");
  const teamIds = [...new Set((joins ?? []).map((j) => j.team_id))];
  const { data: teams } = teamIds.length
    ? await client
        .from("team_submissions")
        .select("id,game_name,display_name,logo_hd_path,logo_url,members")
        .in("id", teamIds)
    : { data: [] };
  for (const j of joins ?? []) {
    const t = teams?.find((t) => t.id === j.team_id);
    if (!t) continue;
    const path = t.logo_hd_path || t.logo_url;
    const logo = path
      ? ((await client.storage.from(BUCKET).createSignedUrl(path, SIGNED_FOR)).data?.signedUrl ??
        null)
      : null;
    const gameIds = Array.isArray(t.members)
      ? t.members.flatMap((m) =>
          m && typeof m === "object" && !Array.isArray(m) && typeof m["gameId"] === "string"
            ? [m["gameId"]]
            : [],
        )
      : [];
    (entries[j.board_id] ??= []).push({
      id: `${j.board_id}:${t.id}`,
      teamName: t.display_name || t.game_name,
      gameName: t.game_name,
      zaloName: "",
      gameIds,
      logo,
      createdAt: j.created_at,
    });
  }
  return boards.map((b) => ({ ...b, entries: entries[b.id] ?? [] }));
});

export const createLogoBoardFn = createServerFn({ method: "POST" })
  .inputValidator(logoBoardInputSchema)
  .handler(async ({ data }) => {
    const client = await admin();
    if (data.timeSlot) {
      const { assertSlot } = await import("@/lib/time-slots/time-slots.functions");
      await assertSlot(data.timeSlot);
    }
    const { count } = await client.from("logo_boards").select("id", { count: "exact", head: true });
    let numbersQuery = client.from("logo_boards").select("board_no").eq("kind", data.kind).eq("play_date", data.playDate);
    numbersQuery = data.timeSlot ? numbersQuery.eq("time_slot", data.timeSlot) : numbersQuery.is("time_slot", null);
    const { data: numbers, error: numbersError } = await numbersQuery;
    if (numbersError) throw new Error("Không chọn được số bảng mới.");
    const { nextBoardNumber } = await import("@/lib/registration/daily-boards");
    const boardNo = Math.max(data.boardNo, nextBoardNumber(numbers ?? []));
    const title = data.title.replace(/Bảng\s+\d+\s*$/i, `Bảng ${boardNo}`);
    const registrationOverride = data.isOpen && registrationClosed(data.playDate, data.timeSlot, await loadTimeSlots());
    const { error } = await client
      .from("logo_boards")
      .insert({
        title,
        time_slot: data.timeSlot,
        seats: data.seats,
        is_open: data.isOpen,
        registration_override: registrationOverride,
        sort_order: count ?? 0,
        kind: data.kind,
        board_no: boardNo,
        play_date: data.playDate,
      });
    if (error)
      throw new Error(
        error.code === "23505"
          ? "Loại phòng, ngày, khung giờ và số bảng này đã có. Chọn số bảng khác."
          : "Không tạo được bảng.",
      );
    return { ok: true, boardNo, title };
  });

export const updateLogoBoardFn = createServerFn({ method: "POST" })
  .inputValidator(logoBoardInputSchema.extend({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const client = await admin();
    const registrationOverride = data.isOpen && registrationClosed(data.playDate, data.timeSlot, await loadTimeSlots());
    const { error } = await client
      .from("logo_boards")
      .update({
        title: data.title,
        time_slot: data.timeSlot,
        seats: data.seats,
        is_open: data.isOpen,
        registration_override: registrationOverride,
        kind: data.kind,
        board_no: data.boardNo,
        play_date: data.playDate,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    if (error) throw new Error("Không lưu được bảng.");
    return { ok: true };
  });

export const deleteLogoBoardFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { data: rows } = await client
      .from("logo_entries")
      .select("logo_path")
      .eq("board_id", data.id);
    const paths = (rows ?? []).map((r) => r.logo_path).filter((p): p is string => !!p);
    const { error } = await client.from("logo_boards").delete().eq("id", data.id);
    if (error) throw new Error("Không xoá được bảng.");
    if (paths.length) await client.storage.from(BUCKET).remove(paths);
    return { ok: true };
  });

export const deleteLogoEntryFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { data: row } = await client
      .from("logo_entries")
      .select("logo_path")
      .eq("id", data.id)
      .maybeSingle();
    const { error } = await client.from("logo_entries").delete().eq("id", data.id);
    if (error) throw new Error("Không xoá được team.");
    if (row?.logo_path) await client.storage.from(BUCKET).remove([row.logo_path]);
    return { ok: true };
  });

export const removeTournamentEntryFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ boardId: z.string().uuid(), teamId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { data: board } = await client
      .from("logo_boards")
      .select("play_date,time_slot,registration_override")
      .eq("id", data.boardId)
      .single();
    if (!board || (!board.registration_override && registrationClosed(board.play_date, board.time_slot, await loadTimeSlots())))
      throw new Error("Bảng đã chốt trước giờ bắn 5 phút.");
    const { error } = await client
      .from("registration_teams")
      .delete()
      .eq("board_id", data.boardId)
      .eq("team_id", data.teamId);
    if (error) throw new Error("Không bỏ được đội khỏi bảng.");
    return { ok: true };
  });

export const boardNameCodeFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ boardId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { data: board } = await client
      .from("logo_boards")
      .select("id,kind,seats")
      .eq("id", data.boardId)
      .single();
    if (!board) throw new Error("Không thấy bảng.");
    const { boardRoster } = await import("@/lib/registration/archives.server");
    const { buildNameCodeFile, nameCodeJson } = await import("@/lib/name-code/name-code");
    return nameCodeJson(
      buildNameCodeFile(await boardRoster(client, board), {
        region: "SCRIM AT",
        regionColor: "#FFFFFF",
        seats: board.seats,
      }),
    );
  });
