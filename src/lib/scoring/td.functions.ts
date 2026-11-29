import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { parseTdDrop, parseTdReply, tdDayRange } from "./td";

async function admin() {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Admin: the same computation the bot runs — game ID + window → team totals and the picture. */
export const computeScoresFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ gameId: z.string().regex(/^\d{5,15}$/, "ID game gồm 5–15 chữ số"), window: z.string().trim().min(1).max(40), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), drop: z.string().trim().max(40).default(""), cpr: z.number().int().min(1).max(9999).nullable().default(null) }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { loadTimeSlots } = await import("@/lib/time-slots/time-slots.functions");
    const slots = await loadTimeSlots();
    const w = parseTdReply(data.window, slots);
    if (!w) throw new Error("Chọn số khung giờ hoặc ghi khung tuỳ chọn, VD: 12h30 14h50.");
    // the chosen day's window (a window past midnight ends the next day)
    const range = tdDayRange(data.day, w);
    const { computeTd, boardSvg, promoOf, slotLabel } = await import("./td.server");
    const { getRequest } = await import("@tanstack/react-start/server");
    const [c, promo] = await Promise.all([computeTd(client, data.gameId, range, data.drop ? parseTdDrop(data.drop) : [], null, slotLabel(w.label, slots), data.cpr), promoOf(client, slots)]);
    const dayLabel = data.day.split("-").reverse().join("/");
    return { label: w.label, matches: c.matches, skipped: c.skipped, dropped: c.dropped, rows: c.rows, cpr: c.cpr, svg: boardSvg(new URL(getRequest().url).origin, c, slotLabel(w.label, slots), dayLabel, promo, slots.map((x) => x.code)) };
  });

/** Admin: is a Garena session set, and whose is it (the value itself never leaves the server). */
export const garenaStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const client = await admin();
  const { garenaCookie, garenaPlayer } = await import("./garena.server");
  const { data } = await client.from("bot_settings").select("garena_cookie").eq("id", 1).maybeSingle();
  const source = data?.garena_cookie ? ("web" as const) : process.env["GARENA_COOKIE"] ? ("secret" as const) : null;
  if (!source) return { source, player: null, error: null };
  try { return { source, player: await garenaPlayer(await garenaCookie(client)), error: null }; }
  catch (e) { return { source, player: null, error: e instanceof Error ? e.message : "Phiên không dùng được." }; }
});

/** Admin: paste a new Garena session (the whole Cookie header from congdong.ff.garena.vn); empty = clear. */
export const saveGarenaCookieFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ cookie: z.string().trim().max(8000) }))
  .handler(async ({ data }) => {
    const client = await admin();
    const cookie = data.cookie.replace(/^cookie:\s*/i, "").replace(/[\r\n]+/g, " ").trim();
    if (cookie) {
      const { garenaPlayer } = await import("./garena.server");
      const player = await garenaPlayer(cookie).catch(() => null);
      if (!player) throw new Error("Phiên này không đăng nhập được Garena. Đăng nhập lại congdong.ff.garena.vn rồi chép Cookie mới.");
    }
    const { getSettings } = await import("@/lib/zalo/bot.server");
    await getSettings(client);
    const { error } = await client.from("bot_settings").update({ garena_cookie: cookie }).eq("id", 1);
    if (error) throw new Error("Không lưu được phiên Garena.");
    return { ok: true };
  });

/** Admin: members' scoring turns (newest change first), optionally filtered by name or Zalo ID. */
export const listTurnsFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ q: z.string().trim().max(80).default("") }))
  .handler(async ({ data }) => {
    const client = await admin();
    let query = client.from("td_credits").select("uid, name, balance, updated_at").order("updated_at", { ascending: false }).limit(40);
    if (data.q) query = /^\d+$/.test(data.q) ? query.eq("uid", data.q) : query.ilike("name", `%${data.q.replace(/[%_]/g, "")}%`);
    const { data: rows, error } = await query;
    if (error) throw new Error("Không tải được danh sách lượt.");
    return rows ?? [];
  });

/** Admin: add (bought pack, prize) or take away turns by hand. */
export const grantTurnsFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ uid: z.string().regex(/^\d{3,30}$/, "Zalo ID chỉ gồm chữ số"), delta: z.number().int().min(-500).max(500).refine((n) => n !== 0, "Nhập số lượt khác 0") }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { tdAdminGrant } = await import("./td.server");
    return tdAdminGrant(client, { uid: data.uid, name: "", delta: data.delta, ref: `web:${crypto.randomUUID()}` });
  });

/** Admin: purchases of turns (waiting ones first) with the member's bill photo. */
export const listPurchasesFn = createServerFn({ method: "POST" }).handler(async () => {
  const client = await admin();
  const { data, error } = await client.from("td_purchases").select("id, uid, name, code, packs, turns, amount_k, bill_url, status, created_at, decided_at").order("created_at", { ascending: false }).limit(60);
  if (error) throw new Error("Không tải được giao dịch.");
  const rows = data ?? [];
  return [...rows.filter((r) => r.status === "pending"), ...rows.filter((r) => r.status !== "pending").slice(0, 20)];
});

/** Admin: "Xác nhận" adds the bought turns to that member (once); "Từ chối" closes it. The bot tells them in their box. */
export const decidePurchaseFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), ok: z.boolean() }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { tdDecidePurchase } = await import("./td.server");
    return tdDecidePurchase(client, data.id, data.ok);
  });
