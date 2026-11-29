// Bot Zalo Custom AT — chạy 24/7 trên VPS bằng một tài khoản Zalo phụ, trong nhiều box cùng lúc.
// Việc của bot: xếp team vào bảng khi admin reply bill, gửi bảng, tự duyệt đúng người vào box ID-MK,
// gửi link đăng ký team, nhắc trước giờ bắn, gửi bảng tổng khi gõ /tongtran, gửi mã QR thanh toán
// khi có người nhắn "qr", "mã", "stk" và chống phá box.
// Mọi dữ liệu nằm trên web; bot chỉ chuyển tin qua lại.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Zalo, ThreadType, GroupEventType, LoginQRCallbackEventType } from "zca-js";
import { guardSettings, payInfoSettings, payKindOf, payTdSettings, wantsPayInfo } from "./guard.mjs";
import { approvedUids, deliverWelcomes } from "./welcome.mjs";
import { deliverArchives, normalizeArchiveLogo } from "./archives.mjs";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const file = (n) => path.join(DIR, n);

// ---------- cấu hình ----------
if (fs.existsSync(file(".env"))) {
  for (const line of fs.readFileSync(file(".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const SITE = (process.env.SITE_URL || "").replace(/\/$/, "");
const KEY = process.env.BOT_KEY || "";
const ENV_ADMINS = (process.env.ADMIN_ZALO_IDS || "").split(",").map((s) => s.trim()).filter(Boolean);
const QR_PORT = Number(process.env.QR_PORT || 3939);
if (!SITE || !KEY) { console.error("Thiếu SITE_URL hoặc BOT_KEY trong file .env"); process.exit(1); }
const SITE_HOST = new URL(SITE).hostname.replace(/^www\./, "");

const log = (...a) => console.log(new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- trạng thái lưu trên đĩa ----------
const STATE_FILE = file("state.json");
let state = { groupIds: {} };
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) }; } catch {}
const save = () => fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1));

// ---------- gọi web ----------
async function site(action, body = {}) {
  const res = await fetch(`${SITE}/api/public/zalo-bot/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("Mã bot sai — copy lại 'Mã bot' ở trang Bot Zalo trên web vào file .env");
  if (!res.ok) throw new Error(data.error || `Web trả lỗi ${res.status}`);
  return data;
}

// tin nhắn có thể là chữ thường hoặc dạng thẻ/link (title/description/href) — gom hết thành chữ
function textOf(content) {
  if (typeof content === "string") return content;
  if (!content || typeof content !== "object") return "";
  const parts = [content.title, content.description, content.msg, content.text, content.href, typeof content.params === "string" ? content.params : ""];
  return parts.filter((x) => typeof x === "string" && x.trim()).join("\n");
}

// ---------- ảnh ----------
/** Loại ảnh + kích thước (Zalo cần biết rộng/cao): PNG, JPG, WebP. */
function imageInfo(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { ext: "png", width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { ext: "jpg", width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
    return { ext: "jpg", width: 1080, height: 1080 };
  }
  if (buf.length > 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const kind = buf.toString("ascii", 12, 16);
    if (kind === "VP8X") return { ext: "webp", width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (kind === "VP8 ") return { ext: "webp", width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { ext: "webp", width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) }; }
    return { ext: "webp", width: 1080, height: 1080 };
  }
  return { ext: "png", width: 1080, height: 1080 };
}
async function imageAttachment(url, name) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Không tải được ảnh (${res.status})`);
  const data = Buffer.from(await res.arrayBuffer());
  const { ext, width, height } = imageInfo(data);
  return { data, filename: `${name}.${ext}`, metadata: { totalSize: data.length, width, height } };
}

/**
 * Bảng điểm /td: web gửi hình vẽ (SVG) + link phông chữ, bot vẽ ra ảnh (gói @resvg/resvg-js).
 * Cho nhanh: lớp nền (phông, tiêu đề, quảng cáo) vẽ 1 lần rồi giữ lại, mỗi lần chỉ vẽ lớp bảng;
 * ảnh/logo tải 1 lần rồi giữ; logo thu nhỏ trước khi vẽ; gửi ảnh JPG nhẹ (sharp, không có thì jpeg-js).
 */
const fontCache = new Map();
async function cachedFont(url) {
  const name = path.basename(new URL(url).pathname);
  const local = file(`.font-${name}`);
  if (fontCache.has(url)) return fontCache.get(url);
  if (!fs.existsSync(local)) { const r = await fetch(url); if (!r.ok) throw new Error(`Không tải được phông chữ (${r.status})`); fs.writeFileSync(local, Buffer.from(await r.arrayBuffer())); }
  fontCache.set(url, local);
  return local;
}
const optional = new Map();
async function optionalModule(name) {
  if (!optional.has(name)) optional.set(name, import(name).then((m) => m.default ?? m).catch(() => null));
  return optional.get(name);
}
const resvgModule = () => import("@resvg/resvg-js");

const imgCache = new Map(); // key -> { buf: Promise<Buffer|null>, at }
const imgKey = (href, small) => { try { const u = new URL(href); return `${small ? "s" : "f"}|${u.origin}${u.pathname}`; } catch { return `${small ? "s" : "f"}|${href}`; } };
/** Thu nhỏ logo (logo vẽ có 44px, ảnh gốc thường cả nghìn px) — vẽ nhanh hơn nhiều. */
async function shrinkImage(buf, size) {
  const sharp = await optionalModule("sharp");
  if (sharp) { try { return await sharp(buf).resize(size, size, { fit: "inside", withoutEnlargement: true }).png().toBuffer(); } catch {} }
  try {
    const { Resvg } = await resvgModule();
    const href = "https://img.invalid/x";
    const r = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><image href="${href}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"/></svg>`, { fitTo: { mode: "original" } });
    for (const h of r.imagesToResolve()) r.resolveImage(h, buf);
    return r.render().asPng();
  } catch { return buf; }
}
function loadImage(href, small) {
  const k = imgKey(href, small);
  const hit = imgCache.get(k);
  const ttl = /token=|sign/i.test(href) ? 30 * 60_000 : 24 * 3600_000; // logo team có thể đổi; ảnh của web thì cố định
  if (hit && Date.now() - hit.at < ttl) return hit.buf;
  const buf = (async () => {
    const res = await fetch(href, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const raw = Buffer.from(await res.arrayBuffer());
    return small ? shrinkImage(raw, 112) : raw;
  })();
  imgCache.set(k, { buf, at: Date.now() });
  buf.then((b) => { if (!b) imgCache.delete(k); }, () => imgCache.delete(k));
  if (imgCache.size > 400) imgCache.delete(imgCache.keys().next().value);
  return buf;
}
/** SVG → ảnh thô (chưa nén). `extra` = ảnh có sẵn theo link (lớp nền). */
async function rasterize(svg, fonts, { small = false, extra = {} } = {}) {
  const { Resvg } = await resvgModule();
  const fontFiles = await Promise.all((fonts || []).map(cachedFont));
  const r = new Resvg(svg, { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "AT Wide" }, fitTo: { mode: "original" } });
  await Promise.all([...new Set(r.imagesToResolve())].map(async (href) => {
    try { const buf = extra[href] ?? (await loadImage(href, small)); if (buf) r.resolveImage(href, buf); } catch {}
  }));
  return r.render();
}
/** Ảnh vẽ xong → JPG (nhẹ, gửi nhanh) hoặc PNG nếu máy chưa có gói nén JPG. */
async function encodeImage(img) {
  const sharp = await optionalModule("sharp");
  if (sharp) { try { return { data: await sharp(img.pixels, { raw: { width: img.width, height: img.height, channels: 4 } }).jpeg({ quality: 88 }).toBuffer(), ext: "jpg" }; } catch {} }
  const jpeg = await optionalModule("jpeg-js");
  if (jpeg?.encode) { try { return { data: Buffer.from(jpeg.encode({ data: img.pixels, width: img.width, height: img.height }, 86).data), ext: "jpg" }; } catch {} }
  return { data: img.asPng(), ext: "png" };
}
const baseLayers = new Map(); // mã lớp nền -> PNG
const hashOf = async (s) => (await import("node:crypto")).createHash("sha1").update(s).digest("hex").slice(0, 16);
async function baseLayer(svg, fonts) {
  const key = await hashOf(svg);
  if (baseLayers.has(key)) return baseLayers.get(key);
  const disk = file(`.td-base-${key}.png`);
  let png = fs.existsSync(disk) ? fs.readFileSync(disk) : null;
  if (!png) {
    const t = Date.now();
    png = (await rasterize(svg, fonts)).asPng();
    try {
      for (const f of fs.readdirSync(DIR)) if (/^\.td-base-.*\.png$/.test(f)) fs.unlinkSync(file(f));
      fs.writeFileSync(disk, png);
    } catch {}
    log(`Đã vẽ sẵn nền bảng điểm (${Date.now() - t}ms)`);
  }
  baseLayers.clear();
  baseLayers.set(key, png);
  return png;
}
/** Ảnh bảng điểm /td: 2 lớp nếu web có gửi (nhanh), không thì vẽ cả ảnh như cũ. */
async function renderBoard(r) {
  if (r.layers?.base && r.layers?.top) {
    const base = await baseLayer(r.layers.base, r.fonts);
    return encodeImage(await rasterize(r.layers.top, r.fonts, { small: true, extra: { [r.layers.baseHref]: base } }));
  }
  return encodeImage(await rasterize(r.svg, r.fonts));
}
/** Vẽ sẵn lớp nền ngay khi bot chạy và mỗi khi admin đổi giá / khung giờ trên web. */
async function warmBoard() {
  try {
    const b = await site("td-base");
    if (b?.base) await baseLayer(b.base, b.fonts);
  } catch (e) { log("Chưa vẽ sẵn được nền bảng điểm:", e.message); }
}
/** Máy chưa cài gói vẽ ảnh (cài bot từ bản cũ) → tự cài, khỏi phải gửi bảng chữ. */
let depsTried = false;
async function ensureDeps() {
  const missing = [];
  try { await resvgModule(); } catch { missing.push("@resvg/resvg-js"); }
  if (!(await optionalModule("sharp"))) missing.push("sharp");
  if (!(await optionalModule("sharp")) && !(await optionalModule("jpeg-js"))) missing.push("jpeg-js");
  if (!missing.length || depsTried) return;
  depsTried = true;
  log(`Đang tự cài gói vẽ ảnh bảng điểm (${missing.join(", ")})…`);
  const { spawn } = await import("node:child_process");
  await new Promise((done) => {
    const p = spawn("npm", ["install", "--omit=dev", "--no-audit", "--no-fund", ...missing], { cwd: DIR, shell: true, stdio: "ignore" });
    p.on("exit", (code) => { log(code === 0 ? "Đã cài xong gói vẽ ảnh ✓" : `Không tự cài được (mã ${code}) — chạy lại lệnh cài bot trên trang Bot Zalo.`); done(); });
    p.on("error", () => done());
  });
  optional.clear();
}

// ---------- đăng nhập Zalo ----------
const SESSION = file("session.json");
const zalo = new Zalo({ selfListen: true, checkUpdate: false, logging: false });
let api;

async function login() {
  if (fs.existsSync(SESSION)) {
    try {
      api = await zalo.login(JSON.parse(fs.readFileSync(SESSION, "utf8")));
      log("Đăng nhập Zalo bằng phiên đã lưu ✓");
      return;
    } catch (e) { log("Phiên cũ hết hạn, cần quét QR lại:", e.message); }
  }
  const server = http.createServer((req, res) => {
    if (req.url?.startsWith("/qr") && fs.existsSync(file("qr.png"))) { res.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" }); fs.createReadStream(file("qr.png")).pipe(res); }
    else { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end('<meta http-equiv="refresh" content="5"><body style="background:#111;color:#eee;font:16px sans-serif;text-align:center"><h2>Mở Zalo trên điện thoại của tài khoản bot → Quét mã</h2><img src="/qr?' + Date.now() + '" width="360"></body>'); }
  }).listen(QR_PORT);
  log(`Mở http://localhost:${QR_PORT} trên trình duyệt ngay máy đang chạy bot (hoặc http://IP-VPS:${QR_PORT} nếu mở từ máy khác), rồi dùng Zalo của tài khoản bot quét mã QR.`);
  log("Mã QR cũng hiện trên web: trang Bot Zalo → mục 1 · Kết nối bot (quét ngay ở đó cũng được).");
  api = await zalo.loginQR({ qrPath: file("qr.png") }, async (ev) => {
    if (ev.type === LoginQRCallbackEventType.QRCodeGenerated) {
      await ev.actions.saveToFile(file("qr.png"));
      log("Đã tạo mã QR mới.");
      // đưa mã lên web để admin quét ngay trên trang Bot Zalo, không cần vào VPS
      try { await site("login-qr", { image: fs.readFileSync(file("qr.png")).toString("base64") }); } catch (e) { log("Không đưa được mã QR lên web:", e.message); }
    }
    if (ev.type === LoginQRCallbackEventType.QRCodeExpired) { log("Mã QR hết hạn, tạo mã mới…"); ev.actions.retry(); }
    if (ev.type === LoginQRCallbackEventType.QRCodeScanned) { log(`Đã quét: ${ev.data.display_name} — bấm Đăng nhập trên điện thoại.`); site("login-qr", { scanned: String(ev.data.display_name || "") }).catch(() => {}); }
    if (ev.type === LoginQRCallbackEventType.GotLoginInfo) fs.writeFileSync(SESSION, JSON.stringify(ev.data));
  });
  server.close();
  try { fs.unlinkSync(file("qr.png")); } catch {}
  await site("login-qr", { done: true }).catch(() => {});
  log("Đăng nhập Zalo thành công ✓ (đã lưu phiên, lần sau không cần quét)");
}

// ---------- cấu hình từ web: admin, box chính, box ID-MK, bảng hôm nay ----------
let config = { adminIds: [], boxes: [], boards: [], disabledGroups: [], guard: guardSettings({}), pay: { ...payInfoSettings({}), imageUrl: null, imageKey: "" }, payTd: { ...payTdSettings({}), imageUrl: null, imageKey: "" } };
let ownId = "";
async function refreshConfig() {
  config = await site("config");
  config.guard = guardSettings(config.guard);
  config.pay = { ...payInfoSettings(config.pay), imageUrl: config.pay?.imageUrl || null, imageKey: config.pay?.imageKey || "" };
  // QR thứ 2 cho box tính điểm (web cũ chưa có thì dùng chung QR box custom)
  config.payTd = config.payTd ? { enabled: config.payTd.enabled !== false, text: config.payTd.text || config.pay.text, imageUrl: config.payTd.imageUrl || null, imageKey: config.payTd.imageKey || "" } : { enabled: config.pay.enabled, text: config.pay.text, imageUrl: config.pay.imageUrl, imageKey: config.pay.imageKey };
  if (!config.guard.allowDomains.includes(SITE_HOST)) config.guard.allowDomains.push(SITE_HOST);
  await resolveBoxes();
}
const disabled = (gid) => (config.disabledGroups || []).includes(String(gid));
const boxOf = (gid) => (config.boxes || []).find((b) => b.groupId === String(gid) && b.enabled);
const roomBoxes = () => (config.boxes || []).filter((b) => b.role === "room" && b.enabled && b.groupId);

/** Link box dán trên web → ID nhóm Zalo (báo lại cho web); box chưa có link → bot lấy link mời. */
async function resolveBoxes() {
  for (const b of config.boxes || []) {
    try {
      if (b.link && !b.groupId) {
        let gid = state.groupIds[b.link];
        let name = "";
        if (!gid) { const info = await api.getGroupLinkInfo({ link: b.link }); gid = String(info.groupId); name = info.name || ""; state.groupIds[b.link] = gid; save(); }
        await site("box-resolved", { id: b.id, groupId: gid, ...(name ? { name } : {}) });
        b.groupId = gid;
        log(`Đã nhận box ${name || gid} (${b.role === "main" ? "box chính" : b.role === "command" ? "box lệnh admin" : b.role === "score" ? "box tính điểm" : `ID-MK ${b.slot} B${b.boardNo}`})`);
      } else if (b.groupId && !b.link) {
        const d = await api.getGroupLinkDetail(b.groupId).catch(() => null);
        if (d?.link) { await site("box-resolved", { id: b.id, groupId: b.groupId, link: d.link }); b.link = d.link; }
      }
    } catch (e) {
      await site("box-resolved", { id: b.id, error: String(e.message || "Không đọc được link — bot đã ở trong box chưa?").slice(0, 190) }).catch(() => {});
    }
  }
}

// ---------- quản trị box (trưởng/phó nhóm) ----------
const groupAdmins = new Map(); // gid -> { at, ids:Set }
async function adminsOf(gid) {
  const c = groupAdmins.get(gid);
  if (c && Date.now() - c.at < 10 * 60_000) return c.ids;
  try {
    const info = (await api.getGroupInfo(gid))?.gridInfoMap?.[gid];
    const ids = new Set([info?.creatorId, ...(info?.adminIds || [])].filter(Boolean).map(String));
    groupAdmins.set(gid, { at: Date.now(), ids });
    return ids;
  } catch { return c?.ids || new Set(); }
}
async function isAdmin(uid, gid) {
  if (!uid) return false;
  if (uid === ownId || ENV_ADMINS.includes(uid) || (config.adminIds || []).includes(uid)) return true;
  return gid ? (await adminsOf(gid)).has(uid) : false;
}

// ---------- gửi tin: mỗi box một hàng riêng, nhiều box chạy song song ----------
const queues = new Map();
let lastSend = 0;
async function globalGap() {
  // Zalo chặn nếu gửi dồn dập: giữ tối thiểu 450ms giữa hai tin bất kỳ
  const wait = lastSend + 450 - Date.now();
  lastSend = Math.max(Date.now(), lastSend + 450);
  if (wait > 0) await sleep(wait);
}
function inThread(threadId, job) {
  const prev = queues.get(threadId) || Promise.resolve();
  const next = prev.catch(() => {}).then(job);
  const tail = next.catch(() => {}).finally(() => { if (queues.get(threadId) === tail) queues.delete(threadId); });
  queues.set(threadId, tail);
  return next;
}
function send(text, threadId, type, attachments, mentions) {
  return inThread(String(threadId), async () => {
    await globalGap();
    const msg = attachments || mentions ? { msg: text, ...(attachments ? { attachments } : {}), ...(mentions ? { mentions } : {}) } : text;
    const r = await api.sendMessage(msg, String(threadId), type);
    await sleep(700); // trong cùng một box vẫn nhắn từ từ
    return r;
  });
}
const sendGroup = (text, gid) => send(text, gid, ThreadType.Group);
/** Nhắn riêng; không nhắn được (chưa kết bạn…) thì gắn tên người đó trong box. */
async function sendPrivateOrMention(uid, text, gid, name) {
  try { await send(text, uid, ThreadType.User); return "dm"; }
  catch (e) {
    if (!gid) throw e;
    const tag = `@${name || "bạn"}`;
    await send(`${tag} ${text}`, gid, ThreadType.Group, undefined, [{ pos: 0, uid, len: tag.length }]);
    return "group";
  }
}

// ---------- ai đang ở box nào (mỗi tài khoản Zalo một ID duy nhất trên web) ----------
const seenMembers = new Map();
const seenGroups = new Map();
const groupNames = new Map();
function noteMember(uid, name, gid) {
  if (!uid || uid === ownId) return;
  const k = `${uid}|${gid || ""}`;
  if (!seenMembers.has(k)) seenMembers.set(k, { uid, name: name || "", ...(gid ? { groupId: gid } : {}) });
}
async function noteGroup(gid) {
  if (!gid || groupNames.has(gid)) return;
  groupNames.set(gid, "");
  try { const info = await api.getGroupInfo(gid); groupNames.set(gid, info?.gridInfoMap?.[gid]?.name || ""); } catch {}
  seenGroups.set(gid, { groupId: gid, name: groupNames.get(gid) || "" });
}
async function flushSeen() {
  if (!seenMembers.size && !seenGroups.size) return;
  const members = [...seenMembers.values()].slice(0, 300);
  const groups = [...seenGroups.values()].slice(0, 200);
  seenMembers.clear(); seenGroups.clear();
  try { await site("seen", { members, groups }); } catch (e) { log("Lỗi lưu thành viên:", e.message); }
}
async function loadAllGroups() {
  try {
    const all = await api.getAllGroups();
    const ids = Object.keys(all?.gridVerMap || {});
    for (let i = 0; i < ids.length; i += 20) {
      const part = ids.slice(i, i + 20);
      try {
        const info = await api.getGroupInfo(part);
        for (const id of part) {
          const g = info?.gridInfoMap?.[id];
          groupNames.set(id, g?.name || "");
          seenGroups.set(id, { groupId: id, name: g?.name || "" });
          if (g) groupAdmins.set(id, { at: Date.now(), ids: new Set([g.creatorId, ...(g.adminIds || [])].filter(Boolean).map(String)) });
        }
      } catch {}
    }
    log(`Bot đang ở ${ids.length} box — chạy song song tất cả.`);
  } catch (e) { log("Không lấy được danh sách box:", e.message); }
}


/** Mời tất cả thành viên (trừ trưởng/phó nhóm, admin và bot) ra khỏi box — dùng cho box ID-MK sau buổi. */
async function kickAll(gid) {
  const info = (await api.getGroupInfo(gid))?.gridInfoMap?.[gid];
  const keep = new Set([ownId, info?.creatorId, ...(info?.adminIds || []), ...ENV_ADMINS, ...(config.adminIds || [])].filter(Boolean).map(String));
  const uids = [...new Set([...(info?.memVerList || []).map((x) => String(x).split("_")[0]), ...(info?.memberIds || []).map(String)])].filter((u) => u && !keep.has(u));
  let done = 0;
  for (let i = 0; i < uids.length; i += 10) {
    const part = uids.slice(i, i + 10);
    try { const r = await api.removeUserFromGroup(part, gid); done += part.length - (r?.errorMembers?.length || 0); } catch (e) { log("Lỗi kick all:", e.message); }
    await sleep(1500);
  }
  return { done, total: uids.length };
}

// ---------- duyệt người xin vào box ID-MK ----------
const joinQueues = new Map();
function inJoin(gid, job) {
  const next = (joinQueues.get(gid) || Promise.resolve()).catch(() => {}).then(job);
  const tail = next.catch(() => {}).finally(() => { if (joinQueues.get(gid) === tail) joinQueues.delete(gid); });
  joinQueues.set(gid, tail);
  return next;
}
async function sendWelcomes(messages) {
  for (const gid of [...new Set(messages.map((m) => m.groupId))]) {
    if (disabled(gid) || boxOf(gid)?.role !== "room") continue;
    await inJoin(gid, async () => {
      state.welcomes ||= {};
      const cutoff = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
      for (const key of Object.keys(state.welcomes)) {
        const day = key.split("|")[1];
        if (day && day < cutoff) delete state.welcomes[key];
      }
      await deliverWelcomes(messages.filter((m) => m.groupId === gid), state.welcomes, {
        sendText: (id, text, mentions) => send(text, id, ThreadType.Group, undefined, mentions),
        sendVideo: (id, video) => inThread(String(id), async () => {
          await globalGap();
          await api.sendVideo(video, String(id), ThreadType.Group);
          await sleep(700);
        }),
        save,
        ack: (id) => site("ack", { kind: "entry_link", id }),
      });
    });
  }
}
async function handleJoined(gid, uids, members = []) {
  if (!uids.length || disabled(gid) || boxOf(gid)?.role !== "room") return;
  uids = [...new Set(uids)].filter((u) => u !== ownId);
  if (!uids.length) return;
  state.pendingJoins ||= {};
  const pendingKey = `${gid}|${[...uids].sort().join(",")}`;
  state.pendingJoins[pendingKey] = { gid, uids, members };
  save();
  for (const m of members) noteMember(String(m.id), m.dName || "", gid);
  const r = await site("joined", { groupId: gid, uids });
  const names = new Map(members.map((m) => [String(m.id), m.dName]));
  await sendWelcomes((r.messages || []).map((m) => ({ ...m, name: names.get(m.uid) || m.name })));
  delete state.pendingJoins[pendingKey];
  save();
}
async function handleJoin(gid, uids) {
  if (!uids.length || disabled(gid)) return;
  const box = boxOf(gid);
  if (!box || box.role !== "room") return;
  const r = await site("join", { groupId: gid, uids });
  if (r.approve?.length) {
    try {
      const result = await api.reviewPendingMemberRequest({ members: r.approve, isApprove: true }, gid);
      const accepted = approvedUids(r.approve, result);
      if (accepted.length) {
        log(`Duyệt ${accepted.length} người vào box ${groupNames.get(gid) || gid}`);
        await handleJoined(gid, accepted);
      }
    }
    catch (e) { log("Không duyệt được (bot cần là trưởng/phó nhóm):", e.message); }
  }
}
async function pendingTick() {
  for (const b of roomBoxes()) {
    try {
      const p = await api.getPendingGroupMembers(b.groupId);
      const uids = (p?.users || []).map((u) => String(u.uid)).filter(Boolean);
      if (uids.length) await handleJoin(b.groupId, uids);
    } catch {}
  }
}

// ---------- việc từ web ----------
/**
 * Đổi tài khoản bot (admin bấm trên web): đăng xuất Zalo ở máy này — tài khoản cũ trở lại bình thường —,
 * xoá phiên đã lưu rồi thoát; trình giữ bot chạy (pm2 / run.cmd / chay-bot.sh) bật lại bot và hiện mã QR mới.
 */
async function switchAccount() {
  log("Admin yêu cầu đổi tài khoản bot: đăng xuất tài khoản hiện tại…");
  await site("relogin-done").catch(() => {});
  try { await api.logout(); } catch (e) { log("Đăng xuất Zalo không trả lời (vẫn xoá phiên):", e.message); }
  try { fs.unlinkSync(SESSION); } catch {}
  log("Đã xoá phiên đăng nhập. Bot khởi động lại và hiện mã QR mới (trên web: trang Bot Zalo → mục 1).");
  setTimeout(() => process.exit(0), 1500);
}

async function sendPostedBoards(posts) {
  for (const p of posts || []) {
    try {
      await sendGroup(p.text, p.groupId);
      await site("ack", { kind: "board_post", id: p.id });
      log(`Đã gửi bảng tới box chính ${groupNames.get(p.groupId) || p.groupId}`);
    } catch (e) {
      log("Lỗi gửi bảng:", e.message);
      await site("ack", { kind: "board_post", id: p.id, error: String(e.message).slice(0, 200) }).catch(() => {});
    }
  }
}
async function fullNotice(r, gid, commandText) {
  if (!r.full) return;
  const no = r.boardNo || String(commandText).match(/B(?:ANG|ẢNG)?(\d{1,2})/i)?.[1] || "1";
  await sendGroup(`✅ ĐỦ B${no} — tất cả slot đều là team thật!`, gid);
}
async function commandResult(r, gid, commandText) {
  if (r.text) await sendGroup(r.text, gid);
  if (r.posts?.length) await sendPostedBoards(r.posts);
  else if (r.boardText) await sendGroup(r.boardText, gid);
  await fullNotice(r, gid, commandText);
}

async function workTick() {
  const w = await site("work");
  if (w.relogin) return switchAccount();
  state.archives ||= {};
  try {
    await deliverArchives(w.archives || [], state.archives, {
      persist: save,
      ack: (id, kind) => site("ack", {id, kind}),
      send: async (job, kind) => {
        const {zipSync} = await import("fflate");
        const p = job.payload;
        if (kind === "room_sheet") {
          const fonts = (p.fonts || []).map((u) => new URL(u, SITE).toString());
          const png = Buffer.from((await rasterize(p.sheet, fonts)).asPng());
          return send(`BẢNG LOGO — ${p.label}`, job.groupId, ThreadType.Group, [{ data: png, filename: `bang-logo-${p.label}.png`, metadata: { width: 980, height: 1230, totalSize: png.length } }]);
        }
        const files = {};
        if (kind === "logo_zip") {
          const frameResponse = p.frame ? await fetch(new URL(p.frame, SITE)) : null;
          if (frameResponse && !frameResponse.ok) throw new Error("Không tải được khung logo; sẽ thử lại.");
          const frame = frameResponse ? Buffer.from(await frameResponse.arrayBuffer()) : undefined;
          for (const logo of p.logos) {
            files[logo.name] = await normalizeArchiveLogo(logo, frame);
          }
          files["danh-sach.txt"] = Buffer.from(p.roster);
        } else files["PlayerNameOverwrite.json"] = Buffer.from(p.codeJson);
        const data = Buffer.from(zipSync(files));
        await send(`${kind === "logo_zip" ? "LOGO" : "CODE TÊN"} — ${p.label}`,job.groupId,ThreadType.Group,[{data,filename:`${kind}-${p.label}.zip`,metadata:{totalSize:data.length}}]);
        log("Đã gửi ZIP",kind,p.label);
      }
    });
  } catch (e) { log("ZIP chưa gửi xong, sẽ thử lại:", e.message); }
  await sendPostedBoards(w.boardPosts || []);
  try { await sendWelcomes(w.entryLinks || []); }
  catch (e) { log("Lỗi gửi hướng dẫn đăng ký:", e.message); }
  for (const pending of Object.values(state.pendingJoins || {})) {
    try { await handleJoined(pending.gid, pending.uids, pending.members); }
    catch (e) { log("Sẽ thử lại hướng dẫn thành viên mới:", e.message); }
  }
  for (const n of w.tdNotices || []) {
    try {
      // báo ngay trong box người đó mua (gắn tên), không được thì nhắn riêng
      const tag = `@${n.name || "bạn"}`;
      await send(`${tag} ${n.text}`, n.groupId, ThreadType.Group, undefined, [{ pos: 0, uid: n.uid, len: tag.length }]).catch(() => sendPrivateOrMention(n.uid, n.text, undefined));
      await site("ack", { kind: "td_purchase", id: n.id }); log(`Đã báo kết quả mua lượt cho ${n.name || n.uid}`); }
    catch (e) { log("Lỗi báo mua lượt:", e.message); }
  }
  for (const r of w.reminders || []) {
    try {
      const mentions = [];
      let tags = "";
      for (const uid of r.uids || []) {
        const tag = `@${uid}`;
        mentions.push({ pos: tags.length, uid, len: tag.length });
        tags += `${tag} `;
      }
      await send(`${tags}\n${r.text}`, r.groupId, ThreadType.Group, undefined, mentions);
      await site("ack", { kind: "reminder", id: r.boardId });
      log("Đã nhắc trước giờ bắn trong box ID-MK");
    } catch (e) { log("Lỗi nhắc giờ:", e.message); }
  }
}

// ---------- gửi mã QR thanh toán (2 loại: box custom và box tính điểm) ----------
const payCooldown = new Map(); // "kind:threadId" -> ms
const payImage = { custom: { key: "", file: null }, td: { key: "", file: null } };
const payOf = (kind) => (kind === "td" ? { ...config.pay, ...config.payTd } : config.pay);
const payKindFor = (gid) => payKindOf(boxOf(gid)?.role);
async function sendPayInfo(threadId, type, kind = "custom") {
  const p = payOf(kind);
  if (!p?.enabled) return;
  const key = `${kind}:${threadId}`;
  const last = payCooldown.get(key) || 0;
  if (Date.now() - last < (p.cooldownSec || 0) * 1000) return; // vừa gửi xong, nhiều người hỏi cùng lúc chỉ gửi 1 lần
  payCooldown.set(key, Date.now());
  let files;
  if (p.imageUrl) {
    try {
      const c = payImage[kind];
      if (c.key !== p.imageKey || !c.file) payImage[kind] = { key: p.imageKey, file: await imageAttachment(p.imageUrl, kind === "td" ? "ma-qr-mua-luot" : "ma-qr-thanh-toan") };
      files = [payImage[kind].file];
    } catch (e) { log("Không tải được ảnh QR, chỉ gửi chữ:", e.message); }
  }
  await send(p.text || "Thông tin thanh toán", threadId, type, files);
  log(`Đã gửi mã QR ${kind === "td" ? "box tính điểm" : "box custom"} ${type === ThreadType.Group ? `trong box ${groupNames.get(threadId) || threadId}` : "nhắn riêng"}`);
}
const asksPay = (text, kind = "custom") => !!payOf(kind)?.enabled && wantsPayInfo(text, config.pay.keywords);

// ---------- lệnh ----------
const HELP = [
  "🤖 BOT CUSTOM AT",
  "",
  "• Gửi bill trong box chính → admin kiểm tra và xếp team bạn vào bảng",
  "• Bấm link box ID-MK trong bảng → Xin vào nhóm → bot tự duyệt đúng người đã đăng ký",
  "• Bot nhắn riêng link để bạn đăng ký TÊN TEAM, LOGO & CODE TÊN",
  "• Nhắn qr / mã / stk → bot gửi mã QR thanh toán",
  "• /slot → xem bảng nào còn chỗ",
  "• /id → xem ID của bạn",
  "• Nhắn riêng bot /link → nhận lại link team",
  "",
  "📊 TÍNH ĐIỂM (box tính điểm)",
  "• /td + ID game → chọn khung giờ → bot gửi bảng điểm",
  "• Tính trận ngày trước: /td ID hqua (hôm qua) · /td ID hkia · /td ID 3ngay · /td ID 20/11",
  "• Bỏ trận: /td ID xoa2 (chỉ bỏ trận 2) · /td ID xoa1,2 (bỏ trận 1 và 2)",
  "• Champion Rush: /td ID cpr55 (đổi 55 thành mốc tuỳ chọn) — đủ mốc rồi BOOYAH trận sau để vô địch",
  "• /diemdanh → +3 lượt mỗi ngày · đăng ký phòng thường +4 · phòng giải +8",
  "• /luot → xem số lượt còn lại",
  "• /mualuot → mua 100 lượt giá 10K: chuyển khoản theo QR, gửi ảnh bill, admin xác nhận là có lượt",
].join("\n");
const ADMIN_HELP = [
  "🛠 LỆNH ADMIN",
  "",
  "• Reply bill người chơi: TÊN TEAM GIỜ B# GIÁ — VD: AT 13H B1 25K (phòng giải) · AT 20H B2 8K (phòng thường)",
  "• Reply tin nhắn người chơi: /huy → huỷ slot của người đó hôm nay (có nhiều slot thì gõ /huy 13H B1)",
  "• /boxlenh → đặt box đang chat làm box lệnh admin",
  "• Box lệnh: /bang 13H B1 25K → gửi bảng tới TẤT CẢ box chính",
  "• Box lệnh: reply tin đăng ký VCA với /thay AT,VCA 13H B1 25K → VCA thay AT, kể cả quyền tự duyệt",
  "• Box lệnh: /xoa AT 13H B1 25K → xoá slot AT",
  "• Box lệnh: /slotao AT,VCA,BCE 13H B1 25K → lên slot ảo, đăng ký thật tự thay dần",
  "• /them AT,VCA,BCE → thêm nhiều team thật theo box ID-MK hiện tại",
  "• /them AT,VCA,BCE 20H B2 8K → thêm team vào bảng được chỉ định",
  "• /bang 13H B1 25K → gửi lại bảng",
  "• /xoabang 10H B1 25K, 13H B2 25K → xoá một hoặc nhiều bảng hôm nay",
  "• /guiall 10H → gửi mọi bảng 10H; /guiall all → mọi khung giờ còn chạy/sắp diễn ra",
  "• /guiall 10H B1 25K, 13H B2 25K → chỉ gửi các bảng được chỉ định",
  "• /autobang 18H → gửi ngay MỌI bảng 18H từ lúc bật, tự dừng từ 18:08",
  "• /autobang 18H,20H,23H40 → bật tự gửi nhiều khung giờ",
  "• /stopautobang → dừng tất cả; /stopautobang 18H,20H → dừng khung được chọn",
  "• Khung nào chưa /autobang thì không tự gửi; /bang và /guiall vẫn gửi tay",
  "• /tongtran → gửi ảnh bảng điểm tổng + MVP tổng (sau 4 trận)",
  "• Box ID-MK: admin chỉ gửi ID game (trên 8 số), không cần /td → bot tính đúng khung giờ của box",
  "• Box tính điểm: /td + ID game → chọn khung giờ",
  "  thêm hqua / 20/11 để tính ngày trước, xoa2 (bỏ trận 2) / xoa1,2 (bỏ trận 1 và 2) — VD: 123456789 hqua xoa1",
  "  thêm cpr55 để tính Champion Rush mốc 55 (số tuỳ chọn): đủ mốc kích hoạt, BOOYAH trận sau vô địch",
  "• /boxchinh → đặt box đang chat làm box chính",
  "• /boxtinhdiem → đặt box đang chat làm box tính điểm (mọi người dùng /td)",
  "• Reply bill mua lượt: /congluot → +100 lượt (gói 10K) · /congluot 10 → +10 lượt · /truluot 3 → trừ 3 lượt",
  "• /boxidmk 20H B1 25K → đặt box đang chat làm box ID-MK của bảng đó",
  "• /kickall → mời hết thành viên ra khỏi box ID-MK (gõ /kickall OK để xác nhận)",
  "• /khoabox → khoá đổi tên/ảnh, ghim, ghi chú, bình chọn; bật duyệt thành viên",
  "• /khoachat · /mochat → tắt/mở chat cho thành viên",
].join("\n");

const kickAllAsk = new Map(); // gid -> ms
const tdAsk = new Map(); // "gid:uid" -> { id, at }
const buyAsk = new Map(); // "gid:uid" -> ms (vừa gõ /mualuot, chờ ảnh bill)
/**
 * Web tính điểm xong → bot vẽ ảnh và gửi kèm chữ (box tính điểm và box ID-MK như nhau).
 * Gửi ảnh lỗi thì thử lại 1 lần; vẽ không được mới gửi bảng chữ (và tự cài gói vẽ cho lần sau).
 */
async function tdDeliver(r, gid) {
  if (!r.done) return sendGroup(r.text, gid);
  const t0 = Date.now();
  let pic;
  try { pic = await renderBoard(r); }
  catch (e) {
    log("Không vẽ được ảnh bảng điểm, gửi bảng chữ:", e.message);
    void ensureDeps();
    return sendGroup(`${r.text}\n\n${r.table}`, gid);
  }
  const drawn = Date.now() - t0;
  const name = `bang-diem-${Date.now()}`;
  const attach = () => { const { width, height } = imageInfo(pic.data); return [{ data: pic.data, filename: `${name}.${pic.ext}`, metadata: { totalSize: pic.data.length, width, height } }]; };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await send(r.text, gid, ThreadType.Group, attach());
      log(`Đã gửi ảnh bảng điểm /td trong box ${groupNames.get(gid) || gid} (vẽ ${drawn}ms, tổng ${Date.now() - t0}ms, ${Math.round(pic.data.length / 1024)}KB)`);
      return;
    } catch (e) {
      log(`Gửi ảnh bảng điểm lỗi (lần ${attempt}):`, e.message);
      if (attempt === 1) await sleep(1500);
    }
  }
  await sendGroup(`${r.text}\n\n${r.table}`, gid);
}
async function onGroupMessage(m, text, gid, from, admin) {
  const t = text.trim();
  if (/^\/(help|menu|lenh|lệnh)\b/i.test(t)) return sendGroup(admin ? `${HELP}\n\n${ADMIN_HELP}` : HELP, gid);
  if (/^\/slot\b/i.test(t)) return sendGroup((await site("slot")).text, gid);
  if (/^\/id\b/i.test(t)) {
    const r = await site("member-id", { uid: from, name: m.data.dName || "" });
    return sendGroup(`🆔 ${m.data.dName || "Bạn"}: ${r.id || "?"} (Zalo ${from})`, gid);
  }
  if (/^\/(diemdanh|điểm\s*danh|diem\s*danh)\b/i.test(t)) return sendGroup((await site("td-checkin", { uid: from, name: m.data.dName || "", groupId: gid })).text, gid);
  if (/^\/(luot|lượt)\b/i.test(t)) return sendGroup((await site("td-turns", { uid: from })).text, gid);
  // mua lượt: /mualuot [số gói] → mã chuyển khoản + QR; ảnh bill gửi trong 30 phút được gắn vào giao dịch
  const buy = t.match(/^\/(mualuot|mua\s*lượt|mua\s*luot)\s*(\d{1,2})?\s*$/i);
  if (buy) {
    const packs = Math.min(10, Math.max(1, Number(buy[2] || 1)));
    const r = await site("td-buy", { uid: from, name: m.data.dName || "", groupId: gid, packs });
    buyAsk.set(`${gid}:${from}`, Date.now());
    await sendGroup(r.text, gid);
    if (config.payTd?.enabled) { payCooldown.delete(`td:${gid}`); await sendPayInfo(gid, ThreadType.Group, "td").catch((e) => log("Không gửi được QR:", e.message)); }
    return;
  }
  if (m.data.msgType === "chat.photo" && Date.now() - (buyAsk.get(`${gid}:${from}`) || 0) < 30 * 60_000) {
    const url = m.data.content?.hdUrl || m.data.content?.href || m.data.content?.thumb;
    if (url) {
      const r = await site("td-bill", { uid: from, url: String(url) }).catch(() => ({ ok: false }));
      if (r.ok) { buyAsk.delete(`${gid}:${from}`); log(`Nhận bill mua lượt của ${m.data.dName || from}`); return sendGroup(r.text, gid); }
    }
  }
  const roomBox = boxOf(gid)?.role === "room";
  // box ID-MK: admin chỉ dán ID game (9+ số, có thể thêm hqua/xoa2); không dùng /td
  const roomId = roomBox && admin && /^\d{9,}(\s|$)/.test(t);
  if (roomId || (!roomBox && /^\/td\b/i.test(t))) {
    api.sendTypingEvent?.(gid, ThreadType.Group).catch(() => {}); // "đang soạn tin…" trong lúc web tính
    const r = await site("td-start", { groupId: gid, uid: from, name: m.data.dName || "", admin, text: roomId ? `/td ${t}` : t });
    // box ID-MK có khung giờ (VD box 13H) → web tính luôn khung đó, gửi thẳng bảng điểm
    if (r.ok && "done" in r) return tdDeliver(r, gid);
    if (r.ok) {
      tdAsk.set(`${gid}:${from}`, { id: r.id, at: Date.now() });
      // web lấy sẵn các trận trong ngày trong lúc người chơi chọn khung → trả lời xong là có ảnh ngay
      site("td-prefetch", { id: r.id }).catch(() => {});
    }
    await sendGroup(r.text, gid);
    // hết lượt → gửi luôn mã QR để mua thêm
    if (r.noTurns && config.payTd?.enabled) await sendPayInfo(gid, ThreadType.Group, "td").catch((e) => log("Không gửi được QR:", e.message));
    return;
  }
  const ask = tdAsk.get(`${gid}:${from}`);
  if (ask && Date.now() - ask.at < 5 * 60_000 && !t.startsWith("/")) {
    if (/^\s*\d{1,2}\s*$|\d\s*[h:]/i.test(t)) api.sendTypingEvent?.(gid, ThreadType.Group).catch(() => {});
    const r = await site("td-pick", { id: ask.id, uid: from, admin, text: t }).catch((e) => ({ ok: true, done: false, text: `⚠️ ${e.message}` }));
    if (r.ok) {
      tdAsk.delete(`${gid}:${from}`);
      return tdDeliver(r, gid);
    }
  }
  if (!admin) return;
  // admin trả lời tin/bill của người chơi: /congluot 10 · /truluot 3
  if (/^\/(congluot|cộng\s*lượt|cong\s*luot|truluot|trừ\s*lượt|tru\s*luot)\b/i.test(t)) {
    const n = t.match(/(\d{1,4})\s*$/);
    const take = /^\/(tru|trừ)/i.test(t);
    const delta = n ? (take ? -1 : 1) * Number(n[1]) : take ? 0 : 100; // "/congluot" trơn = 1 gói mua 10K = 100 lượt
    const q = m.data.quote;
    if (!q?.ownerId || String(q.ownerId) === ownId || !delta || Math.abs(delta) > 500) return sendGroup("Trả lời (reply) tin nhắn hoặc bill của người chơi rồi gõ /congluot + số lượt (VD /congluot 10), hoặc /truluot + số lượt. Tối đa 500 lượt mỗi lần.", gid);
    const r = await site("td-grant", { uid: String(q.ownerId), name: q.fromD || "", delta, ref: `zalo:${gid}:${m.data.msgId || m.data.cliMsgId || Date.now()}` });
    log(`Admin ${delta > 0 ? "cộng" : "trừ"} ${Math.abs(delta)} lượt tính điểm cho ${q.fromD || q.ownerId}`);
    return sendGroup(r.text, gid);
  }
  if (/^\/boxchinh\b/i.test(t) || /^\/boxlenh\b/i.test(t) || /^\/boxidmk\b/i.test(t) || /^\/boxtinhdiem\b/i.test(t)) {
    const role = /^\/boxchinh/i.test(t) ? "main" : /^\/boxlenh/i.test(t) ? "command" : /^\/boxtinhdiem/i.test(t) ? "score" : "room";
    const link = (await api.getGroupLinkDetail(gid).catch(() => null))?.link || "";
    const r = await site("claim-box", { groupId: gid, name: groupNames.get(gid) || "", link, role, text: t.replace(/^\/boxidmk\s*/i, "") });
    await refreshConfig();
    return sendGroup(r.text + (link ? "" : "\n⚠️ Box chưa bật link mời: vào Tuỳ chọn nhóm → Link nhóm → bật, rồi dán link lên web."), gid);
  }
  if (/^\/kickall\b/i.test(t)) {
    const box = boxOf(gid);
    if (!box || box.role !== "room") return sendGroup("⚠️ /kickall chỉ dùng trong box ID-MK.", gid);
    if (!/\bok\b/i.test(t) || Date.now() - (kickAllAsk.get(gid) || 0) > 60_000) {
      kickAllAsk.set(gid, Date.now());
      return sendGroup("⚠️ Bot sẽ mời TẤT CẢ thành viên (trừ trưởng/phó nhóm, admin) ra khỏi box này. Gõ /kickall OK trong 60 giây để xác nhận.", gid);
    }
    kickAllAsk.delete(gid);
    await sendGroup("🧹 Đang dọn box…", gid);
    const r = await kickAll(gid);
    return sendGroup(`✅ Đã mời ${r.done}/${r.total} thành viên ra khỏi box. Box sẵn sàng cho bảng tiếp theo.`, gid);
  }
  if (/^\/khoabox\b/i.test(t)) {
    await api.updateGroupSettings({ blockName: true, setTopicOnly: true, lockCreatePost: true, lockCreatePoll: true, joinAppr: true, signAdminMsg: true }, gid);
    return sendGroup("🔒 Đã khoá box: thành viên không đổi tên/ảnh, không ghim, không tạo ghi chú/bình chọn; vào box phải được duyệt.", gid);
  }
  if (/^\/khoachat\b/i.test(t)) { await api.updateGroupSettings({ lockSendMsg: true }, gid); return sendGroup("🔇 Đã tắt chat cho thành viên.", gid); }
  if (/^\/mochat\b/i.test(t)) { await api.updateGroupSettings({ lockSendMsg: false }, gid); return sendGroup("🔊 Đã mở chat cho thành viên.", gid); }
  if (/^\/tongtran\b/i.test(t)) {
    const arg = t.split(/\s+/)[1];
    const slot = arg ? arg.toUpperCase().replace(":", "H").replace(/H00$/, "H").replace(/^(\d{1,2})$/, "$1H") : null;
    const r = await site("tongtran", { slot, groupId: gid });
    if (!r.ok) return sendGroup(r.text, gid);
    const files = [];
    for (const [i, u] of r.images.entries()) files.push(await imageAttachment(u, `bang-tong-${r.slot}-${i + 1}`));
    await send(r.text, gid, ThreadType.Group, files);
    return log(`Đã gửi bảng tổng + MVP tổng ${r.slot} (lệnh /tongtran)`);
  }
  // admin trả lời tin nhắn người chơi: /huy → huỷ slot của người đó (nhiều slot: /huy 13H B1)
  if (/^\/(huy|huỷ|hủy)(\s|$)/i.test(t)) {
    const q = m.data.quote;
    if (!q?.ownerId || String(q.ownerId) === ownId) return sendGroup("Trả lời (reply) tin nhắn của người chơi cần huỷ slot rồi gõ /huy. Nhiều slot thì gõ thêm giờ và bảng, VD /huy 13H B1.", gid);
    const r = await site("cancel", { uid: String(q.ownerId), name: q.fromD || "", groupId: gid, text: t });
    if (r.ok) log(`Huỷ slot của ${q.fromD || q.ownerId} (${t})`);
    if (r.posts?.length) {
      await sendPostedBoards(r.posts);
      if (boxOf(gid)?.role === "command") await sendGroup(String(r.text).split("\n\n")[0], gid);
    } else await sendGroup(r.text, gid);
    return;
  }
  if (/^\/thay\b/i.test(t)) {
    const q = m.data.quote;
    if (!q?.ownerId || String(q.ownerId) === ownId) return sendGroup("Reply tin nhắn đăng ký của team mới rồi gõ /thay AT,VCA 13H B1 25K.", gid);
    const r = await site("replace", { uid: String(q.ownerId), name: q.fromD || "", groupId: gid, text: t });
    return commandResult(r, gid, t);
  }
  if (/^\/(xoa|xoá|xóa|xoaslot)\b/i.test(t)) {
    const r = await site("delete-slot", { groupId: gid, text: t });
    return commandResult(r, gid, t);
  }
  if (/^\/(slotao|slotảo)\b/i.test(t)) {
    const r = await site("virtual-slots", { groupId: gid, text: t });
    return commandResult(r, gid, t);
  }
  if (/^\/(them|thêm)\b/i.test(t)) {
    const r = await site("them", { groupId: gid, text: t });
    return commandResult(r, gid, t);
  }
  if (/^\/bang\b/i.test(t)) {
    const r = await site("bang", { groupId: gid, text: t.replace(/^\/bang\s*/i, "") });
    return commandResult(r, gid, t);
  }
  if (/^\/(guiall|xoabang|autobang|stopautobang)\b/i.test(t)) {
    const action = t.match(/^\/(guiall|xoabang|autobang|stopautobang)\b/i)[1].toLowerCase();
    const r = await site(action, { groupId: gid, text: t });
    return commandResult(r, gid, t);
  }
  // admin trả lời tin/bill của người chơi: "AT 13H B1 25K" (chỉ trong box chính)
  const q = m.data.quote;
  if (q && q.ownerId && String(q.ownerId) !== ownId && !t.startsWith("/")) {
    const r = await site("register", { uid: String(q.ownerId), name: q.fromD || "", groupId: gid, text: t });
    if (r.result === "ok") {
      if (r.posts?.length) {
        await sendPostedBoards(r.posts);
        if (boxOf(gid)?.role === "command") await sendGroup(`✅ Đã lên slot ${t} và gửi bảng tới tất cả box chính.`, gid);
      } else await sendGroup(r.text, gid);
      if (r.notice) await sendGroup(r.notice, gid);
      await fullNotice(r, gid, t);
      if (r.missingBox) await sendGroup("⚠️ Bảng này chưa có box ID-MK. Vào box ID-MK của bảng, gõ /boxidmk + giờ + bảng + giá (VD /boxidmk 13H B1 25K), hoặc thêm link trên web.", gid);
      log(`Xếp team ${t} (${q.fromD || q.ownerId}) vào bảng`);
    } else if (r.result === "error") await sendGroup(r.text, gid);
  }
}

// ---------- chạy ----------
async function main() {
  await login();
  ownId = String(api.getOwnId?.() || "");
  let account = "";
  try { const info = await api.fetchAccountInfo(); account = info?.profile?.displayName || ""; } catch {}
  await site("hello", { account });
  await loadAllGroups();
  await refreshConfig();
  await ensureDeps();
  void warmBoard();
  log(`Bot chạy với tài khoản ${account || ownId}. Box chính: ${(config.boxes || []).filter((b) => b.role === "main").length} · Box lệnh: ${(config.boxes || []).filter((b) => b.role === "command").length} · Box ID-MK: ${roomBoxes().length} · Box tính điểm: ${(config.boxes || []).filter((b) => b.role === "score").length}.`);

  api.listener.on("message", (m) => {
    (async () => {
      const text = textOf(m.data.content);
      const gid = String(m.threadId);
      const from = String(m.data.uidFrom || "");
      if (m.type === ThreadType.Group) {
        if (disabled(gid)) return;
        void noteGroup(gid);
        if (!m.isSelf) noteMember(from, m.data.dName, gid);
        const admin = m.isSelf || (await isAdmin(from, gid));
        if (!text) return;
        if (!m.isSelf && boxOf(gid) && asksPay(text, payKindFor(gid))) return sendPayInfo(gid, ThreadType.Group, payKindFor(gid));
        return onGroupMessage(m, text, gid, from, admin);
      }
      if (m.type === ThreadType.User && !m.isSelf && text) {
        const uid = String(m.threadId);
        noteMember(uid, m.data.dName);
        const t = text.trim();
        if (asksPay(t)) return sendPayInfo(uid, ThreadType.User);
        if (/^\/?id$/i.test(t)) { const r = await site("member-id", { uid, name: m.data.dName || "" }); return send(`🆔 ID của bạn: ${r.id || "?"}\n(Zalo: ${uid})`, uid, ThreadType.User); }
        if (/^\/?slot$/i.test(t)) return send((await site("slot")).text, uid, ThreadType.User);
        if (/^\/?link$/i.test(t)) {
          const r = await site("link", { uid });
          if (!r.messages?.length) return send("Hôm nay bạn chưa có team nào trong bảng. Gửi bill trong box chính để admin xếp bảng nhé!", uid, ThreadType.User);
          for (const msg of r.messages) await send(msg, uid, ThreadType.User);
          return;
        }
        if (/^\/?(help|menu|lenh|lệnh)$/i.test(t)) return send((await isAdmin(uid)) ? `${HELP}\n\n${ADMIN_HELP}` : HELP, uid, ThreadType.User);
      }
    })().catch((e) => log("Lỗi xử lý tin nhắn:", e.message));
  });

  api.listener.on("group_event", (ev) => {
    (async () => {
      const gid = String(ev.data.groupId || ev.threadId);
      if (ev.type === GroupEventType.JOIN_REQUEST) return handleJoin(gid, (ev.data.uids || []).map(String));
      if (ev.type === GroupEventType.JOIN) {
        const members = (ev.data.updateMembers || []).filter((m) => String(m.id) !== ownId);
        return handleJoined(gid, members.map((m) => String(m.id)), members);
      }
      // trưởng/phó nhóm thay đổi → đọc lại danh sách quản trị
      if (ev.type === GroupEventType.ADD_ADMIN || ev.type === GroupEventType.REMOVE_ADMIN) groupAdmins.delete(gid);
    })().catch((e) => log("Lỗi sự kiện box:", e.message));
  });

  api.listener.on("closed", (code) => {
    log("Mất kết nối Zalo, khởi động lại sau 30 giây. Mã:", code);
    if (code === 3000) log("⚠️ Tài khoản bot vừa đăng nhập Zalo Web/Zalo PC ở nơi khác. Đăng xuất chỗ đó (hoặc tắt bot cũ) thì bot mới chạy lại được.");
    setTimeout(() => process.exit(1), 30_000);
  });
  api.listener.start({ retryOnClose: true });

  let lastConfig = Date.now();
  let lastPending = 0;
  let lastWarm = Date.now();
  const loop = async () => {
    try {
      if (Date.now() - lastConfig > 60_000) { await refreshConfig(); lastConfig = Date.now(); }
      if (Date.now() - lastWarm > 10 * 60_000) { lastWarm = Date.now(); void warmBoard(); }
      await flushSeen();
      await workTick();
      if (Date.now() - lastPending > 15_000) { lastPending = Date.now(); await pendingTick(); }
    } catch (e) { log("Lỗi:", e.message); }
    setTimeout(loop, 8_000);
  };
  loop();
}

main().catch((e) => { log("Bot dừng:", e.message); setTimeout(() => process.exit(1), 10_000); });
