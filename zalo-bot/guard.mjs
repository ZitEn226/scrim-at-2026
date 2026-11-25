// Chống phá box — luật thuần (không gọi Zalo), dùng chung cho bot và bài kiểm tra trên web.

/** Cài đặt mặc định; admin đổi trên web (trang Bot Zalo → Chống phá). */
export const DEFAULT_GUARD = {
  /** bật/tắt toàn bộ chống phá */
  enabled: true,
  /** người thường gửi link → kick */
  kickLinks: true,
  /** người thường tag tất cả (@All) → kick */
  kickTagAll: true,
  /** tag từ N người trở lên trong 1 tin → kick (0 = tắt) */
  massMention: 5,
  /** gửi từ N tin trở lên trong `floodSeconds` giây → kick (0 = tắt) */
  floodCount: 6,
  floodSeconds: 10,
  /** tin dài quá N ký tự (spam chữ) → kick (0 = tắt) */
  maxLength: 1500,
  /** chặn luôn người bị kick để không vào lại bằng link */
  blockKicked: false,
  /** thu hồi tin phá trước khi kick */
  deleteSpam: true,
  /** tên miền được phép gửi (VD trang đăng ký team của bạn) */
  allowDomains: [],
  /** nhắc trước giờ bắn (phút) trong box ID-MK; 0 = tắt */
  remindBeforeMin: 60,
};

export function guardSettings(raw) {
  const g = { ...DEFAULT_GUARD, ...(raw && typeof raw === "object" ? raw : {}) };
  g.allowDomains = Array.isArray(g.allowDomains) ? g.allowDomains.map((d) => String(d).toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "")).filter(Boolean) : [];
  return g;
}

const TLD = "com|net|org|vn|me|io|ly|gg|xyz|link|info|shop|site|top|online|club|app|dev|tk|ml|ga|cf|cc|co|biz|live|store|pro|fun|vip|asia|today|click|icu|win|bet|tv|us|uk|ru|cn|in";
const URL_RE = /(?:https?:\/\/|www\.)[^\s]+/gi;
const BARE_RE = new RegExp(`\\b((?:[a-z0-9-]{1,63}\\.)+(?:${TLD}))(?:\\/[^\\s]*)?\\b`, "gi");

/** Tên miền của mọi link trong tin (http://…, www.…, hoặc dạng abc.com, zalo.me/g/…). */
export function linkDomains(text) {
  if (!text) return [];
  const out = new Set();
  for (const m of text.match(URL_RE) ?? []) out.add(m.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0]);
  const bare = text.replace(URL_RE, " ");
  for (const m of bare.matchAll(BARE_RE)) out.add(m[1].toLowerCase().replace(/^www\./, ""));
  return [...out].filter(Boolean);
}

/** Có link không được phép (tên miền con của tên miền cho phép thì vẫn được). */
export function hasForbiddenLink(text, allowDomains = []) {
  return linkDomains(text).some((d) => !allowDomains.some((a) => d === a || d.endsWith(`.${a}`)));
}

/** Tag tất cả: Zalo gửi mention type 1 (hoặc uid -1), hoặc chữ @All / @Tất cả. */
export function isTagAll(text, mentions) {
  if ((mentions ?? []).some((m) => m && (m.type === 1 || String(m.uid) === "-1"))) return true;
  return /(^|\s)@(all|tất\s*cả|tat\s*ca|everyone|mọi\s*người)\b/i.test(text || "");
}

/**
 * Xét một tin của người thường (admin không bao giờ bị xét).
 * `recent`: các mốc thời gian (ms) người này đã gửi trong box, kể cả tin này.
 * Trả về { action: "kick" | "none", reason }.
 */
export function judge({ text = "", mentions = [], isAdmin = false, recent = [], now = Date.now(), settings }) {
  const g = guardSettings(settings);
  if (!g.enabled || isAdmin) return { action: "none", reason: "" };
  if (g.kickLinks && hasForbiddenLink(text, g.allowDomains)) return { action: "kick", reason: "gửi link" };
  if (g.kickTagAll && isTagAll(text, mentions)) return { action: "kick", reason: "tag tất cả" };
  const people = new Set((mentions ?? []).map((m) => String(m.uid)).filter((u) => u && u !== "-1"));
  if (g.massMention > 0 && people.size >= g.massMention) return { action: "kick", reason: `tag ${people.size} người` };
  if (g.maxLength > 0 && text.length > g.maxLength) return { action: "kick", reason: "spam tin quá dài" };
  if (g.floodCount > 0) {
    const inWindow = recent.filter((t) => now - t <= g.floodSeconds * 1000).length;
    if (inWindow >= g.floodCount) return { action: "kick", reason: `spam ${inWindow} tin trong ${g.floodSeconds} giây` };
  }
  return { action: "none", reason: "" };
}

/** Giờ bắn của khung ("20H" → 1200, "23H40" → 1420 phút trong ngày). */
export function slotMinutes(slot) {
  const m = String(slot).match(/^(\d{1,2})H(\d{2})?$/);
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : null;
}

/** Đến lúc nhắc chưa: từ `before` phút trước giờ bắn cho tới giờ bắn. */
export function dueReminder(slot, nowMinutes, before) {
  const at = slotMinutes(slot);
  if (at === null || !before) return false;
  return nowMinutes >= at - before && nowMinutes < at;
}

// ---------- gửi mã QR thanh toán khi thành viên nhắn "qr", "mã", "stk" ----------
export const DEFAULT_PAY_TEXT = [
  "🏦 THÔNG TIN THANH TOÁN",
  "💳 STK: 102050877",
  "🏛️ Ngân hàng: MB Bank",
  "👤 Chủ TK: MAI NGUYEN HOANG SINH",
  "📝 Nội dung CK: Không có",
  "✅ Chuyển khoản xong nhắn mình một tiếng nha 😉",
].join("\n");

export const DEFAULT_PAY = {
  /** bật/tắt tự gửi QR */
  enabled: true,
  /** từ khoá (đứng riêng thành một từ trong tin ngắn) */
  keywords: ["qr", "mã", "stk"],
  /** chữ gửi kèm ảnh QR */
  text: DEFAULT_PAY_TEXT,
  /** ảnh: "default" = ảnh QR có sẵn, "none" = chỉ gửi chữ, còn lại = ảnh admin tải lên */
  image: "default",
  /** trong 1 box, gửi xong thì chờ N giây mới gửi lại (nhiều người hỏi cùng lúc chỉ gửi 1 lần) */
  cooldownSec: 20,
};

const word = (s) => String(s ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim();

export function payInfoSettings(raw) {
  const p = { ...DEFAULT_PAY, ...(raw && typeof raw === "object" ? raw : {}) };
  p.keywords = (Array.isArray(p.keywords) ? p.keywords : DEFAULT_PAY.keywords).map(word).filter(Boolean).slice(0, 20);
  p.text = typeof p.text === "string" ? p.text.slice(0, 1500) : DEFAULT_PAY_TEXT;
  p.image = typeof p.image === "string" && p.image ? p.image : "default";
  p.cooldownSec = Math.max(0, Math.min(600, Math.round(Number(p.cooldownSec) || 0)));
  p.enabled = p.enabled !== false;
  return p;
}

/** Chữ mặc định gửi kèm QR trong box tính điểm (mua lượt /td). */
export const DEFAULT_PAY_TD_TEXT = [
  "🏦 MUA LƯỢT TÍNH ĐIỂM",
  "💳 STK: 102050877",
  "🏛️ Ngân hàng: MB Bank",
  "👤 Chủ TK: MAI NGUYEN HOANG SINH",
  "📝 Nội dung CK: ghi đúng mã bot gửi",
  "✅ Chuyển xong gửi ảnh bill vào box, admin xác nhận là có lượt",
].join("\n");

/**
 * QR thứ 2 cho box tính điểm (box role "score", /mualuot, hết lượt). Lưu trong pay_info.td.
 * Từ khoá và thời gian chờ dùng chung với QR box custom.
 */
export function payTdSettings(raw) {
  const t = raw && typeof raw === "object" && raw.td && typeof raw.td === "object" ? raw.td : {};
  return {
    enabled: t.enabled !== false,
    text: typeof t.text === "string" ? t.text.slice(0, 1500) : DEFAULT_PAY_TD_TEXT,
    image: typeof t.image === "string" && t.image ? t.image : "default",
  };
}

/** Box nào dùng QR nào: box tính điểm → "td", còn lại (box chính, box ID-MK, nhắn riêng) → "custom". */
export const payKindOf = (role) => (role === "score" ? "td" : "custom");

/** Những từ làm tin có "mã" nhưng không hỏi số tài khoản (mã logo, code tên…). */
const NOT_PAY = new Set(["logo", "code", "phòng", "phong", "pass", "mk", "id"]);

/**
 * Tin có hỏi QR/STK không: tin ngắn (tối đa 6 từ) có một từ khoá đứng riêng.
 * VD "qr", "mã", "stk", "cho xin stk", "QR đâu ad" → có; "mã logo nhập ở đâu", "stkkk" → không.
 */
export function wantsPayInfo(text, keywords = DEFAULT_PAY.keywords) {
  const t = word(text);
  if (!t) return false;
  const tokens = t.split(" ");
  if (tokens.length > 6 || tokens.some((x) => NOT_PAY.has(x))) return false;
  const padded = ` ${t} `;
  return keywords.map(word).filter(Boolean).some((k) => padded.includes(` ${k} `));
}
