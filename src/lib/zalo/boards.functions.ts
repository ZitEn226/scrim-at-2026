import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Json } from "@/integrations/supabase/types";

import { BOARD_KINDS, normalizeSlot, ZALO_GROUP_LINK } from "./boards";

/** Admin-only: every function checks the admin session, then uses the service-role client. */
async function admin() {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  const bot = await import("./bot.server");
  return { client: await bot.db(), bot };
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const kind = z.enum(BOARD_KINDS);
const templateSchema = z.object({
  price: z.number().int().min(1).max(999),
  title: z.string().trim().min(1).max(120),
  fee: z.string().max(40),
  prizes: z.tuple([z.string().max(20), z.string().max(20), z.string().max(20)]),
  caster: z.string().max(60),
  extra: z.string().max(120),
  seats: z.number().int().min(1).max(30),
  slots: z.string().trim().max(200).default(""),
});
const zaloLink = z.string().trim().max(200).refine((v) => !v || ZALO_GROUP_LINK.test(v), "Link box phải có dạng https://zalo.me/g/…");

/** Boards of one day with their teams, room templates, the boxes the bot is in and member IDs. */
export const getBoardsPanelFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ date }))
  .handler(async ({ data }) => {
    const { client, bot } = await admin();
    const settings = await bot.getSettings(client);
    const { parseTemplates } = await import("./boards");
    const { data: boards } = await client.from("match_boards").select("*").eq("play_date", data.date);
    const ids = (boards ?? []).map((b) => b.id);
    const { data: entries } = ids.length ? await client.from("match_board_entries").select("id, board_id, seat, team_name, zalo_uid, zalo_name, team_id, approved_at, link_sent_at, is_virtual").in("board_id", ids).order("seat") : { data: [] };
    const uids = [...new Set((entries ?? []).map((e) => e.zalo_uid).filter((u): u is string => !!u))];
    const { data: members } = uids.length ? await client.from("zalo_members").select("uid, member_no").in("uid", uids) : { data: [] };
    const memberNo = Object.fromEntries((members ?? []).map((m) => [m.uid, m.member_no]));
    const { data: groups } = await client.from("zalo_groups").select("group_id, name, enabled, last_seen_at").order("last_seen_at", { ascending: false }).limit(200);
    const { count: memberCount } = await client.from("zalo_members").select("uid", { count: "exact", head: true });
    const { data: recent } = await client.from("zalo_members").select("uid, member_no, display_name, group_ids, last_seen_at").order("last_seen_at", { ascending: false }).limit(60);
    const { listBoxes } = await import("./boards.server");
    const { guardSettings } = await import("../../../zalo-bot/guard.mjs");
    return {
      templates: parseTemplates(settings.board_templates),
      boards: (boards ?? []).map((b) => ({ ...b, prizes: Array.isArray(b.prizes) ? (b.prizes as string[]) : [], entries: (entries ?? []).filter((e) => e.board_id === b.id).map((e) => ({ ...e, memberNo: e.zalo_uid ? memberNo[e.zalo_uid] ?? null : null })) })),
      groups: groups ?? [],
      memberCount: memberCount ?? 0,
      members: recent ?? [],
      botSeenAt: settings.last_seen_at,
      boxes: await listBoxes(client),
      guard: guardSettings(settings.guard),
    };
  });

export const saveTemplatesFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ giai: templateSchema, thuong: templateSchema }))
  .handler(async ({ data }) => {
    if (data.giai.price === data.thuong.price) throw new Error("Giá phòng giải và phòng thường phải khác nhau (bot dựa vào giá để chọn phòng).");
    const { client, bot } = await admin();
    await bot.getSettings(client);
    const { error } = await client.from("bot_settings").update({ board_templates: data as unknown as Json, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error("Không lưu được mẫu bảng.");
    return { ok: true };
  });

export const createBoardFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ date, kind, slot: z.string().max(10), boardNo: z.number().int().min(1).max(30) }))
  .handler(async ({ data }) => {
    const slot = normalizeSlot(data.slot.includes("H") || data.slot.includes(":") ? data.slot : `${data.slot}H`);
    if (!slot) throw new Error("Khung giờ không hợp lệ (VD: 13H, 20:00, 23H40).");
    const { client, bot } = await admin();
    const { parseTemplates } = await import("./boards");
    const tpl = parseTemplates((await bot.getSettings(client)).board_templates)[data.kind];
    const { error } = await client.from("match_boards").insert({ play_date: data.date, kind: data.kind, time_slot: slot, board_no: data.boardNo, title: tpl.title, fee: tpl.fee, prizes: tpl.prizes as unknown as Json, caster: tpl.caster, extra: tpl.extra, seats: tpl.seats });
    if (error?.code === "23505") throw new Error("Bảng này đã có rồi.");
    if (error) throw new Error("Không tạo được bảng.");
    return { ok: true };
  });

export const updateBoardFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    id: z.string().uuid(),
    title: z.string().trim().min(1).max(120),
    fee: z.string().max(40),
    prizes: z.tuple([z.string().max(20), z.string().max(20), z.string().max(20)]),
    caster: z.string().max(60),
    extra: z.string().max(120),
    seats: z.number().int().min(1).max(30),
    groupLink: zaloLink,
  }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { data: taken } = await client.from("match_board_entries").select("seat").eq("board_id", data.id).gt("seat", data.seats).limit(1);
    if (taken?.length) throw new Error(`Còn team ở số ${taken[0]!.seat}, bỏ bớt team trước khi giảm số slot.`);
    const { error } = await client.from("match_boards").update({ title: data.title, fee: data.fee, prizes: data.prizes as unknown as Json, caster: data.caster, extra: data.extra, seats: data.seats, group_link: data.groupLink, updated_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error("Không lưu được bảng.");
    return { ok: true };
  });

export const deleteBoardFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { error } = await client.from("match_boards").delete().eq("id", data.id);
    if (error) throw new Error("Không xoá được bảng.");
    return { ok: true };
  });

export const addEntryFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ boardId: z.string().uuid(), teamName: z.string().trim().min(1).max(40), zaloUid: z.string().trim().regex(/^(\d{3,25})?$/, "ID Zalo chỉ gồm chữ số").default("") }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { freeSeat } = await import("./boards");
    const { data: b } = await client.from("match_boards").select("*").eq("id", data.boardId).single();
    if (!b) throw new Error("Không thấy bảng.");
    const { data: rows } = await client.from("match_board_entries").select("*").eq("board_id", data.boardId);
    const { planRealRegistration } = await import("./boards");
    const { teamKey } = await import("@/lib/live-match/standings");
    const plan = planRealRegistration(rows ?? [], b.seats, data.teamName, teamKey);
    if (plan.type === "full") throw new Error("Bảng đã đủ team.");
    if (plan.type === "same") throw new Error("Team này đã có trong bảng.");
    const identity = { team_name: data.teamName, zalo_uid: data.zaloUid || null, zalo_name: "", is_virtual: false, team_id: null, team_link_key: null, approved_at: null, link_sent_at: null, updated_at: new Date().toISOString() };
    const { error } = plan.type === "insert"
      ? await client.from("match_board_entries").insert({ board_id: data.boardId, seat: plan.seat, ...identity })
      : await client.from("match_board_entries").update(identity).eq("id", plan.entry.id).eq("is_virtual", true);
    if (error) throw new Error("Không thêm được team.");
    await (await import("./boards.server")).queueBoardForMains(client, b);
    return { ok: true };
  });

export const updateEntryFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), teamName: z.string().trim().min(1).max(40), zaloUid: z.string().trim().regex(/^(\d{3,25})?$/, "ID Zalo chỉ gồm chữ số") }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { data: old } = await client.from("match_board_entries").select("*").eq("id", data.id).single();
    if (!old) throw new Error("Không thấy team.");
    const { data: b } = await client.from("match_boards").select("*").eq("id", old.board_id).single();
    if (!b) throw new Error("Không thấy bảng.");
    const identityChanged = old.team_name !== data.teamName || (old.zalo_uid ?? "") !== data.zaloUid;
    const { error } = await client.from("match_board_entries").update({
      team_name: data.teamName, zalo_uid: data.zaloUid || null, is_virtual: false,
      ...(identityChanged ? { team_id: null, team_link_key: null, approved_at: null, link_sent_at: null } : {}),
      updated_at: new Date().toISOString(),
    }).eq("id", data.id);
    if (error) throw new Error("Không sửa được team.");
    if (identityChanged) await (await import("./boards.server")).cleanupEntryTeam(client, old.team_id, b);
    await (await import("./boards.server")).queueBoardForMains(client, b);
    return { ok: true };
  });

export const removeEntryFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { data: old } = await client.from("match_board_entries").select("*").eq("id", data.id).single();
    if (!old) throw new Error("Không thấy team.");
    const { data: b } = await client.from("match_boards").select("*").eq("id", old.board_id).single();
    if (!b) throw new Error("Không thấy bảng.");
    const { error } = await client.from("match_board_entries").delete().eq("id", data.id);
    if (error) throw new Error("Không xoá được team.");
    await (await import("./boards.server")).cleanupEntryTeam(client, old.team_id, b);
    await (await import("./boards.server")).queueBoardForMains(client, b);
    return { ok: true };
  });

/** Move a team to another number of its board; swaps with the team already there. */
export const moveEntryFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), seat: z.number().int().min(1).max(30) }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { data: e } = await client.from("match_board_entries").select("id, board_id, seat").eq("id", data.id).single();
    if (!e) throw new Error("Không thấy team.");
    const { data: b } = await client.from("match_boards").select("seats").eq("id", e.board_id).single();
    if (!b || data.seat > b.seats) throw new Error("Số thứ tự vượt quá số slot của bảng.");
    if (data.seat === e.seat) return { ok: true };
    const { data: rows } = await client.from("match_board_entries").select("id, seat").eq("board_id", e.board_id);
    const other = rows?.find((r) => r.seat === data.seat);
    if (!other) {
      await client.from("match_board_entries").update({ seat: data.seat }).eq("id", e.id);
      return { ok: true };
    }
    const used = new Set((rows ?? []).map((r) => r.seat));
    let spare = 0;
    for (let i = 30; i >= 1; i--) if (!used.has(i)) { spare = i; break; }
    if (!spare) throw new Error("Bảng đầy 30 team, không đổi chỗ được.");
    await client.from("match_board_entries").update({ seat: spare }).eq("id", e.id);
    await client.from("match_board_entries").update({ seat: e.seat }).eq("id", other.id);
    await client.from("match_board_entries").update({ seat: data.seat }).eq("id", e.id);
    return { ok: true };
  });

/** Queue the current board for the bot to post in a box. */
export const postBoardFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), groupId: z.string().regex(/^\d{1,25}$/, "Chọn box để gửi.") }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { error } = await client.from("bot_board_posts").insert({ board_id: data.id, group_id: data.groupId });
    if (error) throw new Error("Không xếp được lệnh gửi bảng.");
    await client.from("match_boards").update({ post_group_id: data.groupId }).eq("id", data.id);
    return { ok: true };
  });

export const setGroupEnabledFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ groupId: z.string().regex(/^\d{1,25}$/), enabled: z.boolean() }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { error } = await client.from("zalo_groups").update({ enabled: data.enabled }).eq("group_id", data.groupId);
    if (error) throw new Error("Không đổi được.");
    return { ok: true };
  });

/** Add a main box or the ID/password box of one board by its invite link (the bot reads the link). */
export const addBoxFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ role: z.enum(["main", "command", "room"]), link: zaloLink.refine((v) => !!v, "Dán link mời của box (https://zalo.me/g/…)."), kind: kind.optional(), slot: z.string().max(10).optional(), boardNo: z.number().int().min(1).max(30).optional() }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const now = new Date().toISOString();
    const { data: same } = await client.from("zalo_boxes").select("id").eq("link", data.link).maybeSingle();
    if (same) throw new Error("Link này đã có trong danh sách box.");
    if (data.role === "main" || data.role === "command") {
      const { error } = await client.from("zalo_boxes").insert({ role: data.role, link: data.link });
      if (error) throw new Error("Không thêm được box.");
      return { ok: true };
    }
    const slot = normalizeSlot(data.slot && /[Hh:]/.test(data.slot) ? data.slot : `${data.slot ?? ""}H`);
    if (!slot || !data.kind || !data.boardNo) throw new Error("Chọn phòng, khung giờ (VD 20H) và số bảng.");
    const { data: old } = await client.from("zalo_boxes").select("id").eq("role", "room").eq("kind", data.kind).eq("time_slot", slot).eq("board_no", data.boardNo).maybeSingle();
    // a board has one ID/password box: a new link replaces the old one
    const { error } = old
      ? await client.from("zalo_boxes").update({ link: data.link, group_id: null, name: "", resolve_error: null, updated_at: now }).eq("id", old.id)
      : await client.from("zalo_boxes").insert({ role: "room", link: data.link, kind: data.kind, time_slot: slot, board_no: data.boardNo });
    if (error) throw new Error("Không lưu được box.");
    return { ok: true };
  });

export const setBoxEnabledFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), enabled: z.boolean() }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { error } = await client.from("zalo_boxes").update({ enabled: data.enabled, updated_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error("Không đổi được.");
    return { ok: true };
  });

export const deleteBoxFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { client } = await admin();
    const { error } = await client.from("zalo_boxes").delete().eq("id", data.id);
    if (error) throw new Error("Không xoá được box.");
    return { ok: true };
  });

/** Anti-spam choices and the reminder time (read by the bot within a minute). */
export const saveGuardFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    enabled: z.boolean(),
    kickLinks: z.boolean(),
    kickTagAll: z.boolean(),
    massMention: z.number().int().min(0).max(50),
    floodCount: z.number().int().min(0).max(50),
    floodSeconds: z.number().int().min(3).max(120),
    maxLength: z.number().int().min(0).max(10000),
    blockKicked: z.boolean(),
    deleteSpam: z.boolean(),
    allowDomains: z.array(z.string().trim().max(100)).max(20),
    remindBeforeMin: z.number().int().min(0).max(240),
  }))
  .handler(async ({ data }) => {
    const { client, bot } = await admin();
    await bot.getSettings(client);
    const { error } = await client.from("bot_settings").update({ guard: data as unknown as Json, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error("Không lưu được cài đặt chống phá.");
    return { ok: true };
  });
