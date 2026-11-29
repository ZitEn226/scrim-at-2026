import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { KIND_LABEL, parseBoxCommand, slotClock, ZALO_GROUP_LINK } from "@/lib/zalo/boards";

/**
 * The Zalo bot program (running on the organiser's VPS) talks to the website only through this route.
 * Every call must carry the bot key from the admin "Bot Zalo" page; nothing here is public data.
 */
const ackSchema = z.object({
  kind: z.enum(["entry_link", "board_post", "reminder", "td_purchase", "logo_zip", "code_zip", "room_sheet"]),
  id: z.string().min(1).max(100),
  error: z.string().max(300).optional(),
});
const uid = z.string().regex(/^\d{3,25}$/);
const gid = z.string().regex(/^\d{1,25}$/);
const groupSchema = z.object({ groupId: gid, name: z.string().max(120).default("") });
const seenSchema = z.object({
  members: z.array(z.object({ uid, name: z.string().max(120).default(""), groupId: gid.optional() })).max(300).default([]),
  groups: z.array(groupSchema).max(200).default([]),
});
const registerSchema = z.object({ uid, name: z.string().max(120).default(""), groupId: gid, text: z.string().min(1).max(300) });
const joinSchema = z.object({ groupId: gid, uids: z.array(uid).min(1).max(100) });
const resolvedSchema = z.object({ id: z.string().uuid(), groupId: gid.optional(), name: z.string().max(120).optional(), link: z.string().max(200).refine((v) => ZALO_GROUP_LINK.test(v)).optional(), error: z.string().max(200).optional() });
const claimSchema = z.object({
  groupId: gid,
  name: z.string().max(120).default(""),
  link: z.string().trim().max(200).refine((v) => !v || ZALO_GROUP_LINK.test(v)).default(""),
  role: z.enum(["main", "command", "room", "score"]),
  /** for an ID/password box: "20H B1 25K" */
  text: z.string().max(80).default(""),
});

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/zalo-bot/$action")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const bot = await import("@/lib/zalo/bot.server");
        const auth = await bot.authBot(request);
        if (!auth) return json({ error: "unauthorized" }, 401);
        const { client, settings } = auth;
        const boards = await import("@/lib/zalo/boards.server");
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const origin = new URL(request.url).origin;
        try {
          switch (params.action) {
            case "hello": {
              const account = typeof body["account"] === "string" ? body["account"].slice(0, 80) : "";
              await client.from("bot_settings").update({ bot_account: account, last_seen_at: new Date().toISOString() }).eq("id", 1);
              return json({ ok: true });
            }
            case "config":
              return json(await bot.botConfig(client, settings, origin));
            case "login-qr": {
              // the bot is waiting for someone to scan its login QR: show it on the Bot Zalo page
              const b = z.object({
                image: z.string().max(2_000_000).regex(/^[A-Za-z0-9+/=]+$/).optional(),
                scanned: z.string().max(80).optional(),
                done: z.boolean().optional(),
              }).parse(body);
              const path = "login/qr.png";
              if (b.done) {
                await client.storage.from("zalo-outbox").remove([path]);
                await client.from("bot_settings").update({ login_state: {} }).eq("id", 1);
                return json({ ok: true });
              }
              const state = (settings.login_state && typeof settings.login_state === "object" ? settings.login_state : {}) as Record<string, unknown>;
              if (b.image) {
                const bytes = Uint8Array.from(atob(b.image), (c) => c.charCodeAt(0));
                if (bytes[0] !== 137 || bytes[1] !== 80) return json({ error: "bad image" }, 400);
                const { error } = await client.storage.from("zalo-outbox").upload(path, bytes, { contentType: "image/png", upsert: true });
                if (error) throw new Error("Không lưu được mã QR đăng nhập.");
                await client.from("bot_settings").update({ login_state: { at: new Date().toISOString() } }).eq("id", 1);
              } else if (b.scanned !== undefined) {
                await client.from("bot_settings").update({ login_state: { ...state, scanned: b.scanned || "?" } }).eq("id", 1);
              }
              return json({ ok: true });
            }
            case "relogin-done":
              await client.from("bot_settings").update({ relogin_requested_at: null }).eq("id", 1);
              return json({ ok: true });
            case "work":
              return json(await bot.botWork(client, origin, settings));
            case "seen": {
              const s = seenSchema.parse(body);
              await boards.touchGroups(client, s.groups);
              await boards.touchMembers(client, s.members);
              return json({ ok: true });
            }
            case "box-resolved":
              await boards.resolveBox(client, resolvedSchema.parse(body));
              return json({ ok: true });
            case "claim-box": {
              const c = claimSchema.parse(body);
              if (c.role === "main") {
                await boards.claimBox(client, { ...c, role: "main" });
                return json({ ok: true, text: "✅ Đã đặt box này làm BOX CHÍNH. Admin reply bill ở đây (VD: AT 13H B1 25K) để xếp team, bot gửi bảng ngay trong box này." });
              }
              if (c.role === "command") {
                await boards.claimBox(client, { ...c, role: "command" });
                return json({ ok: true, text: "✅ Đã đặt box này làm BOX LỆNH ADMIN. Gõ /autobang + giờ + bảng + giá để bật tự gửi, /stopautobang để dừng; /bang và /guiall vẫn gửi tay." });
              }
              if (c.role === "score") {
                await boards.claimBox(client, { ...c, role: "score" });
                return json({ ok: true, text: "✅ Đã đặt box này làm BOX TÍNH ĐIỂM. Mọi người gõ /td + ID game để tính điểm (dùng lượt miễn phí), /diemdanh mỗi ngày nhận thêm lượt, /luot xem số lượt." });
              }
              const b = parseBoxCommand(c.text, boards.templatesOf(settings));
              if (!b) return json({ ok: false, text: "Gõ đúng mẫu: /boxidmk 20H B1 25K (giờ, bảng, giá phòng)." });
              await boards.claimBox(client, { ...c, role: "room", kind: b.kind, slot: b.slot, boardNo: b.boardNo });
              return json({ ok: true, text: `✅ Đã đặt box này làm BOX ID-MK của ${slotClock(b.slot)} B${b.boardNo} ${KIND_LABEL[b.kind]}. Người đã đăng ký bảng đó xin vào box này sẽ được bot tự duyệt.` });
            }
            case "member-id": {
              const b = z.object({ uid, name: z.string().max(120).default("") }).parse(body);
              return json({ id: await boards.memberId(client, b.uid, b.name) });
            }
            case "register": {
              const m = registerSchema.parse(body);
              const r = await boards.registerFromReply(client, settings, m);
              // a newly registered team earns free scoring turns for the member who sent the bill
              let notice = "";
              if (r.result === "ok" && "kind" in r && r.added && r.kind) {
                const td = await import("@/lib/scoring/td.server");
                const { teamKey } = await import("@/lib/live-match/standings");
                const bal = await td.tdRegisterTurns(client, m.uid, m.name, r.kind, `reg:${r.boardId}:${teamKey(r.team)}`);
                if (bal !== null) notice = `🎟 +${r.kind === "giai" ? 8 : 4} lượt tính điểm miễn phí (đang có ${bal} lượt).`;
              }
              return json({ ...r, ...(notice ? { notice } : {}) });
            }
            case "cancel": {
              const m = z.object({ uid, name: z.string().max(120).default(""), groupId: gid, text: z.string().min(1).max(200) }).parse(body);
              return json(await boards.cancelFromReply(client, settings, m));
            }
            case "join":
              return json(await boards.joinRequests(client, origin, joinSchema.parse(body)));
            case "joined":
              return json(await boards.joinedMembers(client, origin, joinSchema.parse(body)));
            case "replace":
              return json(await boards.replaceFromReply(client, settings, registerSchema.parse(body)));
            case "delete-slot":
              return json(await boards.deleteSlotByCommand(client, settings, z.object({ groupId: gid, text: z.string().min(1).max(200) }).parse(body)));
            case "virtual-slots":
              return json(await boards.virtualSlotsFromCommand(client, settings, z.object({ groupId: gid, text: z.string().min(1).max(300) }).parse(body)));
            case "them":
              return json(await boards.addTeamsFromCommand(client, settings, z.object({ groupId: gid, text: z.string().min(1).max(1000) }).parse(body)));
            case "bang":
              return json(await boards.broadcastBoardByCommand(client, settings, gid.parse(body["groupId"]), z.string().max(80).parse(body["text"])));
            case "guiall":
            case "xoabang":
              return json(await boards.bulkBoardCommand(client, settings, gid.parse(body["groupId"]), z.string().min(1).max(1000).parse(body["text"]), params.action === "xoabang"));
            case "autobang":
            case "stopautobang":
              return json(await boards.autoBoardCommand(client, settings, gid.parse(body["groupId"]), z.string().min(1).max(1000).parse(body["text"]), params.action === "autobang"));
            case "link": {
              const b = z.object({ uid }).parse(body);
              return json({ messages: await boards.resendLinks(client, origin, b.uid) });
            }
            case "slot":
              return json({ text: await boards.seatsText(client) });
            case "td-start": {
              const td = await import("@/lib/scoring/td.server");
              const b = z.object({ groupId: gid.optional(), uid, name: z.string().max(120).default(""), admin: z.boolean().default(false), text: z.string().max(400) }).parse(body);
              return json(await td.tdStart(client, origin, b));
            }
            case "td-pick": {
              const td = await import("@/lib/scoring/td.server");
              const b = z.object({ id: z.string().uuid(), uid, admin: z.boolean().default(false), text: z.string().max(80) }).parse(body);
              return json(await td.tdPick(client, origin, b));
            }
            case "td-prefetch": {
              // sent by the bot right after the slot menu: fetch the day's matches while the member picks
              const td = await import("@/lib/scoring/td.server");
              const b = z.object({ id: z.string().uuid() }).parse(body);
              return json(await td.tdPrefetch(client, b.id));
            }
            case "td-base": {
              // the fixed layer of the /td picture (backdrop + advert) so the bot can draw it ahead of time
              const td = await import("@/lib/scoring/td.server");
              return json(await td.tdBaseLayer(client, origin));
            }
            case "td-checkin": {
              const td = await import("@/lib/scoring/td.server");
              const b = z.object({ uid, name: z.string().max(120).default(""), groupId: gid.optional() }).parse(body);
              return json(await td.tdCheckin(client, b.uid, b.name));
            }
            case "td-turns": {
              const td = await import("@/lib/scoring/td.server");
              const b = z.object({ uid }).parse(body);
              return json({ text: `🎟 Bạn đang có ${await td.turnsOf(client, b.uid)} lượt tính điểm miễn phí.\n/diemdanh mỗi ngày +3 · đăng ký phòng thường +4 · phòng giải +8 · /mualuot mua thêm 10K = 100 lượt` });
            }
            case "td-grant": {
              // the bot only sends this for a group admin's "/congluot N" reply
              const td = await import("@/lib/scoring/td.server");
              const b = z.object({ uid, name: z.string().max(120).default(""), delta: z.number().int().min(-500).max(500).refine((n) => n !== 0), ref: z.string().min(1).max(120) }).parse(body);
              const r = await td.tdAdminGrant(client, b);
              if (b.delta > 0 && !r.repeated) await td.tdSettleLatestPurchase(client, b.uid);
              const who = b.name || "bạn";
              if (r.repeated) return json({ text: `ℹ️ Lệnh này đã được xử lý rồi. ${who} đang có ${r.balance} lượt.` });
              return json({ text: b.delta > 0 ? `✅ Admin đã cộng ${b.delta} lượt tính điểm cho ${who}.\n🎟 Đang có ${r.balance} lượt.` : `✅ Admin đã trừ ${-b.delta} lượt của ${who}.\n🎟 Còn ${r.balance} lượt.` });
            }
            case "td-buy": {
              const td = await import("@/lib/scoring/td.server");
              const b = z.object({ uid, name: z.string().max(120).default(""), groupId: gid.optional(), packs: z.number().int().min(1).max(10).default(1) }).parse(body);
              return json(await td.tdBuyStart(client, b));
            }
            case "td-bill": {
              const td = await import("@/lib/scoring/td.server");
              const b = z.object({ uid, url: z.string().url().max(1000) }).parse(body);
              return json(await td.tdBuyBill(client, b));
            }
            case "tongtran": {
              const slot = z.string().max(10).nullable().default(null).parse(body["slot"] ?? null);
              const groupId = gid.optional().parse(body["groupId"] ?? undefined);
              return json(await boards.tongTran(client, slot, groupId));
            }
            case "ack": {
              const a = ackSchema.parse(body);
              if (a.kind === "logo_zip" || a.kind === "code_zip" || a.kind === "room_sheet") await (await import("@/lib/registration/archives.server")).ackArchive(client, z.string().uuid().parse(a.id), a.kind);
              else if (a.kind === "td_purchase") await (await import("@/lib/scoring/td.server")).tdAckPurchase(client, a.id);
              else if (a.kind === "entry_link") await boards.ackLink(client, a.id);
              else if (a.kind === "reminder") await boards.ackReminder(client, a.id);
              else await boards.ackBoardPost(client, a.id, a.error);
              return json({ ok: true });
            }
            default:
              return json({ error: "unknown action" }, 404);
          }
        } catch (e) {
          if (e instanceof z.ZodError) return json({ error: "bad request" }, 400);
          console.error("zalo-bot", params.action, e);
          return json({ error: e instanceof Error ? e.message : "server error" }, 500);
        }
      },
    },
  },
});
