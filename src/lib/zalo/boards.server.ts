/**
 * Server side of the Zalo match boards: members (one ID per Zalo account across every box), the
 * groups the bot is in, boards per day/slot/board number/room type, admin-reply registration,
 * approving registered players into the box, and the work queue the bot polls.
 * Every table here is service-role only (RLS on, no policies).
 */
import type { Json } from "@/integrations/supabase/types";
import { vnDate } from "@/lib/honors/honors";
import { teamKey } from "@/lib/live-match/standings";
import { loadTimeSlots } from "@/lib/time-slots/time-slots.functions";
import { hashTeamKey, randomTeamKey } from "@/lib/live-match/team-sharing";
import { registrationGuidance } from "./registration-guidance";
import { autoSlotActive, boardHasNotEnded, missingReminderBucket, parseAutoSlotsCommand, parseBoardSelection } from "./board-selection";
import type { WelcomeMessage } from "../../../zalo-bot/welcome.mjs";

import { acceptsBoardControl, acceptsRegistration, approvedMessage, boardIsFull, boardMessage, cancelMatches, parseCancelCommand, parseDeleteSlotCommand, parseManualTeamsCommand, parseReplacementCommand, parseVirtualCommand, freeSeat, KIND_LABEL, memberCode, parseRegisterCommand, parseTemplates, planRealRegistration, slotClock, slotMinutes, type BoardKind, type BoardTemplates, type BoxRole } from "./boards";

type Client = Awaited<ReturnType<typeof import("./bot.server").db>>;
type Settings = Awaited<ReturnType<typeof import("./bot.server").getSettings>>;

export const templatesOf = (s: Settings): BoardTemplates => parseTemplates(s.board_templates);

async function autoSlotEnabled(client: Client, day: string, timeSlot: string) {
  const { data } = await client.from("auto_board_slots").select("enabled").eq("play_date", day).eq("time_slot", timeSlot).maybeSingle();
  return !!data?.enabled;
}

async function autoBoardReady(client: Client, b: { play_date: string; time_slot: string }, slots: Awaited<ReturnType<typeof loadTimeSlots>>) {
  return autoSlotActive(b.play_date, b.time_slot, slots) && await autoSlotEnabled(client, b.play_date, b.time_slot);
}

/** Remembers who wrote where, one row (and one member number) per Zalo account. */
export async function touchMembers(client: Client, seen: { uid: string; name: string; groupId?: string | undefined }[]) {
  const byUid = new Map<string, { name: string; groups: Set<string> }>();
  for (const s of seen) {
    if (!/^\d{3,25}$/.test(s.uid)) continue;
    const cur = byUid.get(s.uid) ?? { name: "", groups: new Set<string>() };
    if (s.name) cur.name = s.name.slice(0, 80);
    if (s.groupId) cur.groups.add(s.groupId);
    byUid.set(s.uid, cur);
  }
  if (!byUid.size) return new Map<string, number>();
  const uids = [...byUid.keys()];
  const { data: old } = await client.from("zalo_members").select("uid, display_name, group_ids").in("uid", uids);
  const oldBy = new Map((old ?? []).map((o) => [o.uid, o]));
  const now = new Date().toISOString();
  const rows = uids.map((uid) => {
    const n = byUid.get(uid)!;
    const o = oldBy.get(uid);
    const groups = [...new Set([...(o?.group_ids ?? []), ...n.groups])].slice(-50);
    return { uid, display_name: n.name || o?.display_name || "", group_ids: groups, last_seen_at: now };
  });
  const { data } = await client.from("zalo_members").upsert(rows, { onConflict: "uid" }).select("uid, member_no");
  return new Map((data ?? []).map((r) => [r.uid, r.member_no]));
}

export async function touchGroups(client: Client, groups: { groupId: string; name: string }[]) {
  const rows = groups.filter((g) => /^\d{1,25}$/.test(g.groupId)).map((g) => ({ group_id: g.groupId, name: g.name.slice(0, 120), last_seen_at: new Date().toISOString() }));
  if (!rows.length) return;
  // keep the admin's on/off choice: only insert new groups, refresh names of known ones
  const { data: known } = await client.from("zalo_groups").select("group_id").in("group_id", rows.map((r) => r.group_id));
  const has = new Set((known ?? []).map((k) => k.group_id));
  const fresh = rows.filter((r) => !has.has(r.group_id));
  if (fresh.length) await client.from("zalo_groups").insert(fresh);
  for (const r of rows.filter((r) => has.has(r.group_id))) {
    await client.from("zalo_groups").update(r.name ? { name: r.name, last_seen_at: r.last_seen_at } : { last_seen_at: r.last_seen_at }).eq("group_id", r.group_id);
  }
}

export async function memberId(client: Client, uid: string, name = "") {
  const map = await touchMembers(client, [{ uid, name }]);
  const no = map.get(uid);
  return no ? memberCode(no) : null;
}

/** Every box the bot works in: main boxes and the ID/password box of each board. */
export async function listBoxes(client: Client) {
  const { data } = await client.from("zalo_boxes").select("*").order("role").order("time_slot").order("kind").order("board_no");
  return (data ?? []).map((b) => ({ ...b, role: b.role as BoxRole, kind: b.kind as BoardKind | null }));
}

/** The ID/password box of one board (same box every day). */
async function roomBox(client: Client, kind: string, slot: string, boardNo: number) {
  const { data } = await client.from("zalo_boxes").select("*").eq("role", "room").eq("kind", kind).eq("time_slot", slot).eq("board_no", boardNo).maybeSingle();
  return data;
}

/** Bot read a box link: remember which Zalo group it is (or why it could not). */
export async function resolveBox(client: Client, r: { id: string; groupId?: string | undefined; name?: string | undefined; link?: string | undefined; error?: string | undefined }) {
  const now = new Date().toISOString();
  if (!r.groupId) {
    await client.from("zalo_boxes").update({ resolve_error: (r.error ?? "Không đọc được link").slice(0, 200), updated_at: now }).eq("id", r.id);
    return;
  }
  const { data: other } = await client.from("zalo_boxes").select("id").eq("group_id", r.groupId).neq("id", r.id).maybeSingle();
  if (other) {
    await client.from("zalo_boxes").update({ resolve_error: "Link này là của một box đã có trong danh sách", updated_at: now }).eq("id", r.id);
    return;
  }
  await client.from("zalo_boxes").update({ group_id: r.groupId, ...(r.name ? { name: r.name.slice(0, 120) } : {}), ...(r.link ? { link: r.link } : {}), resolve_error: null, updated_at: now }).eq("id", r.id);
}

/**
 * "/boxchinh" or "/boxidmk 20H B1 25K" typed by an admin inside a box: that box becomes a main box
 * or the ID/password box of that board (replacing the board's previous box).
 */
export async function claimBox(client: Client, c: { groupId: string; name: string; link: string; role: BoxRole; kind?: BoardKind | undefined; slot?: string | undefined; boardNo?: number | undefined }) {
  const now = new Date().toISOString();
  await client.from("zalo_boxes").delete().eq("group_id", c.groupId);
  const fields = { group_id: c.groupId, name: c.name.slice(0, 120), resolve_error: null, enabled: true, updated_at: now, ...(c.link ? { link: c.link } : {}) };
  if (c.role === "room" && c.kind && c.slot && c.boardNo) {
    const old = await roomBox(client, c.kind, c.slot, c.boardNo);
    if (old) {
      const { error } = await client.from("zalo_boxes").update(fields).eq("id", old.id);
      if (error) throw new Error("Không lưu được box.");
      return;
    }
    const { error } = await client.from("zalo_boxes").insert({ role: "room", kind: c.kind, time_slot: c.slot, board_no: c.boardNo, link: c.link, ...fields });
    if (error) throw new Error("Không lưu được box.");
    return;
  }
  const { error } = await client.from("zalo_boxes").insert({ role: c.role === "score" ? "score" : c.role === "command" ? "command" : "main", link: c.link, ...fields });
  if (error) throw new Error("Không lưu được box.");
}

async function getOrCreateBoard(client: Client, t: BoardTemplates, date: string, kind: BoardKind, slot: string, boardNo: number) {
  const { data: hidden } = await client.from("logo_boards").select("id").eq("play_date", date).eq("kind", kind).eq("time_slot", slot).eq("board_no", boardNo).eq("bot_deleted", true).maybeSingle();
  if (hidden) throw new Error("Bảng này đã được xoá hôm nay. Chọn bảng khác.");
  const find = () => client.from("match_boards").select("*").eq("play_date", date).eq("kind", kind).eq("time_slot", slot).eq("board_no", boardNo).maybeSingle();
  const { data } = await find();
  if (data) return data;
  const tpl = t[kind];
  await client.from("match_boards").insert({ play_date: date, kind, time_slot: slot, board_no: boardNo, title: tpl.title, fee: tpl.fee, prizes: tpl.prizes as unknown as Json, caster: tpl.caster, extra: tpl.extra, seats: tpl.seats });
  const { data: made } = await find();
  if (!made) throw new Error("Không tạo được bảng.");
  return made;
}

type BoardRow = NonNullable<Awaited<ReturnType<typeof getOrCreateBoard>>>;

export async function entriesOf(client: Client, boardId: string) {
  const { data } = await client.from("match_board_entries").select("*").eq("board_id", boardId).order("seat");
  return data ?? [];
}

export function boardText(b: BoardRow, entries: { seat: number; team_name: string }[], boxLink = "") {
  return boardMessage({ ...b, group_link: b.group_link || boxLink, prizes: Array.isArray(b.prizes) ? (b.prizes as string[]) : [] }, entries);
}

/** Current board message: its teams and the link of its ID/password box (a link typed on the board wins). */
export async function renderBoard(client: Client, b: BoardRow) {
  const box = b.group_link ? null : await roomBox(client, b.kind, b.time_slot, b.board_no);
  return boardText(b, await entriesOf(client, b.id), box?.link ?? "");
}

/** Persist one delivery per enabled main box; the bot acknowledges each after sending. */
export async function queueBoardForMains(client: Client, b: BoardRow, explicit = false) {
  if (!explicit && !(await autoBoardReady(client, b, await loadTimeSlots()))) return [] as { id: string; groupId: string; text: string }[];
  const { data: boxes } = await client.from("zalo_boxes").select("group_id").eq("role", "main").eq("enabled", true).not("group_id", "is", null);
  const groupIds = [...new Set((boxes ?? []).map((x) => x.group_id).filter((x): x is string => !!x))];
  if (!groupIds.length) return [] as { id: string; groupId: string; text: string }[];
  const text = await renderBoard(client, b);
  const posts: { id: string; groupId: string; text: string }[] = [];
  for (const groupId of groupIds) {
    const { data, error } = await client.from("bot_board_posts").insert({ board_id: b.id, group_id: groupId }).select("id").single();
    if (error) throw new Error("Không xếp được bảng gửi tới box chính.");
    posts.push({ id: data.id, groupId, text });
  }
  return posts;
}

/** First transition to a genuinely full board only; later remove/refill does not spam admin. */
async function claimFullNotice(client: Client, b: BoardRow) {
  const entries = await entriesOf(client, b.id);
  if (!boardIsFull(entries, b.seats)) return false;
  const { data } = await client.from("match_boards").update({ filled_notice_at: new Date().toISOString() }).eq("id", b.id).is("filled_notice_at", null).select("id").maybeSingle();
  return !!data;
}

/**
 * The admin replied to a player's message with "TEAM GIỜ B# GIÁ": put that player's team on the
 * board (lowest free seat) and return the board for the bot to post in the same box.
 */
export async function registerFromReply(client: Client, settings: Settings, m: { uid: string; name: string; groupId: string; text: string }) {
  const cmd = parseRegisterCommand(m.text, templatesOf(settings));
  if (!cmd) return { result: "ignored" as const };
  const boxes = await listBoxes(client);
  if (!acceptsRegistration(m.groupId, boxes)) return { result: "ignored" as const };
  const boxLink = (await roomBox(client, cmd.kind, cmd.slot, cmd.boardNo))?.link ?? "";
  const board = await getOrCreateBoard(client, templatesOf(settings), vnDate(), cmd.kind, cmd.slot, cmd.boardNo);
  if (!board.post_group_id && m.groupId) await client.from("match_boards").update({ post_group_id: m.groupId }).eq("id", board.id);
  await touchMembers(client, [{ uid: m.uid, name: m.name, groupId: m.groupId }]);
  const label = `${slotClock(cmd.slot)} B${cmd.boardNo} ${KIND_LABEL[cmd.kind].toLowerCase()}`;
  const slots = await loadTimeSlots();
  const autoEnabled = await autoSlotEnabled(client, board.play_date, board.time_slot);
  const silent = !autoEnabled || !autoSlotActive(board.play_date, board.time_slot, slots);
  const replyText = (entries: { seat: number; team_name: string }[]) => {
    if (!silent) return boardText(board, entries, boxLink);
    const timing = autoEnabled
      ? "Khung này đã qua mốc +8 phút nên không còn tự gửi; admin dùng /bang khi cần."
      : "Bảng chưa bật tự gửi; admin dùng /autobang cho khung này hoặc /bang khi cần.";
    return `✅ Đã lên slot ${cmd.team} — ${label}. ${timing}`;
  };
  for (let attempt = 0; attempt < 4; attempt++) {
    const entries = await entriesOf(client, board.id);
    const plan = planRealRegistration(entries, board.seats, cmd.team, teamKey);
    if (plan.type === "full") return { result: "error" as const, text: `😢 Bảng ${label} đã đủ ${board.seats} team. Thử B${cmd.boardNo + 1} nhé.` };
    if (plan.type === "same" && !plan.entry.is_virtual) {
      const same = plan.entry;
      if (same.zalo_uid && same.zalo_uid !== m.uid) return { result: "error" as const, text: `⚠️ Team ${cmd.team} đã có trong bảng ${label} (người khác đăng ký).` };
      if (!same.zalo_uid) {
        await client.from("match_board_entries").update({ zalo_uid: m.uid, zalo_name: m.name.slice(0, 80), source_group_id: m.groupId, updated_at: new Date().toISOString() }).eq("id", same.id);
        const after = await entriesOf(client, board.id);
        return { result: "ok" as const, boardId: board.id, text: replyText(after), silent, posts: await queueBoardForMains(client, board), added: false, full: false, missingBox: !board.group_link && !boxLink };
      }
      return { result: "ok" as const, boardId: board.id, text: replyText(entries), silent, posts: [], added: false, full: false, missingBox: !board.group_link && !boxLink };
    }
    const identity = { team_name: cmd.team, zalo_uid: m.uid, zalo_name: m.name.slice(0, 80), source_group_id: m.groupId, is_virtual: false, team_id: null, team_link_key: null, approved_at: null, link_sent_at: null, updated_at: new Date().toISOString() };
    const { error } = plan.type === "insert"
      ? await client.from("match_board_entries").insert({ board_id: board.id, seat: plan.seat, ...identity })
      : await client.from("match_board_entries").update(identity).eq("id", plan.entry.id).eq("is_virtual", true);
    if (!error) {
      const after = await entriesOf(client, board.id);
      const posts = await queueBoardForMains(client, board);
      return { result: "ok" as const, boardId: board.id, text: replyText(after), silent, posts, added: true, full: await claimFullNotice(client, board), missingBox: !board.group_link && !boxLink, kind: cmd.kind, team: cmd.team };
    }
    if (error.code !== "23505") throw new Error("Không thêm được team vào bảng.");
  }
  throw new Error("Bảng đang được sửa, thử lại.");
}

/** Remove old board/roster links without deleting the team's reusable global profile. */
export async function cleanupEntryTeam(client: Client, teamId: string | null, b: BoardRow) {
  if (!teamId || b.kind !== "giai") return;
  const { data: sameBoard } = await client.from("match_board_entries").select("id").eq("board_id", b.id).eq("team_id", teamId).limit(1);
  if (!sameBoard?.length) {
    const { data: logoBoard } = await client.from("logo_boards").select("id").eq("play_date", b.play_date).eq("kind", "giai").eq("time_slot", b.time_slot).eq("board_no", b.board_no).maybeSingle();
    if (logoBoard) {
      const { error } = await client.rpc("admin_remove_tournament_entry", { p_board: logoBoard.id, p_team: teamId });
      if (error && !error.message.includes("Không tìm thấy")) throw new Error(error.message);
    }
  }
  const { data: slotBoards } = await client.from("match_boards").select("id").eq("play_date", b.play_date).eq("kind", "giai").eq("time_slot", b.time_slot);
  const ids = (slotBoards ?? []).map((x) => x.id);
  const { data: stillUsed } = ids.length ? await client.from("match_board_entries").select("id").in("board_id", ids).eq("team_id", teamId).limit(1) : { data: [] };
  if (!stillUsed?.length) {
    const main = await mainCollection(client);
    await client.from("team_participations").delete().eq("team_id", teamId).eq("generation", main.generation).eq("time_slot", b.time_slot);
  }
}

async function commandBoard(client: Client, target: { kind: BoardKind; slot: string; boardNo: number }) {
  const { data } = await client.from("match_boards").select("*").eq("play_date", vnDate()).eq("kind", target.kind).eq("time_slot", target.slot).eq("board_no", target.boardNo).maybeSingle();
  return data;
}

/** /thay AT,VCA 13H B1 25K, replying to VCA's registrant. */
export async function replaceFromReply(client: Client, settings: Settings, m: { uid: string; name: string; groupId: string; text: string }) {
  const cmd = parseReplacementCommand(m.text, templatesOf(settings));
  if (!cmd) return { ok: false as const, text: "Gõ: /thay AT,VCA 13H B1 25K và reply tin nhắn đăng ký của VCA." };
  if (!(await acceptsBoardControl(m.groupId, await listBoxes(client)))) return { ok: false as const, text: "⚠️ /thay chỉ dùng trong box lệnh admin." };
  const b = await commandBoard(client, cmd);
  if (!b) return { ok: false as const, text: "Chưa có bảng cần thay." };
  const entries = await entriesOf(client, b.id);
  const old = entries.find((e) => teamKey(e.team_name) === teamKey(cmd.oldTeam));
  if (!old) return { ok: false as const, text: `Không thấy team ${cmd.oldTeam} trong bảng.` };
  if (entries.some((e) => e.id !== old.id && teamKey(e.team_name) === teamKey(cmd.newTeam))) return { ok: false as const, text: `Team ${cmd.newTeam} đã có trong bảng.` };
  await touchMembers(client, [{ uid: m.uid, name: m.name, groupId: m.groupId }]);
  const wasApproved = !!old.approved_at;
  const { data: changed, error } = await client.from("match_board_entries").update({
    team_name: cmd.newTeam, zalo_uid: m.uid, zalo_name: m.name.slice(0, 80), source_group_id: m.groupId,
    is_virtual: false, team_id: null, team_link_key: null, approved_at: null, link_sent_at: null, updated_at: new Date().toISOString(),
  }).eq("id", old.id).eq("team_name", old.team_name).select("id").maybeSingle();
  if (error || !changed) throw new Error("Bảng vừa thay đổi, hãy thử lại lệnh thay.");
  await cleanupEntryTeam(client, old.team_id, b);
  const posts = await queueBoardForMains(client, b);
  const full = await claimFullNotice(client, b);
  return { ok: true as const, posts, full, text: `🔁 Đã thay ${cmd.oldTeam} bằng ${cmd.newTeam}, giữ slot ${old.seat}. Bot sẽ tự duyệt đúng tài khoản vừa được reply.${wasApproved ? "\n⚠️ Tài khoản cũ đã vào box ID-MK; admin mời ra nếu cần." : ""}`, boardText: await renderBoard(client, b) };
}

/** /xoa AT 13H B1 25K — delete by team and exact board, no reply needed. */
export async function deleteSlotByCommand(client: Client, settings: Settings, m: { groupId: string; text: string }) {
  const cmd = parseDeleteSlotCommand(m.text, templatesOf(settings));
  if (!cmd) return { ok: false as const, text: "Gõ: /xoa AT 13H B1 25K." };
  if (!(await acceptsBoardControl(m.groupId, await listBoxes(client)))) return { ok: false as const, text: "⚠️ /xoa chỉ dùng trong box lệnh admin." };
  const b = await commandBoard(client, cmd);
  if (!b) return { ok: false as const, text: "Chưa có bảng cần xoá slot." };
  const entries = await entriesOf(client, b.id);
  const old = entries.find((e) => teamKey(e.team_name) === teamKey(cmd.team));
  if (!old) return { ok: false as const, text: `Không thấy team ${cmd.team} trong bảng.` };
  const { error } = await client.from("match_board_entries").delete().eq("id", old.id).eq("team_name", old.team_name);
  if (error) throw new Error("Không xoá được slot.");
  await cleanupEntryTeam(client, old.team_id, b);
  return { ok: true as const, posts: await queueBoardForMains(client, b), text: `❌ Đã xoá slot ${old.seat} của ${cmd.team}.${old.approved_at ? "\n⚠️ Tài khoản cũ đã vào box ID-MK; admin mời ra nếu cần." : ""}`, boardText: await renderBoard(client, b) };
}

/** /slotao A,B,C 13H B1 25K — validate the whole batch before one atomic insert. */
export async function virtualSlotsFromCommand(client: Client, settings: Settings, m: { groupId: string; text: string }) {
  const cmd = parseVirtualCommand(m.text, templatesOf(settings));
  if (!cmd) return { ok: false as const, text: "Gõ: /slotao AT,VCA,BCE 13H B1 25K." };
  if (!(await acceptsBoardControl(m.groupId, await listBoxes(client)))) return { ok: false as const, text: "⚠️ /slotao chỉ dùng trong box lệnh admin." };
  const b = await getOrCreateBoard(client, templatesOf(settings), vnDate(), cmd.kind, cmd.slot, cmd.boardNo);
  const entries = await entriesOf(client, b.id);
  const keys = cmd.teams.map(teamKey);
  if (new Set(keys).size !== keys.length) return { ok: false as const, text: "Danh sách slot ảo có team trùng nhau." };
  if (entries.some((e) => keys.includes(teamKey(e.team_name)))) return { ok: false as const, text: "Một team trong danh sách đã có trên bảng." };
  if (entries.length + cmd.teams.length > b.seats) return { ok: false as const, text: `Bảng chỉ có ${b.seats} slot, không đủ chỗ cho ${cmd.teams.length} slot ảo.` };
  const taken = entries.map((e) => e.seat);
  const rows = cmd.teams.map((team) => {
    const seat = freeSeat(b.seats, taken);
    if (!seat) throw new Error("Bảng không còn chỗ cho slot ảo.");
    taken.push(seat);
    return { board_id: b.id, seat, team_name: team, zalo_uid: null, zalo_name: "", source_group_id: "", is_virtual: true };
  });
  const { error } = await client.from("match_board_entries").insert(rows);
  if (error) throw new Error("Không tạo được slot ảo, hãy thử lại.");
  return { ok: true as const, posts: await queueBoardForMains(client, b), text: `🎭 Đã lên ${rows.length} slot ảo cho ${slotClock(b.time_slot)} B${b.board_no}. Đăng ký thật sẽ tự thay từng slot ảo.`, boardText: await renderBoard(client, b) };
}

/** /them A,B,C in a configured room box, or with an explicit GIỜ B# GIÁ target. */
export async function addTeamsFromCommand(client: Client, settings: Settings, m: { groupId: string; text: string }) {
  const boxes = await listBoxes(client);
  const source = boxes.find((b) => b.group_id === m.groupId && b.enabled);
  if (!source || (source.role !== "main" && source.role !== "command" && source.role !== "room")) return { ok: false as const, text: "⚠️ /them chỉ dùng trong box chính, box lệnh hoặc box ID-MK.", posts: [] };
  const roomTarget = source.role === "room" && source.kind && source.time_slot && source.board_no
    ? { kind: source.kind, slot: source.time_slot, boardNo: source.board_no }
    : null;
  const cmd = parseManualTeamsCommand(m.text, templatesOf(settings), roomTarget);
  if (!cmd) return { ok: false as const, text: "Gõ /them AT,VCA,BCE trong box ID-MK, hoặc /them AT,VCA,BCE 20H B2 8K để ghi rõ giờ + bảng + giá/loại phòng.", posts: [] };
  const b = await getOrCreateBoard(client, templatesOf(settings), vnDate(), cmd.kind, cmd.slot, cmd.boardNo);
  const entries = await entriesOf(client, b.id);
  const keys = cmd.teams.map(teamKey);
  if (entries.some((e) => keys.includes(teamKey(e.team_name)))) return { ok: false as const, text: "Một team trong danh sách đã có trên bảng; chưa thêm team nào.", posts: [] };
  if (entries.length + cmd.teams.length > b.seats) return { ok: false as const, text: `Bảng chỉ có ${b.seats} slot, không đủ chỗ cho ${cmd.teams.length} team; chưa thêm team nào.`, posts: [] };
  const taken = entries.map((e) => e.seat);
  const rows = cmd.teams.map((team) => {
    const seat = freeSeat(b.seats, taken);
    if (!seat) throw new Error("Bảng không còn chỗ cho team.");
    taken.push(seat);
    return { board_id: b.id, seat, team_name: team, zalo_uid: null, zalo_name: "", source_group_id: m.groupId, is_virtual: false };
  });
  const { error } = await client.from("match_board_entries").insert(rows);
  if (error) throw new Error("Không thêm được các team, hãy thử lại.");
  return {
    ok: true as const,
    posts: await queueBoardForMains(client, b),
    full: await claimFullNotice(client, b),
    boardNo: b.board_no,
    text: `✅ Đã thêm ${rows.length} team vào ${slotClock(b.time_slot)} B${b.board_no} (${KIND_LABEL[b.kind as BoardKind]}).`,
    boardText: await renderBoard(client, b),
  };
}

/** In a command box /bang fans out to every main box; elsewhere it keeps the old local reply. */
export async function broadcastBoardByCommand(client: Client, settings: Settings, groupId: string, text: string) {
  const cmd = parseRegisterCommand(`X ${text}`, templatesOf(settings));
  if (!cmd) return { ok: false as const, text: "Gõ: /bang 13H B1 25K", posts: [] };
  const boxes = await listBoxes(client);
  if (!acceptsBoardControl(groupId, boxes)) return { ok: true as const, text: await boardByCommand(client, settings, text), posts: [] };
  const b = await getOrCreateBoard(client, templatesOf(settings), vnDate(), cmd.kind, cmd.slot, cmd.boardNo);
  return { ok: true as const, text: `📣 Đã gửi bảng ${slotClock(b.time_slot)} B${b.board_no} tới tất cả box chính.`, posts: await queueBoardForMains(client, b, true) };
}

export async function bulkBoardCommand(client: Client, settings: Settings, groupId: string, text: string, remove = false) {
  const boxes = await listBoxes(client);
  if (!acceptsRegistration(groupId, boxes)) return { ok: false, text: "Lệnh chỉ dùng trong box chính hoặc box lệnh admin.", posts: [] };
  const selection = parseBoardSelection(text, templatesOf(settings), remove);
  if (!selection) return { ok: false, text: remove ? "Gõ /xoabang 10H B1 25K, 13H B2 25K" : "Gõ /guiall 10H, /guiall all hoặc /guiall 10H B1 25K, 13H B2 25K", posts: [] };
  await (await import("@/lib/registration/daily-boards.server")).ensureDailyBoards(client);
  const { data: registrationBoards } = await client.from("logo_boards").select("kind,time_slot,board_no,play_date").eq("play_date", vnDate()).eq("bot_deleted", false).order("board_no").limit(500);
  for (const b of registrationBoards ?? []) {
    if (b.time_slot && (b.kind === "giai" || b.kind === "thuong")) await getOrCreateBoard(client, templatesOf(settings), b.play_date, b.kind, b.time_slot, b.board_no);
  }
  const now = Date.now();
  const since = new Date(now + 7 * 3600_000 - 86400_000).toISOString().slice(0, 10);
  const { data, error } = await client.from("match_boards").select("*").gte("play_date", remove ? vnDate() : since).lte("play_date", vnDate()).order("play_date").order("time_slot").order("board_no").limit(500);
  if (error) throw new Error("Không đọc được bảng.");
  const slots = await loadTimeSlots();
  const selected = (data ?? []).filter((b) => (selection.type === "all" || (selection.type === "slot" ? b.time_slot === selection.slot : selection.boards.some((t) => t.slot === b.time_slot && t.kind === b.kind && t.boardNo === b.board_no))) && (remove || boardHasNotEnded(b, slots, now)));
  if (!selected.length) return { ok: false, text: "Không có bảng phù hợp đang chạy hoặc sắp diễn ra.", posts: [] };
  if (remove) {
    for (const b of selected) {
      const hidden = await client.from("logo_boards").update({ bot_deleted: true, is_open: false }).eq("kind", b.kind).eq("play_date", b.play_date).eq("time_slot", b.time_slot).eq("board_no", b.board_no);
      if (hidden.error) throw new Error("Không đóng được bảng đăng ký.");
      const deleted = await client.from("match_boards").delete().eq("id", b.id);
      if (deleted.error) throw new Error("Không xoá được bảng đấu.");
    }
    return { ok: true, text: `✅ Đã xoá ${selected.length} bảng hôm nay; không xoá box Zalo hay hồ sơ team.`, posts: [] };
  }
  const posts = [];
  for (const b of selected) posts.push(...await queueBoardForMains(client, b, true));
  return { ok: true, text: `📣 Đã xếp gửi ${selected.length} bảng đang chạy/sắp diễn ra tới tất cả box chính.`, posts };
}

/** /autobang immediately enables every board of each listed slot until that slot code's +8-minute cutoff. */
export async function autoBoardCommand(client: Client, settings: Settings, groupId: string, text: string, enable: boolean) {
  void settings;
  if (!(await acceptsBoardControl(groupId, await listBoxes(client)))) return { ok: false, text: "⚠️ Lệnh này chỉ dùng trong box lệnh admin.", posts: [] };
  const today = vnDate();
  const argument = text.replace(/^\/(?:autobang|stopautobang)\s*/i, "").trim();
  if (!enable && !argument) {
    const { data, error } = await client.from("auto_board_slots").update({ enabled: false, updated_at: new Date().toISOString() }).eq("play_date", today).eq("enabled", true).select("id");
    if (error) throw new Error("Không dừng được gửi bảng tự động.");
    return { ok: true, text: data?.length ? `⏹ Đã dừng tự gửi ${data.length} khung giờ hôm nay.` : "ℹ️ Hôm nay không có khung giờ nào đang bật tự gửi.", posts: [] };
  }
  const slots = parseAutoSlotsCommand(text);
  if (!slots?.length) return { ok: false, text: enable ? "Gõ /autobang 18H hoặc /autobang 18H,20H,23H40 để tự gửi mọi bảng của các khung đó." : "Gõ /stopautobang để dừng tất cả, hoặc /stopautobang 18H,20H để dừng khung được chọn.", posts: [] };
  if (enable) {
    const configured = await loadTimeSlots();
    const unknown = slots.filter((slot) => !configured.some((s) => s.code === slot));
    if (unknown.length) return { ok: false, text: `⚠️ ${unknown.join(", ")} chưa có trong danh sách khung giờ admin. Thêm khung trên web trước.`, posts: [] };
    const expired = slots.filter((slot) => !autoSlotActive(today, slot, configured));
    if (expired.length) return { ok: false, text: `⚠️ ${expired.join(", ")} đã qua mốc +8 phút nên không thể bật auto. Bạn vẫn có thể gửi tay bằng /bang hoặc /guiall.`, posts: [] };
    const { error } = await client.from("auto_board_slots").upsert(slots.map((time_slot) => ({ play_date: today, time_slot, enabled: true, updated_at: new Date().toISOString() })), { onConflict: "play_date,time_slot" });
    if (error) throw new Error("Không bật được gửi bảng tự động.");
  } else {
    const { error } = await client.from("auto_board_slots").update({ enabled: false, updated_at: new Date().toISOString() }).eq("play_date", today).in("time_slot", slots);
    if (error) throw new Error("Không dừng được gửi bảng tự động.");
  }
  const list = slots.map((slot) => `• ${slotClock(slot)} — mọi bảng, dừng tại mốc khung +8 phút`).join("\n");
  return { ok: true, text: enable
    ? `✅ Đã bật tự gửi ${slots.length} khung giờ:\n${list}\nBot gửi ngay từ lúc bật và dừng tại mốc khung +8 phút.`
    : `⏹ Đã dừng tự gửi ${slots.length} khung giờ:\n${slots.map((slot) => `• ${slotClock(slot)}`).join("\n")}`, posts: [] };
}

/** Existing bot work poll releases every board of enabled slots immediately until each slot's +8-minute cutoff. */
export async function automaticBoardWork(client: Client, settings: Settings) {
  await (await import("@/lib/registration/daily-boards.server")).ensureDailyBoards(client);
  const slots = await loadTimeSlots();
  const today = vnDate();
  const { data: enabled } = await client.from("auto_board_slots").select("time_slot").eq("play_date", today).eq("enabled", true).limit(50);
  const active = new Set((enabled ?? []).filter((s) => autoSlotActive(today, s.time_slot, slots)).map((s) => s.time_slot));
  if (!active.size) return;
  const { data: registrations } = await client.from("logo_boards").select("kind,time_slot,board_no,play_date").eq("play_date", today).eq("bot_deleted", false).order("board_no").limit(500);
  for (const r of registrations ?? []) {
    if (!r.time_slot || !active.has(r.time_slot) || (r.kind !== "giai" && r.kind !== "thuong")) continue;
    const b = await getOrCreateBoard(client, templatesOf(settings), r.play_date, r.kind, r.time_slot, r.board_no);
    if (b.auto_posted_at) continue;
    const { error } = await client.rpc("queue_automatic_board", { p_board: b.id });
    if (error) throw new Error("Không xếp gửi tự động được bảng.");
  }
}

/**
 * The admin replied to a player's message with "/huy": take that player's team off today's board.
 * With several slots today the admin narrows it ("/huy 13H B1"); the board is returned to repost.
 */
export async function cancelFromReply(client: Client, settings: Settings, m: { uid: string; name: string; text: string; groupId: string }) {
  const f = parseCancelCommand(m.text, templatesOf(settings));
  if (!f) return { ok: false as const, text: "Trả lời (reply) tin nhắn của người chơi rồi gõ /huy." };
  const who = m.name || "Người chơi này";
  const { data: boards } = await client.from("match_boards").select("*").eq("play_date", vnDate());
  const byId = new Map((boards ?? []).map((b) => [b.id, b]));
  const { data: rows } = byId.size ? await client.from("match_board_entries").select("*").in("board_id", [...byId.keys()]).eq("zalo_uid", m.uid) : { data: [] };
  const label = (b: BoardRow) => `${slotClock(b.time_slot)} B${b.board_no} ${KIND_LABEL[b.kind as BoardKind].toLowerCase()}`;
  const mine = (rows ?? []).flatMap((e) => { const b = byId.get(e.board_id); return b ? [{ e, b }] : []; })
    .sort((x, y) => slotMinutes(x.b.time_slot) - slotMinutes(y.b.time_slot) || x.b.board_no - y.b.board_no);
  const hits = mine.filter(({ e, b }) => cancelMatches(f, { slot: b.time_slot, boardNo: b.board_no, kind: b.kind as BoardKind, team: e.team_name }, teamKey));
  if (!mine.length) return { ok: false as const, text: `⚠️ ${who} chưa có slot nào trong bảng hôm nay.` };
  if (!hits.length) return { ok: false as const, text: `⚠️ Không thấy slot khớp. ${who} đang có:\n${mine.map(({ e, b }) => `• ${e.team_name} — ${label(b)}`).join("\n")}` };
  if (hits.length > 1) {
    return { ok: false as const, text: `${who} có ${hits.length} slot hôm nay, gõ rõ slot cần huỷ (VD /huy ${hits[0]!.b.time_slot} B${hits[0]!.b.board_no}):\n${hits.map(({ e, b }) => `• ${e.team_name} — ${label(b)}`).join("\n")}` };
  }
  const { e, b } = hits[0]!;
  const { error } = await client.from("match_board_entries").delete().eq("id", e.id);
  if (error) throw new Error("Không huỷ được slot.");
  await cleanupEntryTeam(client, e.team_id, b);
  const note = e.approved_at ? "\n(Người này đã vào box ID-MK, admin mời ra nếu cần.)" : "";
  return { ok: true as const, posts: await queueBoardForMains(client, b), text: `❌ Đã huỷ slot team ${e.team_name} khỏi bảng ${label(b)}.${note}\n\n${await renderBoard(client, b)}` };
}

/** Today's boards (and their box links) so the bot can tell which box a join request belongs to. */
export async function boardsToday(client: Client) {
  const { data } = await client.from("match_boards").select("id, kind, time_slot, board_no, group_link, seats").eq("play_date", vnDate());
  return (data ?? []).sort((a, b) => slotMinutes(a.time_slot) - slotMinutes(b.time_slot) || a.kind.localeCompare(b.kind) || a.board_no - b.board_no);
}

async function mainCollection(client: Client) {
  const { data } = await client.from("team_collections").select("id, generation").eq("is_main", true).maybeSingle();
  if (data) return data;
  await client.from("team_collections").insert({ owner_key_hash: "pending", is_main: true, registration_open: true });
  const { data: made } = await client.from("team_collections").select("id, generation").eq("is_main", true).maybeSingle();
  if (!made) throw new Error("Không tạo được danh sách team.");
  return made;
}

/** The team record behind a board entry, with a fresh private edit link (key shown only once). */
async function teamForEntry(client: Client, e: { id: string; team_name: string; zalo_uid: string | null; team_id: string | null }, kind: BoardKind, slot: string, boardNo: number) {
  const main = await mainCollection(client);
  const key = randomTeamKey();
  const hash = await hashTeamKey(key);
  let teamId = e.team_id;
  if (!teamId && e.zalo_uid) {
    // same player, same team name on an earlier day → keep that team (logo, members, code tên)
    const { data: prev } = await client.from("match_board_entries").select("team_id, team_name").eq("zalo_uid", e.zalo_uid).not("team_id", "is", null).order("created_at", { ascending: false }).limit(30);
    teamId = (prev ?? []).find((p) => teamKey(p.team_name) === teamKey(e.team_name))?.team_id ?? null;
    if (teamId) {
      const { data: t } = await client.from("team_submissions").select("id").eq("id", teamId).eq("revoked", false).maybeSingle();
      if (!t) teamId = null;
    }
  }
  if (teamId) {
    await client.from("team_submissions").update({ token_hash: hash, updated_at: new Date().toISOString() }).eq("id", teamId);
  } else {
    const { data: row, error } = await client.from("team_submissions").insert({ collection_id: main.id, team_key: teamKey(e.team_name) || "team", game_name: e.team_name, display_name: e.team_name, token_hash: hash }).select("id").single();
    if (error || !row) throw new Error("Không tạo được team.");
    teamId = row.id;
  }
  // phòng giải at a standard slot also shows up in that slot's room on the web (logos, live board)
  if (kind === "giai" && (await loadTimeSlots()).some((s) => s.code === slot)) {
    await client.from("team_participations").upsert({ team_id: teamId, collection_id: main.id, generation: main.generation, time_slot: slot }, { onConflict: "team_id,generation,time_slot", ignoreDuplicates: true });
    const {data: board} = await client.from("logo_boards").select("id,play_date,time_slot,is_open,registration_override").eq("kind",kind).eq("time_slot",slot).eq("board_no",boardNo).eq("play_date",vnDate()).maybeSingle();
    const {registrationClosed} = await import("@/lib/registration/deadline");
    if (board?.is_open && (board.registration_override || !registrationClosed(board.play_date,board.time_slot,await loadTimeSlots()))) {
      const {error} = await client.from("registration_teams").upsert({board_id:board.id,team_id:teamId},{onConflict:"board_id,team_id",ignoreDuplicates:true});
      if(error) throw new Error(error.message);
    }
  }
  return { teamId, key };
}

/**
 * Someone asked to join a box: approve only the Zalo accounts registered on a board of that box
 * today. Eligibility is read-only; only a confirmed Zalo join records approval.
 */
export async function joinRequests(client: Client, origin: string, r: { groupId: string; uids: string[] }, confirmed = false) {
  const none = { approve: [] as string[], messages: [] as { entryId: string; uid: string; text: string }[] };
  const { data: box } = await client.from("zalo_boxes").select("*").eq("group_id", r.groupId).eq("role", "room").eq("enabled", true).maybeSingle();
  if (!box || !r.uids.length) return none;
  // the board of this box today (same slot, board number and room type)
  const { data: boards } = await client.from("match_boards").select("id, kind, time_slot, board_no").eq("play_date", vnDate()).eq("kind", box.kind ?? "").eq("time_slot", box.time_slot ?? "").eq("board_no", box.board_no ?? 0);
  const byId = new Map((boards ?? []).map((b) => [b.id, b]));
  if (!byId.size) return none;
  const { data: entries } = await client.from("match_board_entries").select("*").in("board_id", [...byId.keys()]).in("zalo_uid", r.uids).eq("is_virtual", false);
  const approve = new Set<string>();
  const messages: { entryId: string; uid: string; text: string }[] = [];
  for (const e of entries ?? []) {
    const b = byId.get(e.board_id);
    if (!b || !e.zalo_uid) continue;
    approve.add(e.zalo_uid);
    if (!confirmed) continue;
    if (e.approved_at) continue;
    const now = new Date().toISOString();
    // claim first so two bot loops never make two teams
    const { data: claimed } = await client.from("match_board_entries").update({ approved_at: now, updated_at: now }).eq("id", e.id).eq("zalo_uid", e.zalo_uid).eq("is_virtual", false).is("approved_at", null).select("id").maybeSingle();
    if (!claimed) continue;
    try {
      const { teamId, key } = await teamForEntry(client, e, b.kind as BoardKind, b.time_slot, b.board_no);
      const { data: linked } = await client.from("match_board_entries").update({ team_id: teamId, team_link_key: key }).eq("id", e.id).eq("zalo_uid", e.zalo_uid).eq("team_name", e.team_name).select("id").maybeSingle();
      if (linked) messages.push({ entryId: e.id, uid: e.zalo_uid, text: approvedMessage({ team: e.team_name, slot: b.time_slot, boardNo: b.board_no, kind: b.kind as BoardKind, link: `${origin}/team/${teamId}#${key}` }) });
    } catch (err) {
      await client.from("match_board_entries").update({ approved_at: null }).eq("id", e.id).eq("zalo_uid", e.zalo_uid);
      throw err;
    }
  }
  return { approve: [...approve], messages };
}

/** Actual JOIN events also cover members approved manually by an owner/deputy. */
export async function joinedMembers(client: Client, origin: string, r: { groupId: string; uids: string[] }) {
  const { data: box } = await client.from("zalo_boxes").select("*").eq("group_id", r.groupId).eq("role", "room").eq("enabled", true).maybeSingle();
  if (!box || (box.kind !== "giai" && box.kind !== "thuong")) return { messages: [] };
  const { data: group } = await client.from("zalo_groups").select("enabled").eq("group_id", r.groupId).maybeSingle();
  if (group?.enabled === false) return { messages: [] };
  const result = await joinRequests(client, origin, r, true);
  const { data: names } = await client.from("zalo_members").select("uid, display_name").in("uid", r.uids);
  const guidance = registrationGuidance(origin, box.kind);
  const messages: WelcomeMessage[] = [...new Set(r.uids)].map((uid) => {
    const entry = result.messages.find((m) => m.uid === uid);
    return { uid, name: names?.find((m) => m.uid === uid)?.display_name || "bạn", groupId: r.groupId,
      deliveryKey: `${vnDate()}|${box.kind}|${box.time_slot}|${box.board_no}`,
      ...guidance, ...(entry ? { entryId: entry.entryId } : {}) };
  });
  return { messages };
}

/** Links that were approved but not delivered yet (bot restarted, message failed). */
export async function pendingLinks(client: Client, origin: string) {
  const { data } = await client.from("match_board_entries").select("id, zalo_uid, team_name, team_id, team_link_key, board_id, source_group_id").eq("is_virtual", false).not("approved_at", "is", null).is("link_sent_at", null).not("team_link_key", "is", null).limit(30);
  if (!data?.length) return [];
  const { data: boards } = await client.from("match_boards").select("id, kind, time_slot, board_no").eq("play_date", vnDate()).in("id", [...new Set(data.map((d) => d.board_id))]);
  const byId = new Map((boards ?? []).map((b) => [b.id, b]));
  const { data: rooms } = await client.from("zalo_boxes").select("kind, time_slot, board_no, group_id").eq("role", "room").eq("enabled", true);
  const roomGroup = (b: { kind: string; time_slot: string; board_no: number }) => rooms?.find((r) => r.kind === b.kind && r.time_slot === b.time_slot && r.board_no === b.board_no)?.group_id ?? "";
  return data.flatMap((e) => {
    const b = byId.get(e.board_id);
    if (!b || !e.zalo_uid || !e.team_id || !e.team_link_key) return [];
    const groupId = roomGroup(b);
    if (!groupId) return [];
    return [{ entryId: e.id, uid: e.zalo_uid, name: e.team_name, groupId,
      deliveryKey: `${vnDate()}|${b.kind}|${b.time_slot}|${b.board_no}`, ...registrationGuidance(origin, b.kind) }];
  });
}

export async function ackLink(client: Client, entryId: string) {
  const now = new Date().toISOString();
  await client.from("match_board_entries").update({ link_sent_at: now, team_link_key: null, updated_at: now }).eq("id", entryId);
}

/** Boards the admin asked (on the web) to post again. */
export async function boardPosts(client: Client) {
  const { data } = await client.from("bot_board_posts").select("id, board_id, group_id, is_automatic").is("sent_at", null).gte("created_at", new Date(Date.now() - 6 * 3600_000).toISOString()).order("created_at").limit(5);
  const out: { id: string; groupId: string; text: string }[] = [];
  for (const p of data ?? []) {
    const { data: b } = await client.from("match_boards").select("*").eq("id", p.board_id).maybeSingle();
    if (!b) { await client.from("bot_board_posts").update({ sent_at: new Date().toISOString(), error: "Bảng đã bị xoá" }).eq("id", p.id); continue; }
    if (p.is_automatic && !(await autoBoardReady(client, b, await loadTimeSlots()))) {
      await client.from("bot_board_posts").update({ sent_at: new Date().toISOString(), error: "Khung đã tắt hoặc qua mốc +8 phút" }).eq("id", p.id);
      continue;
    }
    out.push({ id: p.id, groupId: p.group_id, text: await renderBoard(client, b) });
  }
  return out;
}
export async function ackBoardPost(client: Client, id: string, error?: string) {
  await client.from("bot_board_posts").update({ sent_at: new Date().toISOString(), error: error ?? null }).eq("id", id);
}

/** "/bang 20H B1 25K" — current text of one board of today. */
export async function boardByCommand(client: Client, settings: Settings, text: string) {
  const cmd = parseRegisterCommand(`X ${text}`, templatesOf(settings));
  if (!cmd) return null;
  const { data: b } = await client.from("match_boards").select("*").eq("play_date", vnDate()).eq("kind", cmd.kind).eq("time_slot", cmd.slot).eq("board_no", cmd.boardNo).maybeSingle();
  if (!b) return `Chưa có bảng ${slotClock(cmd.slot)} B${cmd.boardNo} ${KIND_LABEL[cmd.kind].toLowerCase()} hôm nay.`;
  return renderBoard(client, b);
}

/** "/slot": seats left on every board of today. */
export async function seatsText(client: Client) {
  const boards = await boardsToday(client);
  if (!boards.length) return "Hôm nay chưa có bảng nào. Gửi bill cho admin để đăng ký nhé!";
  const { data: entries } = await client.from("match_board_entries").select("board_id,is_virtual").in("board_id", boards.map((b) => b.id));
  const count = new Map<string, number>();
  for (const e of (entries ?? []).filter((e) => !e.is_virtual)) count.set(e.board_id, (count.get(e.board_id) ?? 0) + 1);
  return ["🎮 SLOT HÔM NAY", "", ...boards.map((b) => {
    const left = b.seats - (count.get(b.id) ?? 0);
    return `🕙 ${slotClock(b.time_slot)} B${b.board_no} ${KIND_LABEL[b.kind as BoardKind]} — ${left > 0 ? `còn ${left}/${b.seats}` : "ĐÃ ĐỦ ❌"}`;
  })].join("\n");
}

/**
 * "/tongtran": the overall table + overall MVP pictures the live page saved after the last match.
 * Prefer the slot of the box it was typed in, else the newest pictures of today.
 */
export async function tongTran(client: Client, slotArg: string | null, groupId?: string) {
  let slot = slotArg;
  // typed in an ID/password box without a time: that box's slot
  if (!slot && groupId) slot = (await client.from("zalo_boxes").select("time_slot").eq("group_id", groupId).eq("role", "room").maybeSingle()).data?.time_slot ?? null;
  const since = new Date(Date.now() - 20 * 3600_000).toISOString();
  let q = client.from("bot_outbox").select("*").gte("created_at", since).order("created_at", { ascending: false }).limit(1);
  if (slot) q = q.eq("time_slot", slot);
  let { data } = await q;
  if (!data?.length && slot) ({ data } = await client.from("bot_outbox").select("*").gte("created_at", since).order("created_at", { ascending: false }).limit(1));
  const o = data?.[0];
  if (!o) return { ok: false as const, text: "Chưa có ảnh bảng tổng. Mở trang Live (đã đủ 4 trận) để web tự lưu ảnh, rồi gõ lại /tongtran." };
  const paths = Array.isArray(o.images) ? (o.images as string[]) : [];
  const signed = await Promise.all(paths.map(async (p) => (await client.storage.from("zalo-outbox").createSignedUrl(p, 3600)).data?.signedUrl ?? null));
  // the held pictures were used now; never auto-post them later too
  await client.from("bot_outbox").update({ sent_at: new Date().toISOString(), hold: false }).eq("id", o.id).is("sent_at", null);
  return { ok: true as const, slot: o.time_slot, text: o.text, images: signed.filter((u): u is string => !!u) };
}

type TeamCheck = { logo: boolean; name: boolean; code: boolean };
/** What a team still has to do on its link: logo, team name, name code (members with game IDs). */
async function teamChecks(client: Client, teamIds: string[]) {
  const out = new Map<string, TeamCheck>();
  if (!teamIds.length) return out;
  const { data } = await client.from("team_submissions").select("id, logo_url, display_name, game_name, members").in("id", teamIds);
  for (const t of data ?? []) {
    const members = Array.isArray(t.members) ? (t.members as { gameId?: string }[]) : [];
    out.set(t.id, { logo: !!t.logo_url, name: !!(t.display_name || t.game_name).trim(), code: members.some((m) => !!m?.gameId?.trim()) });
  }
  return out;
}

/**
 * Reminders due now: one per board of today, `before` minutes before its slot, posted in the
 * board's ID/password box, tagging every registered player, listing what each team still lacks.
 */
export async function reminderWork(client: Client, before: number) {
  void before;
  const { reminderMessage } = await import("./boards");
  const now = Date.now();
  const slots = await loadTimeSlots();
  const { data: boards } = await client.from("match_boards").select("*").eq("play_date", vnDate()).order("time_slot").limit(500);
  const due = (boards ?? []).filter((b) => missingReminderBucket(b.play_date, b.time_slot, slots, b.reminded_at, now) !== null);
  if (!due.length) return [];
  const { data: rooms } = await client.from("zalo_boxes").select("kind, time_slot, board_no, group_id, enabled").eq("role", "room");
  const out: { boardId: string; groupId: string; text: string; uids: string[] }[] = [];
  for (const b of due) {
    const box = rooms?.find((r) => r.kind === b.kind && r.time_slot === b.time_slot && r.board_no === b.board_no && r.enabled && r.group_id);
    const entries = (await entriesOf(client, b.id)).filter((e) => !e.is_virtual);
    if (!box?.group_id || !entries.length) {
      await client.from("match_boards").update({ reminded_at: new Date().toISOString() }).eq("id", b.id);
      continue;
    }
    const checks = await teamChecks(client, entries.map((e) => e.team_id).filter((x): x is string => !!x));
    const { data: logoBoard } = await client.from("logo_boards").select("id,kind").eq("play_date", b.play_date).eq("time_slot", b.time_slot).eq("board_no", b.board_no).eq("kind", b.kind).eq("bot_deleted", false).maybeSingle();
    const roster = logoBoard ? await (await import("@/lib/registration/archives.server")).boardRoster(client, logoBoard) : [];
    for (const e of entries) {
      const matches = roster.filter((t) => teamKey(t.name) === teamKey(e.team_name) || (t.gameName && teamKey(t.gameName) === teamKey(e.team_name)));
      const t = matches.length === 1 ? matches[0] : null;
      if (t) checks.set(e.id, { logo: !!t.logo, name: !!t.name.trim(), code: t.members.some((m) => !!m.gameId && !!(m.codeName || m.name)) });
    }
    const checkFor = (e: (typeof entries)[number]) => checks.get(e.id) ?? (e.team_id ? checks.get(e.team_id) : null);
    const missing = entries.filter((e) => { const c = checkFor(e); return !c || !c.logo || !c.name || (b.kind === "giai" && !c.code); });
    if (!missing.length) continue;
    const window = slots.find((s) => s.code === b.time_slot);
    if (!window) continue;
    const minutes = Math.ceil((Date.parse(`${b.play_date}T${window.start}:00+07:00`) - now) / 60_000);
    out.push({
      boardId: b.id,
      groupId: box.group_id,
      uids: [...new Set(missing.map((e) => e.zalo_uid).filter((u): u is string => !!u))],
      text: reminderMessage({ slot: b.time_slot, boardNo: b.board_no, kind: b.kind as BoardKind, minutes, teams: missing.map((e) => ({ seat: e.seat, name: e.team_name, check: checkFor(e) ?? null })) }),
    });
  }
  return out;
}
export async function ackReminder(client: Client, boardId: string) {
  await client.from("match_boards").update({ reminded_at: new Date().toISOString() }).eq("id", boardId);
}

/** "/link" sent privately: fresh team links for every board this player is on today. */
export async function resendLinks(client: Client, origin: string, uid: string) {
  const { data: boards } = await client.from("match_boards").select("id, kind, time_slot, board_no").eq("play_date", vnDate());
  if (!boards?.length) return [];
  const { data: entries } = await client.from("match_board_entries").select("*").in("board_id", boards.map((b) => b.id)).eq("zalo_uid", uid).eq("is_virtual", false);
  const out: string[] = [];
  for (const e of entries ?? []) {
    const b = boards.find((x) => x.id === e.board_id)!;
    const { teamId, key } = await teamForEntry(client, e, b.kind as BoardKind, b.time_slot, b.board_no);
    await client.from("match_board_entries").update({ team_id: teamId, updated_at: new Date().toISOString() }).eq("id", e.id);
    out.push(approvedMessage({ team: e.team_name, slot: b.time_slot, boardNo: b.board_no, kind: b.kind as BoardKind, link: `${origin}/team/${teamId}#${key}` }).replace(/^✅ Đã duyệt team .*$/m, `🔗 Link team ${e.team_name} — ${slotClock(b.time_slot)} B${b.board_no} (${KIND_LABEL[b.kind as BoardKind]})`));
  }
  return out;
}
