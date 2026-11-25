/**
 * congdong.ff.garena.vn "Tính điểm" API (the organiser's Garena session): find a player's custom
 * matches in a time range, then read each match's team ranks. Server only — the session cookie
 * comes from the admin web (bot settings) or the GARENA_COOKIE secret and never reaches a browser.
 */
import type { supabaseAdmin } from "@/integrations/supabase/client.server";

import type { GarenaMatch, GarenaRank } from "./td";

type Client = typeof supabaseAdmin;
const BASE = "https://congdong.ff.garena.vn/league-score-api";

export class GarenaSessionError extends Error {}

/** The session cookie: the one an admin pasted on the web wins over the project secret. */
export async function garenaCookie(client: Client): Promise<string> {
  const { data } = await client.from("bot_settings").select("garena_cookie").eq("id", 1).maybeSingle();
  const saved = (data?.garena_cookie ?? "").trim();
  return saved || (process.env["GARENA_COOKIE"] ?? "").trim();
}

async function call<T>(cookie: string, path: string, body: unknown): Promise<T> {
  if (!cookie) throw new GarenaSessionError("Chưa có phiên đăng nhập Garena. Admin dán phiên mới ở trang Bot Zalo trên web.");
  const res = await fetch(`${BASE}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      accept: "application/json, text/plain, */*",
      "content-type": "application/json",
      cookie,
      origin: "https://congdong.ff.garena.vn",
      referer: "https://congdong.ff.garena.vn/tinh-diem",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    redirect: "manual",
  });
  if (res.status === 401 || res.status === 403 || (res.status >= 300 && res.status < 400)) throw new GarenaSessionError("Phiên đăng nhập Garena đã hết hạn. Admin dán phiên mới ở trang Bot Zalo trên web.");
  const text = await res.text();
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error(`Garena trả dữ liệu lạ (${res.status}).`); }
  if (!res.ok) {
    const msg = (data as { message?: string; error?: string } | null)?.message ?? (data as { error?: string } | null)?.error;
    if (/login|đăng nhập|unauth/i.test(String(msg ?? ""))) throw new GarenaSessionError("Phiên đăng nhập Garena đã hết hạn. Admin dán phiên mới ở trang Bot Zalo trên web.");
    throw new Error(msg ? `Garena: ${msg}` : `Garena lỗi ${res.status}.`);
  }
  return data as T;
}

/** Who the session belongs to (to check a pasted cookie). */
export async function garenaPlayer(cookie: string): Promise<{ accountId: string; nickName: string } | null> {
  const r = await call<{ player?: { accountId?: number | string; nickName?: string } }>(cookie, "/player/get", undefined);
  return r.player?.accountId ? { accountId: String(r.player.accountId), nickName: r.player.nickName ?? "" } : null;
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" && !/^\d+$/.test(v) ? Date.parse(v) / 1000 : Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n > 1e12 ? n / 1000 : n) : null;
};

/** Custom matches the player played between two unix times (seconds). */
export async function findMatches(cookie: string, accountId: string, start: number, end: number): Promise<{ id: string; startTime: number | null }[]> {
  const r = await call<{ matches?: Record<string, unknown>[] | null }>(cookie, "/player/find-match", { accountId, startTime: start, endTime: end });
  return (r.matches ?? [])
    .map((m) => ({ id: String(m["id"] ?? m["matchId"] ?? ""), startTime: num(m["startTime"] ?? m["start_time"] ?? m["createdAt"] ?? m["time"]) }))
    .filter((m) => /^\d+$/.test(m.id));
}

/** One match's team ranks. */
export async function matchDetail(cookie: string, id: string, startTime: number | null): Promise<GarenaMatch> {
  const r = await call<{ match?: { ranks?: GarenaRank[]; startTime?: unknown } | null; matchDetail?: { ranks?: GarenaRank[] } | null }>(cookie, "/match", { matchId: id });
  const m = r.match ?? r.matchDetail ?? null;
  if (!m) throw new Error(`Không đọc được trận ${id}.`);
  return { id, startTime: startTime ?? num((m as { startTime?: unknown }).startTime), ranks: Array.isArray(m.ranks) ? m.ranks : [] };
}
