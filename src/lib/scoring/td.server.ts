/**
 * Server side of the "/td" scoring command: who may use it in which box, free turns, the request
 * row, and the whole computation (Garena find-match by game ID → match details → team totals →
 * picture). The bot only relays messages; nothing here trusts what a Zalo member typed beyond the
 * game ID and the time window.
 */
import type { supabaseAdmin } from "@/integrations/supabase/client.server";
import { loadTimeSlots } from "@/lib/time-slots/time-slots.functions";
import { tdTeamResolver, type TdSavedTeam } from "./td-team-identity";
import { vnDate } from "@/lib/honors/honors";


import { findMatches, garenaCookie, GarenaSessionError, matchDetail } from "./garena.server";
import { aggregateTd, buyQuote, matchWinner, dropMatches, evaluateChampionRush, markChampionRush, noTurnsText, parseTdGameId, parseTdOptions, parseTdReply, tdAccess, tdBoxWindow, tdDayRange, tdDropLabel, tdMenu, tdOptionDay, tdTextTable, tdWindowRange, TD_MAX_DAYS_BACK, TD_TURNS, type GarenaMatch, type TdBoxRole, type TdCprResult, type TdOptions, type TdTeam, type TdWindow } from "./td";
import { TDB_FONTS, TDB_MAPS, tdBoardLayers, tdBoardSvg, type TdMapCard, type TdPromo } from "./td-board";
import { parseTemplates } from "@/lib/zalo/boards";
import type { TimeSlotDef } from "@/lib/time-slots/time-slots";

type Client = typeof supabaseAdmin;
const MAX_MATCHES = 12;

export const TD_FONTS = TDB_FONTS.map(([, url]) => url);

async function boxInfo(client: Client, groupId: string | undefined): Promise<{ role: TdBoxRole; slot: string | null }> {
  if (!groupId) return { role: null, slot: null };
  const { data } = await client.from("zalo_boxes").select("role, time_slot").eq("group_id", groupId).eq("enabled", true).maybeSingle();
  return { role: (data?.role as TdBoxRole) ?? null, slot: data?.time_slot ?? null };
}
const boxRole = async (client: Client, groupId: string | undefined) => (await boxInfo(client, groupId)).role;

export async function turnsOf(client: Client, uid: string): Promise<number> {
  const { data } = await client.from("td_credits").select("balance").eq("uid", uid).maybeSingle();
  return data?.balance ?? 0;
}

/**
 * "/td <game ID>": checks the box and the member's turns and stores the request. In an ID-MK box
 * with a time slot it scores that slot right away (13H box → 13:00-15:00); elsewhere it answers
 * with the slot menu.
 */
export async function tdStart(client: Client, origin: string, m: { groupId?: string | undefined; uid: string; name: string; text: string; admin: boolean }) {
  const box = await boxInfo(client, m.groupId);
  const access = tdAccess(box.role, m.admin);
  if (!access.ok) return { ok: false as const, text: access.text };
  const gameId = parseTdGameId(m.text);
  if (!gameId) return { ok: false as const, text: TD_USAGE };
  const opts = parseTdOptions(m.text);
  const day = tdOptionDay(opts, vnDate());
  if (!day) return { ok: false as const, text: `⚠️ Ngày không hợp lệ: chỉ tính được hôm nay và ${TD_MAX_DAYS_BACK} ngày trước.\n\n${TD_USAGE}` };
  const [turns, slots] = await Promise.all([access.paid ? turnsOf(client, m.uid) : Promise.resolve(1), loadTimeSlots()]);
  if (turns <= 0) return { ok: false as const, noTurns: true, text: noTurnsText() };
  const past = day !== vnDate();
  const { data, error } = await client
    .from("score_requests")
    .insert({ group_id: m.groupId ?? null, game_id: gameId, requester_uid: m.uid, requester_name: m.name.slice(0, 80), ids: [], window_start: "00:00", window_end: "00:00", day: past ? ddmmyyyy(day) : "", result: { opts: { ...opts, day: past ? day : null } } as never })
    .select("id")
    .single();
  if (error || !data) throw new Error("Không tạo được yêu cầu tính điểm.");
  const fixed = box.role === "room" ? tdBoxWindow(box.slot, slots) : null;
  if (fixed) return { ...(await tdRun(client, origin, { id: data.id, uid: m.uid, admin: m.admin }, fixed, slots)), id: data.id };
  return { ok: true as const, id: data.id, paid: access.paid, text: tdMenu(slots, gameId, { day: past ? ddmmyyyy(day) : null, drop: opts.drop, cpr: opts.cpr }) };
}

/** How to use /td (sent when the ID is missing or a day is wrong). */
export const TD_USAGE = [
  "Gõ /td + ID game của bạn (ID của 1 người trong team đã đánh).",
  "VD: /td 1234567890",
  "",
  "➕ Thêm sau ID (tuỳ chọn):",
  "• hqua → tính trận hôm qua · hkia → hôm kia · 3ngay → 3 ngày trước · 20/11 → ngày 20/11",
  "• xoa2 → chỉ bỏ trận 2 · xoa1,2 → bỏ trận 1 và 2 · xoa2-4 → bỏ trận 2, 3, 4",
  "• cpr55 → Champion Rush mốc 55 (đổi số tuỳ ý): đủ mốc kích hoạt, BOOYAH trận sau vô địch",
  "VD: /td 1234567890 hqua xoa1 cpr55",
].join("\n");

/** Room prices, prizes and slots shown at the bottom of the picture (admin's board templates + slot list). */
async function promoOf(client: Client, slots: TimeSlotDef[]): Promise<TdPromo> {
  const { data } = await client.from("bot_settings").select("board_templates").eq("id", 1).maybeSingle();
  const t = parseTemplates(data?.board_templates);
  const fallback = slots.map((s) => s.code);
  const list = (v: string) => { const l = v.split(/\s*[-–,·|]\s*/).map((x) => x.trim()).filter(Boolean).slice(0, 12); return l.length ? l : fallback; };
  return {
    giai: { fee: t.giai.fee || `${t.giai.price}K/TEAM`, price: t.giai.price, prizes: t.giai.prizes, slots: list(t.giai.slots) },
    thuong: { fee: t.thuong.fee || `${t.thuong.price}K/TEAM`, price: t.thuong.price, prizes: t.thuong.prizes, slots: list(t.thuong.slots) },
  };
}

/** Both registration links feed the same scoring identity lookup; newest registrations first. */
async function loadTeams(client: Client) {
  const [profiles, entries] = await Promise.all([
    client.from("team_submissions").select("id, display_name, logo_url, members, updated_at").eq("revoked", false).order("updated_at", { ascending: false }).limit(3000),
    client.from("logo_entries").select("id, board_id, team_name, game_ids, logo_path, logo_boards(time_slot)").order("updated_at", { ascending: false }).limit(3000),
  ]);
  if (profiles.error || entries.error) throw new Error("Không tải được tên và logo đã đăng ký.");
  const list: TdSavedTeam[] = (entries.data ?? []).map((t) => ({ key: t.id, name: t.team_name, logoPath: t.logo_path, ids: t.game_ids, boardId: t.board_id, slot: t.logo_boards?.time_slot ?? null }));
  for (const t of profiles.data ?? []) {
    const ids = (Array.isArray(t.members) ? t.members as { gameId?: unknown }[] : []).flatMap((m) => typeof m?.gameId === "string" ? [m.gameId] : []);
    list.push({ key: t.id, name: t.display_name, logoPath: t.logo_url, ids, boardId: null, slot: null });
  }
  return list;
}
async function attachTeams(client: Client, rows: TdTeam[], list: TdSavedTeam[], gameId: string, slot: string | null) {
  if (!rows.length) return;
  const resolve = tdTeamResolver(list, gameId, slot);
  const paths: { row: TdTeam; path: string }[] = [];
  for (const r of rows) {
    const t = resolve(r);
    if (!t) continue;
    if (t.name) r.name = t.name;
    if (t.logoPath) paths.push({ row: r, path: t.logoPath });
  }
  if (!paths.length) return;
  const { data: signed, error } = await client.storage.from("team-logos").createSignedUrls(paths.map((p) => p.path), 3600);
  if (error) throw new Error("Không tải được logo đã đăng ký.");
  (signed ?? []).forEach((s, i) => { const p = paths[i]; if (s.signedUrl && p) p.row.logo = s.signedUrl; });
}

async function mapLimit<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]!); }
  }));
  return out;
}

export interface TdComputed { rows: TdTeam[]; matches: number; matchIds: string[]; skipped: number; found: number; dropped: number[]; maps: TdMapCard[]; cpr: TdCprResult | null }

/** Matches of the whole day fetched while the member was reading the slot menu (see tdPrefetch). */
export interface TdPrefetched { found: { id: string; startTime: number | null }[]; matches: GarenaMatch[] }

/** The prefetched matches that fall in one window, or null when the prefetch cannot answer it. */
export function prefetchedIn(pre: TdPrefetched, range: { start: number; end: number }) {
  if (pre.found.some((m) => m.startTime === null)) return null; // cannot place them in a window
  return pre.found.filter((m) => m.startTime! >= range.start && m.startTime! <= range.end);
}

/** Finds the game ID's custom matches in the window and adds them up by team. */
export async function computeTd(client: Client, gameId: string, range: { start: number; end: number }, drop: number[] = [], pre?: TdPrefetched | null, slot: string | null = null, cprTarget: number | null = null): Promise<TdComputed> {
  // saved teams load while Garena answers
  const teamsP = loadTeams(client);
  teamsP.catch(() => {});
  const cookieP = garenaCookie(client);
  const inPre = pre ? prefetchedIn(pre, range) : null;
  const all = (inPre ?? (await findMatches(await cookieP, gameId, range.start, range.end))).sort((a, b) => (a.startTime ?? 0) - (b.startTime ?? 0)).slice(0, MAX_MATCHES);
  const ready = new Map((inPre ? pre!.matches : []).map((m) => [m.id, m]));
  const { kept: found, dropped } = dropMatches(all, drop);
  let skipped = 0;
  const details = await mapLimit(found, 8, async (m): Promise<GarenaMatch | null> => {
    const hit = ready.get(m.id);
    if (hit) return hit;
    const cookie = await cookieP;
    for (let attempt = 0; attempt < 2; attempt++) {
      try { return await matchDetail(cookie, m.id, m.startTime); }
      catch (e) { if (e instanceof GarenaSessionError) throw e; if (attempt) { skipped++; return null; } await new Promise((r) => setTimeout(r, 1200)); }
    }
    return null;
  });
  const fetched = details.filter((d): d is GarenaMatch => !!d && d.ranks.length > 0);
  const cpr = cprTarget ? evaluateChampionRush(fetched, cprTarget) : null;
  // A championship ends the race: any later matches returned by Garena are not counted.
  const matches = cpr?.championMatch ? fetched.slice(0, cpr.championMatch) : fetched;
  const teams = aggregateTd(matches);
  const rawRows = teams.slice(0, 15);
  const championTeam = cpr?.championKey ? teams.find((t) => t.key === cpr.championKey) : null;
  if (championTeam && !rawRows.includes(championTeam)) rawRows[14] = championTeam;
  // the BOOYAH team of each map card: a dropped (faulty) match is left out entirely, so the
  // remaining matches fill TRẬN 01–04 in play order
  const winners = matches.slice(0, TDB_MAPS).map((m) => matchWinner(m, teams));
  const extra = new Set<TdTeam>();
  for (const w of winners) if (w && !rawRows.includes(w)) extra.add(w);
  await attachTeams(client, [...rawRows, ...extra], await teamsP, gameId, slot);
  // names/logos read after attachTeams so the cards match the table
  const maps: TdMapCard[] = winners.map((w) => (w ? { booyah: { name: w.name, logo: w.logo } } : null));
  const rows = markChampionRush(rawRows, cpr);
  return { rows, matches: matches.length, matchIds: matches.map((m) => m.id), skipped, found: all.length, dropped, maps, cpr };
}

const ddmmyyyy = (iso: string) => iso.split("-").reverse().join("/");

/** The slot code of a window ("13:00-15:00" → "13H") so the picture rings it in the KHUNG GIỜ row. */
export const slotLabel = (label: string, slots: TimeSlotDef[]) => slots.find((x) => `${x.start}-${x.end}` === label)?.code ?? label;

/** `slots` = the admin slot codes for the KHUNG GIỜ row (the scored one is ringed). */
export function boardSvg(origin: string, c: Pick<TdComputed, "rows" | "matches" | "cpr"> & { dropped?: number[]; maps?: TdMapCard[] }, label: string, day: string, promo?: TdPromo, slots?: string[]) {
  return tdBoardSvg({ rows: c.rows, ...(c.maps ? { maps: c.maps } : {}), label, day, matches: c.matches, origin, dropped: c.dropped ?? [], ...(c.cpr ? { cpr: { target: c.cpr.target, championMatch: c.cpr.championMatch } } : {}), ...(promo ? { promo } : {}), ...(slots?.length ? { slots } : {}) });
}
export function boardLayers(origin: string, c: Pick<TdComputed, "rows" | "matches" | "cpr"> & { dropped?: number[]; maps?: TdMapCard[] }, label: string, day: string, promo?: TdPromo, slots?: string[]) {
  return tdBoardLayers({ rows: c.rows, ...(c.maps ? { maps: c.maps } : {}), label, day, matches: c.matches, origin, dropped: c.dropped ?? [], ...(c.cpr ? { cpr: { target: c.cpr.target, championMatch: c.cpr.championMatch } } : {}), ...(promo ? { promo } : {}), ...(slots?.length ? { slots } : {}) });
}
export { promoOf };

/** The fixed layer for the bot to draw before anyone asks (same promo as a real request). */
export async function tdBaseLayer(client: Client, origin: string) {
  const slots = await loadTimeSlots();
  const promo = await promoOf(client, slots);
  const { base, baseHref } = boardLayers(origin, { rows: [], matches: 0, cpr: null }, "", "", promo, slots.map((x) => x.code));
  return { ok: true as const, base, baseHref, fonts: TD_FONTS.map((u) => new URL(u, origin).toString()) };
}

/**
 * Reply to the menu: saves the window, computes right away and returns the picture (SVG + font
 * links, the bot turns it into a PNG) plus a text table as fallback. A member in the score box
 * pays one turn only when the board is delivered.
 */
export async function tdPick(client: Client, origin: string, m: { id: string; text: string; uid: string; admin: boolean }) {
  const w = parseTdReply(m.text, await loadTimeSlots());
  if (!w) return { ok: false as const, text: "" };
  return tdRun(client, origin, m, w);
}

const optsOf = (result: unknown): TdOptions & { day: string | null } => {
  const o = (result as { opts?: Partial<TdOptions> & { day?: unknown } } | null)?.opts;
  return {
    daysBack: 0,
    date: null,
    drop: Array.isArray(o?.drop) ? o.drop.filter((n): n is number => typeof n === "number") : [],
    cpr: typeof o?.cpr === "number" && Number.isInteger(o.cpr) && o.cpr >= 1 && o.cpr <= 9999 ? o.cpr : null,
    day: typeof o?.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.day) ? o.day : null,
  };
};

const PREFETCH_MAX = 30;
const PREFETCH_WAIT_MS = 9000;
type PrefetchState = { at: number; done: boolean } & Partial<TdPrefetched>;
const prefetchOf = (result: unknown): PrefetchState | null => {
  const p = (result as { prefetch?: PrefetchState } | null)?.prefetch;
  return p && typeof p.at === "number" ? p : null;
};

/**
 * While the member reads the slot menu, the bot asks for this: every match of the game ID over all
 * of that day's slots is fetched once and stored with the request, so the reply ("1", "13h") only
 * has to add up and draw — the picture goes out about as fast as Zalo can take it.
 */
export async function tdPrefetch(client: Client, id: string) {
  const { data: req } = await client.from("score_requests").select("id, game_id, created_at, status, result").eq("id", id).maybeSingle();
  if (!req || !req.game_id || req.status !== "pending" || prefetchOf(req.result)) return { ok: false as const };
  const opts = optsOf(req.result);
  const slots = await loadTimeSlots();
  const asked = Math.floor(Date.parse(req.created_at) / 1000);
  const ranges = slots.map((s) => tdBoxWindow(s.code, slots)).filter((w): w is TdWindow => !!w).map((w) => (opts.day ? tdDayRange(opts.day, w) : tdWindowRange(asked, w)));
  if (!ranges.length) return { ok: false as const };
  const range = { start: Math.min(...ranges.map((r) => r.start)), end: Math.max(...ranges.map((r) => r.end)) };
  if (range.end - range.start > 36 * 3600) return { ok: false as const };
  const base = (req.result ?? {}) as Record<string, unknown>;
  const save = (prefetch: PrefetchState) =>
    client.from("score_requests").update({ result: { ...base, prefetch } as never }).eq("id", id).in("status", ["pending", "computing"]);
  await save({ at: Date.now(), done: false });
  try {
    const cookie = await garenaCookie(client);
    const found = (await findMatches(cookie, req.game_id, range.start, range.end)).sort((a, b) => (a.startTime ?? 0) - (b.startTime ?? 0));
    if (found.length > PREFETCH_MAX) { await save({ at: Date.now(), done: true }); return { ok: false as const }; }
    const details = await mapLimit(found, 8, async (m) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try { return await matchDetail(cookie, m.id, m.startTime); } catch { if (!attempt) await new Promise((r) => setTimeout(r, 800)); }
      }
      return null; // fetched again when the reply comes
    });
    await save({ at: Date.now(), done: true, found, matches: details.filter((d): d is GarenaMatch => !!d && d.ranks.length > 0) });
    return { ok: true as const, matches: found.length };
  } catch {
    await save({ at: Date.now(), done: true });
    return { ok: false as const };
  }
}

/** The finished prefetch of a request; waits a little when it is still running. */
async function waitPrefetch(client: Client, id: string, result: unknown): Promise<TdPrefetched | null> {
  let p = prefetchOf(result);
  const until = Date.now() + PREFETCH_WAIT_MS;
  while (p && !p.done && Date.now() - p.at < 20_000 && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 250));
    const { data } = await client.from("score_requests").select("result").eq("id", id).maybeSingle();
    p = prefetchOf(data?.result);
  }
  return p?.done && p.found && p.matches ? { found: p.found, matches: p.matches } : null;
}

/** Computes a stored request for a chosen window and builds the picture. */
async function tdRun(client: Client, origin: string, m: { id: string; uid: string; admin: boolean }, w: TdWindow, knownSlots?: TimeSlotDef[]) {
  const { id, uid, admin } = m;
  const { data: req } = await client.from("score_requests").select("id, game_id, group_id, requester_uid, created_at, status, result").eq("id", id).maybeSingle();
  if (!req || !req.game_id || req.requester_uid !== uid || req.status !== "pending") return { ok: false as const, text: "" };
  const opts = optsOf(req.result);
  // a past day (hqua, 20/11…) → that day's window; otherwise the latest window at the request
  const day = opts.day ?? vnDate(new Date(req.created_at));
  const range = opts.day ? tdDayRange(opts.day, w) : tdWindowRange(Math.floor(Date.parse(req.created_at) / 1000), w);
  const slotsP = knownSlots ? Promise.resolve(knownSlots) : loadTimeSlots();
  const promoP = slotsP.then((s) => promoOf(client, s));
  promoP.catch(() => {});
  await client.from("score_requests").update({ window_start: w.start, window_end: w.end, label: w.label, day: ddmmyyyy(day), status: "computing", updated_at: new Date().toISOString() }).eq("id", id);
  const fail = async (msg: string) => {
    await client.from("score_requests").update({ status: "error", error: msg.slice(0, 300), updated_at: new Date().toISOString() }).eq("id", id);
    return { ok: true as const, done: false as const, text: msg };
  };
  let c: TdComputed;
  try { c = await computeTd(client, req.game_id, range, opts.drop, await waitPrefetch(client, id, req.result), slotLabel(w.label, await slotsP), opts.cpr); }
  catch (e) {
    console.error("td compute", e);
    return fail(e instanceof GarenaSessionError ? `⚠️ ${e.message}` : "⚠️ Không lấy được điểm từ Garena lúc này, thử lại sau ít phút.");
  }
  if (!c.matches && c.found && c.dropped.length) return fail(`🗑 Khung ${w.label} (${ddmmyyyy(day)}) chỉ có ${c.found} trận, bỏ trận ${tdDropLabel(c.dropped)} thì không còn trận nào để tính.`);
  if (!c.matches) return fail(`🔍 Không tìm thấy trận custom nào của ID ${req.game_id} trong khung ${w.label} (${ddmmyyyy(day)}).\nKiểm tra lại ID game, ngày hoặc khung giờ nhé.`);

  // pay now that the board is ready; admins and ID-MK boxes never pay
  let left: number | null = null;
  const access = tdAccess(await boxRole(client, req.group_id ?? undefined), admin);
  if (!access.ok) return fail(access.text);
  if (access.paid) {
    const { data: bal } = await client.rpc("td_spend", { p_uid: uid, p_ref: `td:${id}` });
    if (typeof bal === "number" && bal < 0) return fail(noTurnsText());
    left = typeof bal === "number" ? bal : null;
  }
  const result = { rows: c.rows, maps: c.maps, matches: c.matches, matchIds: c.matchIds, cpr: c.cpr, opts: { drop: opts.drop, day: opts.day, cpr: opts.cpr } };
  const promo = await promoP.catch(() => undefined);
  const slotList = await slotsP.catch(() => [] as TimeSlotDef[]);
  const slotCodes = slotList.map((x) => x.code);
  const ring = slotLabel(w.label, slotList);
  await client.from("score_requests").update({ ids: c.matchIds, result: result as never, status: "sent", updated_at: new Date().toISOString() }).eq("id", id);
  const champion = c.cpr?.championKey ? c.rows.find((r) => r.key === c.cpr?.championKey) : null;
  const caption = [
    `📊 BẢNG ĐIỂM KHUNG ${w.label} — CUSTOM AT`,
    `🎮 ID ${req.game_id} · ${ddmmyyyy(day)} · ${c.matches} trận${c.skipped ? ` (bỏ qua ${c.skipped} trận lỗi)` : ""}`,
    ...(c.dropped.length ? [`🗑 Đã bỏ trận ${tdDropLabel(c.dropped)}`] : []),
    ...(c.cpr ? [`👑 Champion Rush mốc ${c.cpr.target}: ${champion ? `🏆 ${champion.name} VÔ ĐỊCH bằng BOOYAH trận ${c.cpr.championMatch}!` : `${Object.keys(c.cpr.activated).length} đội đã kích hoạt, chờ BOOYAH ở trận tiếp theo.`}`] : []),
    ...(left !== null ? [`🎟 Còn ${left} lượt tính điểm miễn phí`] : []),
  ].join("\n");
  return {
    ok: true as const,
    done: true as const,
    text: caption,
    table: tdTextTable(c.rows, w.label, c.matches),
    // full picture for older bots + the same picture in two layers: the bot keeps the fixed
    // background layer drawn and only draws the table layer for each request (much faster)
    svg: boardSvg(origin, c, ring, ddmmyyyy(day), promo, slotCodes),
    layers: boardLayers(origin, c, ring, ddmmyyyy(day), promo, slotCodes),
    fonts: TD_FONTS.map((u) => new URL(u, origin).toString()),
  };
}

/** "/diemdanh": +3 turns once per Vietnam day. */
export async function tdCheckin(client: Client, uid: string, name: string) {
  const { data, error } = await client.rpc("td_checkin", { p_uid: uid, p_name: name.slice(0, 80), p_day: vnDate(), p_amount: TD_TURNS.checkin });
  if (error) throw new Error("Không điểm danh được.");
  if (typeof data === "number" && data < 0) return { text: `✅ Hôm nay bạn đã điểm danh rồi. Bạn đang có ${await turnsOf(client, uid)} lượt tính điểm.` };
  return { text: `✅ Điểm danh thành công: +${TD_TURNS.checkin} lượt tính điểm!\n🎟 Bạn đang có ${data} lượt (cộng dồn).` };
}

/** Turns for a team registered on a board (phòng thường +4, phòng giải +8), once per entry. */
export async function tdRegisterTurns(client: Client, uid: string, name: string, kind: "giai" | "thuong", ref: string) {
  const { data } = await client.rpc("td_grant", { p_uid: uid, p_name: name.slice(0, 80), p_delta: TD_TURNS[kind], p_reason: `register_${kind}`, p_ref: ref });
  return typeof data === "number" && data >= 0 ? data : null;
}

/** Admin adds (or takes away) turns by hand — after a bought-turns bill, a prize, a correction. One ref = one change. */
export async function tdAdminGrant(client: Client, m: { uid: string; name: string; delta: number; ref: string }) {
  const { data, error } = await client.rpc("td_grant", { p_uid: m.uid, p_name: m.name.slice(0, 80), p_delta: m.delta, p_reason: m.delta > 0 ? "admin_add" : "admin_take", p_ref: m.ref });
  if (error) throw new Error("Không cộng/trừ lượt được, thử lại.");
  if (typeof data === "number" && data < 0) return { balance: await turnsOf(client, m.uid), repeated: true };
  return { balance: typeof data === "number" ? data : 0, repeated: false };
}

// ---------- buying turns: /mualuot → transfer + bill photo → admin confirms on the web (or replies /congluot) ----------

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");

/** "/mualuot [packs]": opens a purchase with its own transfer code. */
export async function tdBuyStart(client: Client, m: { uid: string; name: string; groupId?: string | undefined; packs: number }) {
  const q = buyQuote(m.packs);
  for (let i = 0; i < 4; i++) {
    const code = newCode();
    const { data, error } = await client.from("td_purchases").insert({ uid: m.uid, name: m.name.slice(0, 80), group_id: m.groupId ?? null, code, packs: q.packs, turns: q.turns, amount_k: q.amountK }).select("id").single();
    if (!error && data) {
      return {
        id: data.id,
        text: [
          `💳 MUA ${q.turns} LƯỢT TÍNH ĐIỂM — ${q.amountK}K`,
          `• Chuyển khoản ${q.amountK}.000đ theo mã QR`,
          `• Nội dung chuyển khoản: LUOT ${code}`,
          "• Gửi ẢNH BILL vào đây (trong 30 phút) → admin xác nhận là bạn được cộng lượt ngay",
        ].join("\n"),
      };
    }
  }
  throw new Error("Không tạo được giao dịch, thử lại.");
}

/** The member's bill photo: attached to their newest open purchase. */
export async function tdBuyBill(client: Client, m: { uid: string; url: string }) {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data: p } = await client.from("td_purchases").select("id, code, turns").eq("uid", m.uid).eq("status", "pending").gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!p) return { ok: false as const, text: "" };
  await client.from("td_purchases").update({ bill_url: m.url, updated_at: new Date().toISOString() }).eq("id", p.id);
  return { ok: true as const, text: `🧾 Đã nhận bill (mã ${p.code}). Admin xác nhận xong bot sẽ báo và cộng ${p.turns} lượt cho bạn.` };
}

/** Admin decision on the web: confirm adds the turns once (ref buy:<id>), reject just closes it. */
export async function tdDecidePurchase(client: Client, id: string, ok: boolean) {
  const { data: p } = await client.from("td_purchases").update({ status: ok ? "confirmed" : "rejected", decided_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", id).eq("status", "pending").select("uid, name, turns").maybeSingle();
  if (!p) throw new Error("Giao dịch này đã được xử lý rồi.");
  if (!ok) return { balance: null };
  const { data: bal, error } = await client.rpc("td_grant", { p_uid: p.uid, p_name: p.name, p_delta: p.turns, p_reason: "buy", p_ref: `buy:${id}` });
  if (error) {
    await client.from("td_purchases").update({ status: "pending", decided_at: null }).eq("id", id);
    throw new Error("Không cộng lượt được, thử lại.");
  }
  return { balance: typeof bal === "number" && bal >= 0 ? bal : await turnsOf(client, p.uid) };
}

/** An admin's "/congluot" reply in Zalo also settles that member's open purchase (bot already answered). */
export async function tdSettleLatestPurchase(client: Client, uid: string) {
  const { data: p } = await client.from("td_purchases").select("id").eq("uid", uid).eq("status", "pending").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!p) return;
  const now = new Date().toISOString();
  await client.from("td_purchases").update({ status: "confirmed", decided_at: now, notified_at: now, updated_at: now }).eq("id", p.id).eq("status", "pending");
}

/** Decisions the bot still has to announce in the member's box. */
export async function tdPurchaseNotices(client: Client) {
  const { data } = await client.from("td_purchases").select("id, uid, name, group_id, code, turns, status").in("status", ["confirmed", "rejected"]).is("notified_at", null).not("group_id", "is", null).order("decided_at").limit(20);
  const out = [];
  for (const p of data ?? []) {
    const text = p.status === "confirmed"
      ? `✅ Admin đã xác nhận giao dịch ${p.code}: +${p.turns} lượt tính điểm.\n🎟 Bạn đang có ${await turnsOf(client, p.uid)} lượt.`
      : `❌ Giao dịch ${p.code} chưa được xác nhận (chưa thấy tiền về). Nhắn admin nếu bạn đã chuyển khoản nhé.`;
    out.push({ id: p.id, uid: p.uid, name: p.name, groupId: p.group_id as string, text });
  }
  return out;
}

export async function tdAckPurchase(client: Client, id: string) {
  await client.from("td_purchases").update({ notified_at: new Date().toISOString() }).eq("id", id);
}
