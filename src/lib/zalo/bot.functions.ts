import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Json } from "@/integrations/supabase/types";
import { slotCodeSchema } from "@/lib/time-slots/time-slots";

import { payInfoSettings, payTdSettings } from "../../../zalo-bot/guard.mjs";

async function admin() {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  return import("./bot.server");
}

/** Admin: bot key, heartbeat and the admin Zalo IDs (Bot Zalo page). */
export const getBotStatusFn = createServerFn({ method: "POST" }).handler(async () => {
  const bot = await admin();
  const client = await bot.db();
  const s = await bot.getSettings(client);
  // login QR the bot uploaded while waiting for a scan (valid for a few minutes)
  const ls = (s.login_state && typeof s.login_state === "object" && !Array.isArray(s.login_state) ? s.login_state : {}) as { at?: string; scanned?: string };
  let loginQr: { url: string; at: string; scanned: string } | null = null;
  if (ls.at && Date.now() - new Date(ls.at).getTime() < 5 * 60_000) {
    const url = (await client.storage.from("zalo-outbox").createSignedUrl("login/qr.png", 600)).data?.signedUrl;
    if (url) loginQr = { url, at: ls.at, scanned: ls.scanned ?? "" };
  }
  return { botKey: s.bot_key, lastSeenAt: s.last_seen_at, botAccount: s.bot_account, adminIds: s.admin_zalo_ids ?? [], reloginRequested: !!s.relogin_requested_at, loginQr };
});

/** Admin: ask the running bot to log out of its Zalo account and show a new login QR (or cancel that). */
export const requestReloginFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ cancel: z.boolean().default(false) }))
  .handler(async ({ data }) => {
    const bot = await admin();
    const client = await bot.db();
    await bot.getSettings(client);
    const { error } = await client.from("bot_settings").update({ relogin_requested_at: data.cancel ? null : new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error("Không gửi được yêu cầu cho bot.");
    return { ok: true };
  });

/**
 * Admin: the two payment QR codes the bot sends when someone types qr / mã / stk —
 * one for the Custom boxes (main + ID-MK boxes, private chat), one for the scoring box (/td, /mualuot).
 */
export const getPayInfoFn = createServerFn({ method: "POST" }).handler(async () => {
  const bot = await admin();
  const client = await bot.db();
  const s = await bot.getSettings(client);
  const pay = payInfoSettings(s.pay_info);
  const td = payTdSettings(s.pay_info);
  const { getRequest } = await import("@tanstack/react-start/server");
  const origin = new URL(getRequest().url).origin;
  return {
    keywords: pay.keywords,
    cooldownSec: pay.cooldownSec,
    custom: { enabled: pay.enabled, text: pay.text, image: pay.image, imageUrl: await bot.payImageUrl(client, pay.image, origin) },
    td: { enabled: td.enabled, text: td.text, image: td.image, imageUrl: await bot.payImageUrl(client, td.image, origin) },
  };
});

const IMAGE_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export const savePayInfoFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    kind: z.enum(["custom", "td"]),
    enabled: z.boolean(),
    keywords: z.array(z.string().trim().min(1).max(30)).min(1, "Cần ít nhất 1 từ khoá.").max(20).optional(),
    text: z.string().max(1500),
    cooldownSec: z.number().int().min(0).max(600).optional(),
    /** "default" | "none" | "keep" | data URL of a new picture */
    image: z.union([z.enum(["default", "none", "keep"]), z.string().max(8_000_000).regex(IMAGE_RE, "Ảnh phải là PNG, JPG hoặc WebP.")]),
  }))
  .handler(async ({ data }) => {
    const bot = await admin();
    const client = await bot.db();
    const s = await bot.getSettings(client);
    const raw = (s.pay_info && typeof s.pay_info === "object" && !Array.isArray(s.pay_info) ? s.pay_info : {}) as Record<string, Json>;
    const custom = payInfoSettings(raw);
    const td = payTdSettings(raw);
    const before = data.kind === "td" ? td.image : custom.image;
    let image = data.image === "keep" ? before : data.image;
    if (data.image.startsWith("data:")) {
      const [, ext] = data.image.match(IMAGE_RE)!;
      const bytes = Uint8Array.from(atob(data.image.split(",")[1]!), (c) => c.charCodeAt(0));
      if (bytes.length > 5_000_000) throw new Error("Ảnh quá lớn (tối đa 5MB).");
      image = `pay/${data.kind === "td" ? "qr-td" : "qr"}-${Date.now()}.${ext === "jpeg" ? "jpg" : ext}`;
      const { error } = await client.storage.from("zalo-outbox").upload(image, bytes, { contentType: `image/${ext}` });
      if (error) throw new Error("Không tải được ảnh QR lên.");
    }
    const next: Record<string, Json> = {
      enabled: custom.enabled, keywords: data.keywords ?? custom.keywords, text: custom.text, cooldownSec: data.cooldownSec ?? custom.cooldownSec, image: custom.image,
      td: { enabled: td.enabled, text: td.text, image: td.image },
    };
    if (data.kind === "td") next["td"] = { enabled: data.enabled, text: data.text, image };
    else Object.assign(next, { enabled: data.enabled, text: data.text, image });
    const { error } = await client.from("bot_settings").update({ pay_info: next, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error("Không lưu được.");
    // the other QR may still use the old picture
    const stillUsed = data.kind === "td" ? custom.image : td.image;
    if (before.startsWith("pay/") && before !== image && before !== stillUsed) await client.storage.from("zalo-outbox").remove([before]);
    return { ok: true };
  });

export const saveAdminIdsFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ adminIds: z.array(z.string().trim().regex(/^\d{5,25}$/, "ID Zalo chỉ gồm chữ số (lấy bằng lệnh /id)")).max(20) }))
  .handler(async ({ data }) => {
    const bot = await admin();
    const client = await bot.db();
    await bot.getSettings(client);
    const { error } = await client.from("bot_settings").update({ admin_zalo_ids: [...new Set(data.adminIds)], updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error("Không lưu được ID admin.");
    return { ok: true };
  });

/** Admin: replace the bot key (the old one stops working at once). */
export const rotateBotKeyFn = createServerFn({ method: "POST" }).handler(async () => {
  const bot = await admin();
  const client = await bot.db();
  await bot.getSettings(client);
  const { error } = await client.from("bot_settings").update({ bot_key: bot.randomKey() }).eq("id", 1);
  if (error) throw new Error("Không đổi được mã.");
  return { ok: true };
});

const PNG_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
/**
 * Admin (live editor): save the overall table + overall MVP pictures of a room. They wait until an
 * admin types /tongtran in a Zalo box; the bot then posts them in that box.
 */
export const queueRoomBoardsFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    slot: slotCodeSchema,
    playedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    text: z.string().max(2000),
    images: z.array(z.string().max(8_000_000).regex(PNG_RE)).min(1).max(3),
    auto: z.boolean().default(false),
  }))
  .handler(async ({ data }) => {
    const bot = await admin();
    const client = await bot.db();
    const paths: string[] = [];
    for (const [i, url] of data.images.entries()) {
      const bytes = Uint8Array.from(atob(url.split(",")[1]!), (c) => c.charCodeAt(0));
      if (bytes[0] !== 137 || bytes[1] !== 80) throw new Error("Ảnh không hợp lệ.");
      const path = `${data.playedOn}/${data.slot}-${Date.now()}-${i}.png`;
      const { error } = await client.storage.from("zalo-outbox").upload(path, bytes, { contentType: "image/png", upsert: true });
      if (error) throw new Error("Không tải được ảnh lên.");
      paths.push(path);
    }
    await client.from("bot_outbox").delete().eq("played_on", data.playedOn).eq("time_slot", data.slot).is("sent_at", null);
    const { error } = await client.from("bot_outbox").insert({ played_on: data.playedOn, time_slot: data.slot, text: data.text, images: paths as unknown as Json, hold: true });
    if (error) throw new Error("Không lưu được ảnh cho bot.");
    return { queued: true, held: true };
  });
