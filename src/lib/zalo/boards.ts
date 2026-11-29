/**
 * Zalo match boards (pure, shared by the server, the admin page and tests).
 * An admin replies to a player's bill/chat with e.g. "AT 13H B1 25K": team AT, slot 13H,
 * board 1 of that slot, room type picked by the price (25K = phòng giải, 8K = phòng thường).
 */
/** 7 → "0️⃣7️⃣" (keycap digits like the organiser's posts). */
export function keycap(n: number): string {
  return String(n).padStart(2, "0").split("").map((d) => `${d}\uFE0F\u20E3`).join("");
}

export const BOARD_KINDS = ["giai", "thuong"] as const;
export type BoardKind = (typeof BOARD_KINDS)[number];
export const KIND_LABEL: Record<BoardKind, string> = { giai: "Phòng giải", thuong: "Phòng thường" };

export interface BoardTemplate {
  /** price typed by the admin in thousand VND ("25K" → 25) — selects the room type */
  price: number;
  title: string;
  fee: string;
  prizes: [string, string, string];
  caster: string;
  extra: string;
  seats: number;
  /** time slots advertised on the /td scoring picture, as the organiser writes them ("10H-13H-1H CPR"); empty = the admin slot list */
  slots: string;
}
export type BoardTemplates = Record<BoardKind, BoardTemplate>;

export const DEFAULT_TEMPLATES: BoardTemplates = {
  giai: { price: 25, title: "👑 PHÒNG GIẢI AT 👑", fee: "25K/TEAM", prizes: ["130K", "50K", "25K"], caster: "BLV", extra: "🖼️ LOGO | 🔑 CODE TÊN", seats: 15, slots: "" },
  thuong: { price: 8, title: "🎮 PHÒNG THƯỜNG AT 🎮", fee: "8K/TEAM", prizes: ["50K", "16K", "8K"], caster: "BLV", extra: "🖼️ LOGO | 🔑 CODE TÊN", seats: 12, slots: "" },
};

export interface RegisterCommand {
  team: string;
  /** canonical slot key: "13H", "20H", "23H40" */
  slot: string;
  boardNo: number;
  kind: BoardKind;
  price: number;
}

const TIME_RE = /^(\d{1,2})(?:[Hh:G]|GIO|GIỜ)?(\d{2})?(?:[Hh])?$/;
const BOARD_RE = /^B(?:ANG|ẢNG)?(\d{1,2})$/i;
const PRICE_RE = /^(\d{1,3})(?:K|k|N|n)$/;

/** "13h" / "13:00" / "13H" → "13H"; "23h40" / "23:40" → "23H40"; null when it is not a time. */
export function normalizeSlot(token: string): string | null {
  const m = token.trim().toUpperCase().match(TIME_RE);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return null;
  return min ? `${h}H${String(min).padStart(2, "0")}` : `${h}H`;
}

/** "23H40" → "23:40", "13H" → "13:00". */
export function slotClock(slot: string): string {
  const m = slot.match(/^(\d{1,2})H(\d{2})?$/);
  if (!m) return slot;
  return `${m[1]!.padStart(2, "0")}:${m[2] ?? "00"}`;
}

/** Minutes since midnight of a slot key, for sorting. */
export function slotMinutes(slot: string): number {
  const m = slot.match(/^(\d{1,2})H(\d{2})?$/);
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : 9999;
}

/**
 * Reads an admin reply like "AT 13H B1 25K" (order of the last three is free, board defaults to 1).
 * Everything that is not the time, the board or the price is the team name. A time token must be
 * written with H/h or ":" so a team called "4TCC" or a number-only team is never taken as a time.
 */
export function parseRegisterCommand(text: string, templates: BoardTemplates = DEFAULT_TEMPLATES): RegisterCommand | null {
  const words = text.normalize("NFC").replace(/\s+/g, " ").trim().split(" ");
  if (words.length < 3 || words.length > 12) return null;
  let slot: string | null = null;
  let boardNo: number | null = null;
  let price: number | null = null;
  const rest: string[] = [];
  // scan from the end: the command bits come after the team name
  for (let i = words.length - 1; i >= 0; i--) {
    const w = words[i]!;
    const inTail = rest.length === 0;
    if (inTail && price === null && PRICE_RE.test(w)) { price = Number(w.match(PRICE_RE)![1]); continue; }
    if (inTail && boardNo === null && BOARD_RE.test(w)) { boardNo = Number(w.match(BOARD_RE)![1]); continue; }
    if (inTail && slot === null && /[Hh:]/.test(w) && normalizeSlot(w)) { slot = normalizeSlot(w); continue; }
    rest.unshift(w);
  }
  if (!slot || price === null || !rest.length) return null;
  const kind = BOARD_KINDS.find((k) => templates[k].price === price);
  if (!kind) return null;
  const team = rest.join(" ").trim();
  if (team.length < 1 || team.length > 40) return null;
  if (boardNo !== null && (boardNo < 1 || boardNo > 30)) return null;
  return { team, slot, boardNo: boardNo ?? 1, kind, price };
}

export interface BoardTarget { slot: string; boardNo: number; kind: BoardKind; price: number }

function boardTarget(text: string, templates: BoardTemplates): BoardTarget | null {
  const cmd = parseRegisterCommand(`X ${text}`, templates);
  return cmd ? { slot: cmd.slot, boardNo: cmd.boardNo, kind: cmd.kind, price: cmd.price } : null;
}

/** Reply to the replacement player's message: /thay AT,VCA 13H B1 25K. */
export function parseReplacementCommand(text: string, templates: BoardTemplates = DEFAULT_TEMPLATES) {
  const m = text.normalize("NFC").trim().match(/^\/thay\s+([^\s,]+)\s*,\s*([^\s,]+)\s+(.+)$/i);
  if (!m) return null;
  const target = boardTarget(m[3]!, templates);
  if (!target) return null;
  const oldTeam = m[1]!.trim().slice(0, 40);
  const newTeam = m[2]!.trim().slice(0, 40);
  return oldTeam && newTeam ? { oldTeam, newTeam, ...target } : null;
}

/** /slotao AT,VCA,BCE 13H B1 25K — filler rows replaced by real registrations. */
export function parseVirtualCommand(text: string, templates: BoardTemplates = DEFAULT_TEMPLATES) {
  const m = text.normalize("NFC").trim().match(/^\/(?:slotao|slotảo)\s+(\S+)\s+(.+)$/i);
  if (!m) return null;
  const target = boardTarget(m[2]!, templates);
  if (!target) return null;
  const teams = [...new Set(m[1]!.split(",").map((s) => s.trim().slice(0, 40)).filter(Boolean))].slice(0, 30);
  return teams.length ? { teams, ...target } : null;
}

/**
 * /them A,B,C inside a configured room box, or /them A,B,C 20H B2 8K elsewhere.
 * These are real admin-entered teams, not virtual placeholders; comma-separated names may contain spaces.
 */
export function parseManualTeamsCommand(text: string, templates: BoardTemplates = DEFAULT_TEMPLATES, boxTarget?: { slot: string; boardNo: number; kind: BoardKind } | null) {
  const m = text.normalize("NFC").trim().match(/^\/(?:them|thêm)\s+(.+)$/i);
  if (!m) return null;
  let body = m[1]!.trim();
  let target = boxTarget ?? null;
  const words = body.split(/\s+/);
  const tail = words.slice(-3);
  if (tail.length === 3 && tail.some((w) => BOARD_RE.test(w)) && tail.some((w) => PRICE_RE.test(w)) && tail.some((w) => /[Hh:]/.test(w) && normalizeSlot(w))) {
    const explicit = parseBoxCommand(tail.join(" "), templates);
    if (!explicit) return null;
    target = explicit;
    body = words.slice(0, -3).join(" ");
  }
  if (!target) return null;
  const teams = body.split(",").map((s) => s.trim());
  if (!teams.length || teams.length > 30 || teams.some((s) => !s || s.length > 40)) return null;
  const keys = teams.map((s) => s.toLocaleUpperCase("vi-VN"));
  if (new Set(keys).size !== keys.length) return null;
  return { teams, ...target };
}

/** /xoa AT 13H B1 25K (also /xoá, /xóa, /xoaslot). */
export function parseDeleteSlotCommand(text: string, templates: BoardTemplates = DEFAULT_TEMPLATES) {
  const m = text.normalize("NFC").trim().match(/^\/(?:xoa|xoá|xóa|xoaslot)\s+(.+)$/i);
  if (!m) return null;
  const cmd = parseRegisterCommand(m[1]!, templates);
  return cmd ? { team: cmd.team, slot: cmd.slot, boardNo: cmd.boardNo, kind: cmd.kind, price: cmd.price } : null;
}

/** Which of a player's slots "/huy" cancels: every given part must match; nothing given = their only slot today. */
export interface CancelFilter { slot?: string; boardNo?: number; kind?: BoardKind; team?: string }

/**
 * Admin replies to a player's message with "/huy" (also "/huỷ", "/hủy"), optionally narrowed with
 * the time, board, price or team name: "/huy 13H B1", "/huy AT 20H 8K". Null when it is not /huy.
 */
export function parseCancelCommand(text: string, templates: BoardTemplates = DEFAULT_TEMPLATES): CancelFilter | null {
  const m = text.normalize("NFC").trim().match(/^\/(?:huy|huỷ|hủy)(?:\s+(.*))?$/i);
  if (!m) return null;
  const f: CancelFilter = {};
  const rest: string[] = [];
  for (const w of (m[1] ?? "").split(/\s+/).filter(Boolean)) {
    if (f.kind === undefined && PRICE_RE.test(w)) {
      const kind = BOARD_KINDS.find((k) => templates[k].price === Number(w.match(PRICE_RE)![1]));
      if (kind) { f.kind = kind; continue; }
    }
    if (f.boardNo === undefined && BOARD_RE.test(w)) { f.boardNo = Number(w.match(BOARD_RE)![1]); continue; }
    if (f.slot === undefined && /[Hh:]/.test(w) && normalizeSlot(w)) { f.slot = normalizeSlot(w)!; continue; }
    rest.push(w);
  }
  if (rest.length) f.team = rest.join(" ").slice(0, 40);
  return f;
}

/** Does a registered slot match what the admin typed after /huy? Team names compare loosely. */
export function cancelMatches(f: CancelFilter, e: { slot: string; boardNo: number; kind: BoardKind; team: string }, key: (s: string) => string = (s) => s.trim().toUpperCase()): boolean {
  return (f.slot === undefined || f.slot === e.slot)
    && (f.boardNo === undefined || f.boardNo === e.boardNo)
    && (f.kind === undefined || f.kind === e.kind)
    && (f.team === undefined || key(f.team) === key(e.team));
}

export interface BoardHeader {
  title: string;
  fee: string;
  prizes: string[];
  caster: string;
  extra: string;
  seats: number;
  time_slot: string;
  board_no: number;
  group_link: string;
}

/** The board message the bot posts, like the organiser's own: header, prizes, 01–15 with ✅, box link. */
export function boardMessage(b: BoardHeader, entries: { seat: number; team_name: string }[]): string {
  const bySeat = new Map(entries.map((e) => [e.seat, e.team_name]));
  const [p1 = "", p2 = "", p3 = ""] = b.prizes;
  const out: string[] = [];
  // The hint sits first so readers know the box link is waiting at the bottom of a long post.
  if (b.group_link) out.push('🔑 LINK IDMK ở cuối tin nhắn — bấm "Xem thêm" để thấy slot', "");
  out.push("📝 LỊCH CUSTOM HÔM NAY", "", `🕙 ${slotClock(b.time_slot)} B${b.board_no} | 💵 ${b.fee}`, "", b.title);
  if (b.caster) out.push(`🔴 LIVE | 🎙️ ${b.caster}`);
  if (b.extra) out.push(b.extra);
  out.push("");
  if (p1 || p2 || p3) out.push("🏆 GIẢI THƯỞNG", ...[p1 && `🥇 TOP 1: ${p1}`, p2 && `🥈 TOP 2: ${p2}`, p3 && `🥉 TOP 3: ${p3}`].filter(Boolean), "");
  out.push("━━━━━━━━━━━━━━", "");
  for (let i = 1; i <= b.seats; i++) {
    const t = bySeat.get(i);
    out.push(t ? `${keycap(i)} ${t}✅` : keycap(i));
  }
  if (b.group_link) out.push("", `👉 Link vào box ID & mật khẩu: ${b.group_link}`, "(Bấm link → Xin vào nhóm, bot tự duyệt đúng người đã đăng ký)");
  out.push("━━━━━━━━━━━━━━");
  return out.join("\n");
}

/** Lowest free seat of a board, or null when full. */
export function freeSeat(seats: number, taken: number[]): number | null {
  const used = new Set(taken);
  for (let i = 1; i <= seats; i++) if (!used.has(i)) return i;
  return null;
}

export interface SeatLike {
  id: string;
  seat: number;
  team_name: string;
  is_virtual: boolean;
}

/** Real registrations consume virtual rows first, then empty seats; an all-real full board rejects. */
export function planRealRegistration<T extends SeatLike>(entries: T[], seats: number, team: string, key: (s: string) => string):
  | { type: "same"; entry: T }
  | { type: "replaceVirtual"; entry: T }
  | { type: "insert"; seat: number }
  | { type: "full" } {
  const same = entries.find((e) => key(e.team_name) === key(team));
  if (same) return { type: "same", entry: same };
  const virtual = [...entries].filter((e) => e.is_virtual).sort((a, b) => a.seat - b.seat)[0];
  if (virtual) return { type: "replaceVirtual", entry: virtual };
  const seat = freeSeat(seats, entries.map((e) => e.seat));
  return seat ? { type: "insert", seat } : { type: "full" };
}

export function boardIsFull(entries: { is_virtual: boolean }[], seats: number): boolean {
  return entries.length >= seats && entries.every((e) => !e.is_virtual);
}

/** Private message after the bot let a registered player into the box. */
export function approvedMessage(r: { team: string; slot: string; boardNo: number; kind: BoardKind; link: string }): string {
  return [
    `✅ Đã duyệt team ${r.team} vào box ${slotClock(r.slot)} B${r.boardNo} (${KIND_LABEL[r.kind]}).`,
    "",
    "📝 Bấm link để đăng ký TÊN TEAM, LOGO TEAM & CODE TÊN:",
    r.link,
    "",
    "Hoàn thành trước giờ thi đấu nhé!",
  ].join("\n");
}

/** Short member ID shown to players ("/id"): one per Zalo account, the same in every box. */
export const memberCode = (no: number) => `AT${String(no).padStart(4, "0")}`;

export function parseTemplates(raw: unknown): BoardTemplates {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, Partial<BoardTemplate>>;
  const pick = (k: BoardKind): BoardTemplate => {
    const d = DEFAULT_TEMPLATES[k];
    const s = src[k] ?? {};
    const prizes = Array.isArray(s.prizes) && s.prizes.length === 3 ? (s.prizes.map((x) => String(x).slice(0, 20)) as [string, string, string]) : d.prizes;
    return {
      price: typeof s.price === "number" && s.price > 0 && s.price < 1000 ? Math.round(s.price) : d.price,
      title: typeof s.title === "string" && s.title.trim() ? s.title.slice(0, 120) : d.title,
      fee: typeof s.fee === "string" ? s.fee.slice(0, 40) : d.fee,
      prizes,
      caster: typeof s.caster === "string" ? s.caster.slice(0, 60) : d.caster,
      extra: typeof s.extra === "string" ? s.extra.slice(0, 120) : d.extra,
      seats: typeof s.seats === "number" && s.seats >= 1 && s.seats <= 30 ? Math.round(s.seats) : d.seats,
      slots: typeof s.slots === "string" ? s.slots.slice(0, 200) : d.slots,
    };
  };
  return { giai: pick("giai"), thuong: pick("thuong") };
}

// ---------------------------------------------------------------------------------------------
// Boxes: main boxes (bills, admin replies, board posts) and one ID/password box per board.
// ---------------------------------------------------------------------------------------------

export type BoxRole = "main" | "command" | "room" | "score";
export const ZALO_GROUP_LINK = /^https:\/\/zalo\.me\/g\/[A-Za-z0-9_-]+\/?$/;

/** "20H B1 25K" (as typed after /boxidmk, or on the web) → which board an ID/password box belongs to. */
export function parseBoxCommand(text: string, templates: BoardTemplates = DEFAULT_TEMPLATES): { slot: string; boardNo: number; kind: BoardKind } | null {
  const cmd = parseRegisterCommand(`X ${text}`, templates);
  return cmd ? { slot: cmd.slot, boardNo: cmd.boardNo, kind: cmd.kind } : null;
}

/** "Box ID-MK 20:00 B1 · Phòng giải" */
export const roomBoxLabel = (b: { kind: BoardKind; time_slot: string; board_no: number }) => `Box ID-MK ${slotClock(b.time_slot)} B${b.board_no} · ${KIND_LABEL[b.kind]}`;

/**
 * Who may register teams: the admin IDs saved on the web, the bot's own account, and the owner /
 * deputies of the main box the message was typed in.
 */
export function isBotAdmin(uid: string, opts: { adminIds: readonly string[]; ownId?: string; groupAdmins?: readonly string[] }): boolean {
  if (!uid) return false;
  return uid === opts.ownId || opts.adminIds.includes(uid) || (opts.groupAdmins ?? []).includes(uid);
}

/**
 * Where an admin reply counts as a registration: in a main box. While no main box is set up yet,
 * any box that is not an ID/password box (so the bot still works on day one).
 */
export function acceptsRegistration(groupId: string, boxes: readonly { role: BoxRole; group_id: string | null; enabled: boolean }[]): boolean {
  const box = boxes.find((b) => b.group_id === groupId);
  if (box) return box.enabled && (box.role === "main" || box.role === "command");
  return !boxes.some((b) => (b.role === "main" || b.role === "command") && b.enabled);
}

/** Lệnh điều khiển bảng chỉ chạy trong box lệnh admin đã khai báo. */
export function acceptsBoardControl(groupId: string, boxes: readonly { role: BoxRole; group_id: string | null; enabled: boolean }[]): boolean {
  return boxes.some((b) => b.group_id === groupId && b.enabled && b.role === "command");
}

/** Text posted with the overall table + MVP pictures after /tongtran. */
export function roomCaption(slot: string, date: string, teams: { name: string; points: number; kills: number }[], players: { name: string; team: string; kills: number }[]): string {
  const medals = ["🥇", "🥈", "🥉"];
  const lines = [`🏆 KẾT QUẢ CUSTOM ${slotClock(slot)} — ${date}`, ""];
  teams.slice(0, 3).forEach((t, i) => lines.push(`${medals[i]} ${t.name} — ${t.points} điểm (${t.kills} kill)`));
  const mvp = [...players].sort((a, b) => b.kills - a.kills)[0];
  if (mvp) lines.push("", `⭐ MVP: ${mvp.name} (${mvp.team}) — ${mvp.kills} kill`);
  lines.push("", "Cảm ơn các team đã tham gia! Muốn có tương lai — đăng ký Custom AT 🔥");
  return lines.join("\n");
}

/** Reminder window: from `before` minutes before the slot until it starts. */
export function reminderDue(slot: string, nowMinutes: number, before: number): boolean {
  const at = slotMinutes(slot);
  if (at === 9999 || !before) return false;
  return nowMinutes >= at - before && nowMinutes < at;
}

/** The pre-match reminder posted in a board's ID/password box. */
export function reminderMessage(r: { slot: string; boardNo: number; kind: BoardKind; minutes: number; teams: { seat: number; name: string; check: { logo: boolean; name: boolean; code: boolean } | null }[] }): string {
  const left = r.minutes >= 60 && r.minutes % 60 === 0 ? `${r.minutes / 60} TIẾNG` : `${r.minutes} PHÚT`;
  const mark = (ok: boolean) => (ok ? "✅" : "❌");
  const lines = [
    `⏰ CÒN ${left} NỮA LÀ BẮN ${slotClock(r.slot)} B${r.boardNo} (${KIND_LABEL[r.kind].toUpperCase()})`,
    "",
    "📌 Các team hoàn thành ngay trên link đăng ký team bot đã gửi:",
    r.kind === "giai" ? "🖼️ LOGO TEAM | 📝 TÊN TEAM | 🔑 CODE TÊN (ID game từng thành viên)" : "🖼️ LOGO TEAM | 📝 TÊN TEAM",
    "",
  ];
  for (const t of [...r.teams].sort((a, b) => a.seat - b.seat)) {
    lines.push(t.check ? `${keycap(t.seat)} ${t.name} — ${mark(t.check.logo)} logo ${mark(t.check.name)} tên${r.kind === "giai" ? ` ${mark(t.check.code)} code tên` : ""}` : `${keycap(t.seat)} ${t.name} — ❌ chưa hoàn thành đăng ký`);
  }
  lines.push("", "Mất link? Nhắn riêng bot: /link", "Team nào còn ❌ hoàn thành trước giờ bắn nhé!");
  return lines.join("\n");
}
