/**
 * "/td" scoring command (Zalo bot → web): pure parsing, the time-slot menu, the time window, who may
 * use the command where, free turns, and adding up Garena match results by team. Shared by the bot
 * route, the admin page and tests.
 */
import type { TimeSlotDef } from "@/lib/time-slots/time-slots";

/** Free scoring turns in the score box (they add up). */
export const TD_TURNS = { checkin: 3, thuong: 4, giai: 8 } as const;

/** Free Fire game (account) ID typed after /td: 5–15 digits; null when missing. */
export function parseTdGameId(text: string): string | null {
  const m = text.replace(/^\/td\b/i, "").match(/\b(\d{5,15})\b/);
  return m ? m[1]! : null;
}

/** Slot menu in the organiser's wording, one line per admin-created time slot. */
export function tdMenu(slots: TimeSlotDef[], gameId?: string, extra: { day?: string | null; drop?: number[]; cpr?: number | null } = {}): string {
  const lines = slots.map((s, i) => `${i + 1}. ${s.start}-${s.end}`);
  return [
    "⌛ Các Khung Giờ Tính Điểm ⌛",
    ...(gameId ? ["", `🎮 ID game: ${gameId}`] : []),
    ...(extra.day ? [`📅 Ngày: ${extra.day}`] : []),
    ...(extra.drop?.length ? [`🗑 Bỏ trận: ${tdDropLabel(extra.drop)}`] : []),
    ...(extra.cpr ? [`👑 Champion Rush: đủ ${extra.cpr} điểm kích hoạt, BOOYAH trận sau để vô địch`] : []),
    "",
    lines.join("\n\n"),
    "",
    "🔹 Reply số để chọn khung giờ.",
    "",
    "🔹 HOẶC reply khung giờ tùy chọn",
    "",
    "  VD: 12h30 14h50",
  ].join("\n");
}

const hm = (h: string, m: string | undefined) => {
  const H = Number(h), M = Number(m ?? 0);
  return H <= 23 && M <= 59 ? `${String(H).padStart(2, "0")}:${String(M).padStart(2, "0")}` : null;
};

export interface TdWindow { start: string; end: string; label: string }

/** Reply to the menu: a number from it, or a custom "12h30 14h50" window; null = not a pick. */
export function parseTdReply(text: string, slots: TimeSlotDef[]): TdWindow | null {
  const t = text.trim().toLowerCase();
  const n = /^(\d{1,2})$/.exec(t);
  if (n) {
    const s = slots[Number(n[1]) - 1];
    return s ? { start: s.start, end: s.end, label: `${s.start}-${s.end}` } : null;
  }
  const r = /^(\d{1,2})\s*[h:]\s*(\d{2})?\s*(?:-|–|đến|den|to|\s)\s*(\d{1,2})\s*[h:]\s*(\d{2})?$/.exec(t);
  if (!r) return null;
  const start = hm(r[1]!, r[2]);
  const end = hm(r[3]!, r[4]);
  return start && end && start !== end ? { start, end, label: `${start}-${end}` } : null;
}

/**
 * The fixed window of an ID-MK box: its time slot code ("13H") looked up in the admin's slot list,
 * so "/td <ID>" there scores that slot straight away (13H box → 13:00-15:00). null = no slot set.
 */
export function tdBoxWindow(code: string | null | undefined, slots: TimeSlotDef[]): TdWindow | null {
  const c = (code ?? "").trim().toUpperCase();
  const s = c ? slots.find((x) => x.code.toUpperCase() === c) : undefined;
  return s ? { start: s.start, end: s.end, label: `${s.start}-${s.end}` } : null;
}

const minutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number) as [number, number]; return h * 60 + m; };
const VN = 7 * 3600;

/**
 * The window instance a request means, as unix seconds: the latest one that had opened when the
 * request was made (a window past midnight such as 23:30-01:00 runs into the next day).
 */
export function tdWindowRange(askedSec: number, w: Pick<TdWindow, "start" | "end">): { start: number; end: number } {
  const s = minutes(w.start), e = minutes(w.end);
  const len = (e - s + 1440) % 1440 || 1440;
  const askedDay = Math.floor((askedSec + VN) / 86400);
  let open = askedDay * 86400 - VN + s * 60;
  if (open > askedSec + 600) open -= 86400;
  return { start: open, end: open + len * 60 };
}

/** Whether a match that started at `startSec` falls in the window meant by a request at `askedSec`. */
export function inTdWindow(startSec: number, askedSec: number, w: Pick<TdWindow, "start" | "end">): boolean {
  if (startSec > askedSec + 600 || askedSec - startSec > 26 * 3600) return false;
  const r = tdWindowRange(askedSec, w);
  return startSec >= r.start && startSec <= r.end;
}

/**
 * Extra words after "/td <ID>": which day and which matches to leave out.
 * - day: "hqua" / "hôm qua" → yesterday, "hkia" / "hôm kia" → 2 days ago, "3ngay" → 3 days ago,
 *   "20/11" or "20/11/2026" → that day (up to TD_MAX_DAYS_BACK days back). Nothing → the day of the request.
 * - drop: "xoa2" → only match 2, "xoa1,2" / "xoa 3,4" / "xoa3+5" → exactly those matches,
 *   "xoa2-4" → matches 2, 3 and 4. Matches are numbered by start time.
 */
export interface TdOptions { daysBack: number; date: string | null; drop: number[]; cpr: number | null }
export const TD_MAX_DAYS_BACK = 30;
export const TD_NO_OPTIONS: TdOptions = { daysBack: 0, date: null, drop: [], cpr: null };

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();

/** "2" → [2] (only that match); "1,2" / "3+4" / "3 va 4" → those matches; "2-4" → [2,3,4]. */
export function parseTdDrop(list: string): number[] {
  const parts = list.replace(/\s*-\s*/g, "-").split(/\s*(?:,|\+|&|;|\bva\b|\s)\s*/).filter(Boolean);
  const out = new Set<number>();
  for (const p of parts) {
    const r = /^(\d{1,2})\s*-\s*(\d{1,2})$/.exec(p);
    if (r) { for (let i = Math.min(+r[1]!, +r[2]!); i <= Math.min(12, Math.max(+r[1]!, +r[2]!)); i++) out.add(i); continue; }
    if (/^\d{1,2}$/.test(p)) out.add(Number(p));
  }
  return [...out].filter((n) => n >= 1 && n <= 12).sort((a, b) => a - b);
}

export function parseTdOptions(text: string): TdOptions {
  const id = parseTdGameId(text);
  let t = plain(text.replace(/^\/td\b/i, ""));
  if (id) t = t.replace(id, " ");
  const opts: TdOptions = { daysBack: 0, date: null, drop: [], cpr: null };
  const cpr = /\bcpr\s*(\d{1,4})\b/.exec(t);
  if (cpr) {
    const target = Number(cpr[1]);
    opts.cpr = target >= 1 && target <= 9999 ? target : null;
    t = t.slice(0, cpr.index) + " " + t.slice(cpr.index + cpr[0].length);
  }
  const x = /\bxoa\s*(?:tran\s*)?(\d{1,2}(?:\s*-\s*\d{1,2})?(?:\s*(?:,|\+|&|;|\bva\b)\s*\d{1,2}(?:\s*-\s*\d{1,2})?)*)/.exec(t);
  if (x) { opts.drop = parseTdDrop(x[1]!.replace(/\s+/g, " ").trim()); t = t.slice(0, x.index) + " " + t.slice(x.index + x[0].length); }
  const d = /\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/.exec(t);
  if (d) {
    const day = Number(d[1]), mo = Number(d[2]);
    const y = d[3] ? Number(d[3].length === 2 ? `20${d[3]}` : d[3]) : 0;
    if (day >= 1 && day <= 31 && mo >= 1 && mo <= 12) opts.date = `${y ? String(y).padStart(4, "0") : "????"}-${String(mo).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  } else if (/\b(hom\s*qua|hqua|hq)\b/.test(t)) opts.daysBack = 1;
  else if (/\b(hom\s*kia|hkia|hk)\b/.test(t)) opts.daysBack = 2;
  else {
    const n = /\b(\d{1,2})\s*ngay(\s*truoc)?\b/.exec(t);
    if (n) opts.daysBack = Math.min(TD_MAX_DAYS_BACK, Number(n[1]));
  }
  return opts;
}

/**
 * The Vietnam day (YYYY-MM-DD) the options point at, counted from the day of the request; null when
 * it is in the future or more than TD_MAX_DAYS_BACK days back. A "dd/mm" without a year means the
 * latest such day that is not in the future.
 */
export function tdOptionDay(opts: TdOptions, todayIso: string): string | null {
  const [ty, tm, td] = todayIso.split("-").map(Number) as [number, number, number];
  const today = Date.UTC(ty, tm - 1, td);
  let at: number;
  if (opts.date) {
    const [ys, ms, ds] = opts.date.split("-");
    const mo = Number(ms), d = Number(ds);
    let y = ys === "????" ? ty : Number(ys);
    at = Date.UTC(y, mo - 1, d);
    if (ys === "????" && at > today) { y -= 1; at = Date.UTC(y, mo - 1, d); }
    if (new Date(at).getUTCDate() !== d) return null;
  } else at = today - opts.daysBack * 86400_000;
  if (at > today || today - at > TD_MAX_DAYS_BACK * 86400_000) return null;
  return new Date(at).toISOString().slice(0, 10);
}

/** The unix-second range of a window on a given Vietnam day (a window past midnight ends the next day). */
export function tdDayRange(dayIso: string, w: Pick<TdWindow, "start" | "end">): { start: number; end: number } {
  const [y, mo, d] = dayIso.split("-").map(Number) as [number, number, number];
  const s = minutes(w.start), e = minutes(w.end);
  const len = (e - s + 1440) % 1440 || 1440;
  const open = Date.UTC(y, mo - 1, d) / 1000 - VN + s * 60;
  return { start: open, end: open + len * 60 };
}

/** "1, 2" for captions. */
export const tdDropLabel = (drop: number[]) => drop.join(", ");

/** Leaves out the matches the organiser asked to drop (numbered 1… by start time). */
export function dropMatches<T extends { startTime: number | null }>(found: T[], drop: number[]): { kept: T[]; dropped: number[] } {
  const sorted = [...found].sort((a, b) => (a.startTime ?? 0) - (b.startTime ?? 0));
  const skip = new Set(drop);
  const dropped = drop.filter((n) => n <= sorted.length);
  return { kept: sorted.filter((_, i) => !skip.has(i + 1)), dropped };
}

/** Box kinds the bot knows: main (bills), ID-MK (one per board), score box (scoring for everyone). */
export type TdBoxRole = "main" | "room" | "score" | null;

/**
 * Who may score where: in an ID-MK box only admins (saved admins, group owner / deputies); in the
 * score box everyone, members paying with free turns (admins never pay). Elsewhere nobody.
 */
export function tdAccess(role: TdBoxRole, admin: boolean): { ok: true; paid: boolean } | { ok: false; text: string } {
  if (role === "score") return { ok: true, paid: !admin };
  if (role === "room") return admin ? { ok: true, paid: false } : { ok: false, text: "⚠️ Ở box ID-MK chỉ admin, trưởng nhóm hoặc phó nhóm mới tính điểm được. Vào box tính điểm để tự tính nhé!" };
  return { ok: false, text: "⚠️ Lệnh /td chỉ dùng trong box tính điểm hoặc box ID-MK." };
}

export function noTurnsText(): string {
  return [
    "❌ Bạn đã hết lượt tính điểm miễn phí.",
    "",
    "Nhận thêm lượt (cộng dồn):",
    `• /diemdanh mỗi ngày → +${TD_TURNS.checkin} lượt`,
    `• Đăng ký phòng thường → +${TD_TURNS.thuong} lượt`,
    `• Đăng ký phòng giải → +${TD_TURNS.giai} lượt`,
    "",
    `💳 Mua thêm: ${TD_BUY.price} = ${TD_BUY.turns} lượt → gõ /mualuot, chuyển khoản theo mã QR rồi gửi ảnh bill vào box, admin xác nhận là bạn được cộng lượt.`,
  ].join("\n");
}

/** Bought turns: one pack (admin confirms the bill with "/congluot <turns>" or "/congluot" alone). */
export const TD_BUY = { price: "10K", amountK: 10, turns: 100 } as const;

/** "/mualuot" → 1 pack, "/mualuot 3" → 3 packs (1–10). Not a buy command → null. */
export function parseBuyPacks(text: string): number | null {
  const m = /^\/(mualuot|mua\s*lượt|mua\s*luot)\s*(\d{1,2})?\s*$/i.exec(text.trim());
  if (!m) return null;
  const n = m[2] ? Number(m[2]) : 1;
  return n >= 1 && n <= 10 ? n : null;
}

/** What a member pays and gets for some packs. */
export function buyQuote(packs: number) {
  return { packs, amountK: packs * TD_BUY.amountK, turns: packs * TD_BUY.turns };
}

/** Most turns one admin command may add or take away. */
export const TD_GRANT_MAX = 500;

/**
 * Admin turn commands, sent as a reply to the member's message (or bill):
 * "/congluot 10" → +10, "/congluot" alone → one bought pack, "/truluot 3" → −3. Anything else → null.
 */
export function parseTurnsCommand(text: string): number | null {
  const m = /^\/(congluot|cộng\s*lượt|cong\s*luot|truluot|trừ\s*lượt|tru\s*luot)\s*\+?(\d{1,4})?\s*$/i.exec(text.trim());
  if (!m) return null;
  const add = !/^(tru|trừ)/i.test(m[1]!);
  if (!m[2]) return add ? TD_BUY.turns : null;
  const n = Number(m[2]);
  if (!n || n > TD_GRANT_MAX) return null;
  return add ? n : -n;
}

/** One team in one Garena match (`match.ranks[]` of congdong.ff.garena.vn). */
export interface GarenaRank {
  rank: number;
  teamName?: string | null;
  accountNames?: string[] | null;
  playerAccountIds?: (string | number)[] | null;
  booyah?: number | null;
  kill?: number | null;
  score?: number | null;
}
export interface GarenaMatch { id: string; startTime: number | null; ranks: GarenaRank[] }

export interface TdTeam {
  key: string;
  name: string;
  /** game IDs that played for this team */
  ids: string[];
  booyah: number;
  kills: number;
  points: number;
  matches: number;
  logo: string | null;
  /** Champion Rush crown: active after reaching the target, champion after a later Booyah. */
  cpr?: "active" | "champion";
}

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toUpperCase();

/**
 * Adds every match up by team: the in-game team name when the room has one, otherwise the same
 * players (a team keeps its key when one of its game IDs played before). Sorted by points, then
 * booyah, then kills.
 */
export function aggregateTd(matches: GarenaMatch[]): TdTeam[] {
  const teams = new Map<string, TdTeam>();
  const byId = new Map<string, string>();
  for (const m of matches) {
    for (const r of m.ranks) {
      const ids = (r.playerAccountIds ?? []).map(String).filter(Boolean);
      const named = r.teamName ? norm(r.teamName) : "";
      // Same squad renamed between games ("ARB" → "ARI RESA BAD"): 2+ shared players wins over the name.
      const shared = new Map<string, number>();
      for (const id of ids) { const k = byId.get(id); if (k) shared.set(k, (shared.get(k) ?? 0) + 1); }
      const byPlayers = [...shared.entries()].filter(([, n]) => n >= Math.min(2, ids.length)).sort((a, b) => b[1] - a[1])[0]?.[0];
      const key = byPlayers || (named && teams.has(named) ? named : "") || named || (ids.length ? `ID:${[...ids].sort().join("-")}` : "");
      if (!key) continue;
      const label = r.teamName?.trim() || (r.accountNames ?? []).filter(Boolean)[0] || ids[0] || "?";
      const cur = teams.get(key) ?? { key, name: label, ids: [], booyah: 0, kills: 0, points: 0, matches: 0, logo: null };
      if (named && norm(cur.name) !== named) cur.name = r.teamName!.trim();
      cur.booyah += Number(r.booyah ?? (r.rank === 1 ? 1 : 0)) || 0;
      cur.kills += Number(r.kill ?? 0) || 0;
      cur.points += Number(r.score ?? 0) || 0;
      cur.matches += 1;
      for (const id of ids) { if (!cur.ids.includes(id)) cur.ids.push(id); byId.set(id, key); }
      teams.set(key, cur);
    }
  }
  return [...teams.values()].sort((a, b) => b.points - a.points || b.booyah - a.booyah || b.kills - a.kills || a.name.localeCompare(b.name));
}

/**
 * The team that won one match (rank 1 / booyah), found among the added-up teams by a shared game ID,
 * else by its in-game name.
 */
export function matchWinner<T extends Pick<TdTeam, "name" | "ids">>(m: GarenaMatch, teams: T[]): T | null {
  const top = m.ranks.find((r) => r.rank === 1) ?? m.ranks.find((r) => Number(r.booyah) > 0);
  if (!top) return null;
  const ids = new Set((top.playerAccountIds ?? []).map(String).filter(Boolean));
  const byId = ids.size ? teams.find((t) => t.ids.some((id) => ids.has(id))) : undefined;
  if (byId) return byId;
  const name = top.teamName ? norm(top.teamName) : "";
  return (name && teams.find((t) => norm(t.name) === name)) || null;
}

/** Plain Champion Rush state, safe to store with the score request and return to the web. */
export interface TdCprResult {
  target: number;
  /** team key → the 1-based match in which that team reached the target */
  activated: Record<string, number>;
  championKey: string | null;
  /** 1-based match of the championship-winning Booyah */
  championMatch: number | null;
}

/**
 * Champion Rush is evaluated in play order. Activation happens after the match that reaches the
 * target, so that same match's Booyah cannot crown the team. Only a team activated before the
 * current match can win; the first such Booyah ends the race.
 */
export function evaluateChampionRush(matches: GarenaMatch[], target: number): TdCprResult {
  const activated = new Map<string, number>();
  let championKey: string | null = null;
  let championMatch: number | null = null;
  for (let i = 0; i < matches.length && !championKey; i++) {
    const teams = aggregateTd(matches.slice(0, i + 1));
    const alreadyActive = new Set(activated.keys());
    for (const team of teams) if (team.points >= target && !activated.has(team.key)) activated.set(team.key, i + 1);
    const winner = matchWinner(matches[i]!, teams);
    if (winner && alreadyActive.has(winner.key)) {
      championKey = winner.key;
      championMatch = i + 1;
    }
  }
  return { target, activated: Object.fromEntries(activated), championKey, championMatch };
}

/** Adds crown markers and puts a CPR champion first; ordinary point order is otherwise preserved. */
export function markChampionRush(teams: TdTeam[], cpr: TdCprResult | null): TdTeam[] {
  if (!cpr) return teams;
  const marked: TdTeam[] = teams.map((team): TdTeam => {
    if (team.key === cpr.championKey) return { ...team, cpr: "champion" as const };
    if (cpr.activated[team.key]) return { ...team, cpr: "active" as const };
    const { cpr: _unused, ...plain } = team;
    return plain;
  });
  return marked.sort((a, b) => Number(b.cpr === "champion") - Number(a.cpr === "champion"));
}

/** Text version of the board (sent when the bot cannot draw the picture). */
export function tdTextTable(rows: Pick<TdTeam, "name" | "booyah" | "kills" | "points" | "cpr">[], label: string, matches: number): string {
  const lines = rows.slice(0, 15).map((r, i) => `${String(i + 1).padStart(2, "0")}. ${r.cpr === "champion" ? "🏆 " : r.cpr === "active" ? "👑 " : ""}${r.name} — ${r.points}đ · ${r.kills} kill${r.booyah ? ` · ${r.booyah} booyah` : ""}`);
  return [`📊 BẢNG ĐIỂM KHUNG ${label} — CUSTOM AT`, `${matches} trận`, "", ...lines].join("\n");
}
