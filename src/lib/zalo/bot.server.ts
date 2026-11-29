/**
 * Server side of the Zalo bot: the settings row (bot key, admin Zalo IDs, board templates), the
 * key check for the bot program on the VPS, what the bot needs to run and its work queue.
 * Every table here is service-role only (RLS on, no policies).
 */
import { vnDate } from "@/lib/honors/honors";

import payQrAsset from "@/assets/zalo/at-pay-qr.jpg.asset.json";

import { guardSettings, payInfoSettings, payTdSettings } from "../../../zalo-bot/guard.mjs";

import { automaticBoardWork, boardPosts, boardsToday, listBoxes, pendingLinks, reminderWork } from "./boards.server";

export async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
type Client = Awaited<ReturnType<typeof db>>;

export function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function getSettings(client: Client) {
  const { data } = await client.from("bot_settings").select("*").eq("id", 1).maybeSingle();
  if (data) return data;
  const { data: created, error } = await client.from("bot_settings").upsert({ id: 1, bot_key: randomKey(), sepay_key: randomKey() }, { onConflict: "id", ignoreDuplicates: true }).select("*").maybeSingle();
  if (created) return created;
  const { data: again } = await client.from("bot_settings").select("*").eq("id", 1).single();
  if (!again) throw new Error(error?.message ?? "Không tạo được cài đặt bot.");
  return again;
}

/** Constant-time compare so the key cannot be guessed byte by byte. */
function sameSecret(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
/** Bot requests carry `Authorization: Bearer <bot key>` (shown to the admin on the Bot Zalo page). */
export async function authBot(request: Request) {
  const client = await db();
  const settings = await getSettings(client);
  const got = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!sameSecret(got, settings.bot_key)) return null;
  return { client, settings };
}

/** Where the payment QR picture is: the bundled one, an uploaded one (signed link) or none. */
export async function payImageUrl(client: Client, image: string, origin: string) {
  if (image === "none") return null;
  if (image === "default") return new URL(payQrAsset.url, origin).toString();
  return (await client.storage.from("zalo-outbox").createSignedUrl(image, 3 * 3600)).data?.signedUrl ?? null;
}

/** What the bot needs to run: admins, the boxes (main + ID/password), today's boards and the payment QR. */
export async function botConfig(client: Client, settings: Awaited<ReturnType<typeof getSettings>>, origin: string) {
  const pay = payInfoSettings(settings.pay_info);
  const payTd = payTdSettings(settings.pay_info);
  const boxes = await listBoxes(client);
  const boards = await boardsToday(client);
  return {
    today: vnDate(),
    adminIds: settings.admin_zalo_ids ?? [],
    guard: guardSettings(settings.guard),
    // imageKey changes when the picture changes, so the bot knows to download it again
    pay: { enabled: pay.enabled, keywords: pay.keywords, text: pay.text, cooldownSec: pay.cooldownSec, imageKey: pay.image, imageUrl: await payImageUrl(client, pay.image, origin) },
    // second QR for the scoring box (/td, /mualuot); keywords and cooldown are shared with the one above
    payTd: { enabled: payTd.enabled, text: payTd.text, imageKey: payTd.image, imageUrl: await payImageUrl(client, payTd.image, origin) },
    boxes: boxes.map((b) => ({ id: b.id, role: b.role, name: b.name, link: b.link, groupId: b.group_id, kind: b.kind, slot: b.time_slot, boardNo: b.board_no, enabled: b.enabled })),
    boards: boards.map((b) => ({ id: b.id, kind: b.kind, slot: b.time_slot, boardNo: b.board_no })),
    // boxes the admin switched off on the web: the bot ignores everything there
    disabledGroups: ((await client.from("zalo_groups").select("group_id").eq("enabled", false)).data ?? []).map((g) => g.group_id),
  };
}

/** Work for the bot: boards the admin asked to post again, team links not delivered yet. */
export async function botWork(client: Client, origin: string, settings: Awaited<ReturnType<typeof getSettings>>) {
  await client.from("bot_settings").update({ last_seen_at: new Date().toISOString() }).eq("id", 1);
  await automaticBoardWork(client, settings);
  return {
    archives: await (await import("@/lib/registration/archives.server")).archiveWork(client).catch((error: unknown) => {
      console.error("registration-archives", error);
      return [];
    }),
    reminders: await reminderWork(client, guardSettings(settings.guard).remindBeforeMin),
    boardPosts: await boardPosts(client),
    entryLinks: await pendingLinks(client, origin),
    tdNotices: await (await import("@/lib/scoring/td.server")).tdPurchaseNotices(client),
    // admin pressed "Đổi tài khoản bot": forget the Zalo session and show a new login QR
    relogin: !!settings.relogin_requested_at,
  };
}
