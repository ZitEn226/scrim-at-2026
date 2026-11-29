import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { canEditTeam, hashTeamKey, randomTeamKey, teamAccessSchema, teamDetailsSchema } from "./team-sharing";
import { teamKey } from "./standings";
import { slotCodeSchema } from "@/lib/time-slots/time-slots";
import { assertSlot } from "@/lib/time-slots/time-slots.functions";
import { MEMBER_PATH_RE, memberPhotoUrl, type TeamMember } from "./members";
import { LOCK_MINUTES, MAX_LOGIN_FAILURES, hashTeamPassword, loginBase, loginNameSchema, nextLoginName, normalizeLoginName, teamPasswordSchema, verifyTeamPassword } from "./team-password";

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function owner(access: z.infer<typeof teamAccessSchema>) {
  const client = await db();
  const { data, error } = await client.from("team_collections").select("owner_key_hash").eq("id", access.id).maybeSingle();
  if (error || !data || data.owner_key_hash !== await hashTeamKey(access.key)) throw new Error("Không có quyền quản lý link team.");
  return client;
}
/**
 * Edit key handed out after a password sign-in: HMAC of the team id and its current password hash,
 * so it has the same shape as a private link key and stops working when the password changes or is removed.
 */
async function passwordLoginKey(teamId: string, passwordHash: string) {
  const secret = process.env["SESSION_SECRET"];
  if (!secret) throw new Error("SESSION_SECRET is not set");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`team-login:${teamId}:${passwordHash}`)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 48);
}
/** Opens a team with its private link key, or with the key from a password sign-in. */
async function invited(access: z.infer<typeof teamAccessSchema>) {
  const client = await db();
  const { data, error } = await client.from("team_submissions").select("*").eq("id", access.id).maybeSingle();
  if (error || !data || data.revoked) throw new Error("Link không hợp lệ hoặc đã được thu hồi.");
  if (await canEditTeam(data, access.key)) return { client, row: data, via: "link" as const };
  if (data.password_hash && access.key === await passwordLoginKey(data.id, data.password_hash)) return { client, row: data, via: "login" as const };
  throw new Error("Link không hợp lệ hoặc đã được thu hồi.");
}
/** Gives a team its login name (AT, AT1, AT2…) the first time it is needed; unique per sign-up list. */
async function ensureLoginName(client: Awaited<ReturnType<typeof db>>, row: { id: string; collection_id: string; game_name: string; login_name: string | null }) {
  if (row.login_name) return row.login_name;
  const base = loginBase(row.game_name);
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data: taken } = await client.from("team_submissions").select("login_name").eq("collection_id", row.collection_id).like("login_name", `${base}%`);
    const name = nextLoginName(base, (taken ?? []).map((t) => t.login_name).filter((n): n is string => !!n));
    const { data, error } = await client.from("team_submissions").update({ login_name: name }).eq("id", row.id).is("login_name", null).select("login_name").maybeSingle();
    if (!error && data?.login_name) return data.login_name;
    if (!error) {
      // someone else assigned it meanwhile
      const { data: fresh } = await client.from("team_submissions").select("login_name").eq("id", row.id).maybeSingle();
      if (fresh?.login_name) return fresh.login_name;
    } else if (error.code !== "23505") break;
  }
  throw new Error("Không tạo được tên đăng nhập cho team.");
}
async function logoData(path: string | null) {
  if (!path) return null;
  const client = await db();
  const { data, error } = await client.storage.from("team-logos").download(path);
  if (error || !data) throw new Error("Không tải được logo.");
  const bytes = new Uint8Array(await data.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${data.type};base64,${btoa(binary)}`;
}

type StoredMember = { name: string; gameId: string; photo: string | null; codeName?: string };
/** Members column as stored (photo = bucket path), tolerant of bad rows. */
function storedMembers(raw: unknown): StoredMember[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 5).map((m) => {
    const o = (m ?? {}) as Record<string, unknown>;
    const photo = typeof o["photo"] === "string" && MEMBER_PATH_RE.test(o["photo"]) ? o["photo"] : null;
    const codeName = typeof o["codeName"] === "string" ? o["codeName"].slice(0, 30) : "";
    return { name: typeof o["name"] === "string" ? o["name"].slice(0, 40) : "", gameId: typeof o["gameId"] === "string" ? o["gameId"].slice(0, 20) : "", photo, ...(codeName ? { codeName } : {}) };
  });
}
/** Members as shown to the app: photo becomes a same-origin URL. */
function publicMembers(raw: unknown): TeamMember[] {
  return storedMembers(raw).map((m) => ({ ...m, photo: m.photo ? memberPhotoUrl(m.photo) : null }));
}
/** Checks a data-URL image really is PNG/WebP/JPEG and returns its bytes. */
function decodeImage(dataUrl: string) {
  const [header, encoded] = dataUrl.split(",");
  if (!header || !encoded) throw new Error("Ảnh không hợp lệ.");
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
  const webp = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const mime = png ? "image/png" : webp ? "image/webp" : jpeg ? "image/jpeg" : null;
  if (!mime || !header.includes(mime)) throw new Error("Ảnh phải là PNG, WebP hoặc JPG.");
  return { bytes, mime, ext: mime.split("/")[1]! };
}

/** The admin's single main sign-up list: every /teams/<id> link registers into it. */
async function mainCollectionId(client: Awaited<ReturnType<typeof db>>) {
  const { data } = await client.from("team_collections").select("id").eq("is_main", true).maybeSingle();
  return data?.id ?? null;
}
/** Owner key of a collection derived from the server secret, so every admin device gets the same one. */
async function derivedOwnerKey(id: string) {
  const secret = process.env["SESSION_SECRET"];
  if (!secret) throw new Error("SESSION_SECRET is not set");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`team-collection:${id}`)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

export const getMainTeamCollectionFn = createServerFn({ method: "POST" }).handler(async () => {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  const client = await db();
  let { data: row } = await client.from("team_collections").select("id, owner_key_hash, registration_open").eq("is_main", true).maybeSingle();
  if (!row) {
    const { data, error } = await client.from("team_collections").insert({ owner_key_hash: "pending", is_main: true, registration_open: true }).select("id, owner_key_hash, registration_open").single();
    if (error || !data) throw new Error("Không tạo được link đăng ký chung.");
    row = data;
  }
  const key = await derivedOwnerKey(row.id);
  const hash = await hashTeamKey(key);
  if (row.owner_key_hash !== hash) {
    const { error } = await client.from("team_collections").update({ owner_key_hash: hash }).eq("id", row.id);
    if (error) throw new Error("Không mở được link đăng ký chung.");
  }
  return { id: row.id, key, open: row.registration_open };
});

export const createTeamCollectionFn = createServerFn({ method: "POST" }).handler(async () => {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  const key = randomTeamKey();
  const client = await db();
  const { data, error } = await client.from("team_collections").insert({ owner_key_hash: await hashTeamKey(key) }).select("id").single();
  if (error || !data) throw new Error("Không tạo được danh sách team.");
  return { id: data.id, key };
});

export const setTeamRegistrationFn = createServerFn({ method: "POST" })
  .inputValidator(teamAccessSchema.extend({ open: z.boolean() }))
  .handler(async ({ data }) => {
    const client = await owner(data);
    const { error } = await client.from("team_collections").update({ registration_open: data.open }).eq("id", data.id);
    if (error) throw new Error("Không cập nhật được link đăng ký.");
    return { ok: true };
  });

export const getTeamRegistrationFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const client = await db();
    const id = (await mainCollectionId(client)) ?? data.id;
    const { data: row, error } = await client.from("team_collections").select("registration_open, generation").eq("id", id).maybeSingle();
    return { open: !error && !!row?.registration_open, generation: row?.generation ?? 0 };
  });

export const registerSharedTeamFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), gameName: z.string().trim().min(1).max(80), key: z.string().regex(/^[a-f0-9]{48}$/) }))
  .handler(async ({ data }) => {
    const client = await db();
    // Old or duplicate links still land in the admin's main list.
    const collectionId = (await mainCollectionId(client)) ?? data.id;
    const { data: collection } = await client.from("team_collections").select("registration_open").eq("id", collectionId).maybeSingle();
    if (!collection?.registration_open) throw new Error("Link đăng ký đã đóng hoặc không tồn tại.");
    const team_key = teamKey(data.gameName);
    if (!team_key) throw new Error("Tên dài của team không hợp lệ.");
    const token_hash = await hashTeamKey(data.key);
    // Same team names are allowed; a network retry with the same private key returns the team it already created.
    const { data: existing } = await client.from("team_submissions").select("id, collection_id, game_name, login_name, revoked").eq("collection_id", collectionId).eq("token_hash", token_hash).maybeSingle();
    if (existing) {
      if (existing.revoked) throw new Error("Quyền chỉnh sửa của team này đã bị thu hồi.");
      return { id: existing.id, key: data.key, loginName: await ensureLoginName(client, existing) };
    }
    const { data: row, error } = await client.from("team_submissions").insert({ collection_id: collectionId, team_key, game_name: data.gameName, display_name: data.gameName, token_hash }).select("id, collection_id, game_name, login_name").single();
    if (error || !row) throw new Error("Không đăng ký được team.");
    return { id: row.id, key: data.key, loginName: await ensureLoginName(client, row) };
  });

export const createTeamInviteFn = createServerFn({ method: "POST" })
  .inputValidator(teamAccessSchema.extend({ gameName: z.string().trim().min(1).max(80), displayName: z.string().trim().max(80).default("") }))
  .handler(async ({ data }) => {
    const client = await owner(data);
    const key = randomTeamKey();
    const team_key = teamKey(data.gameName);
    if (!team_key) throw new Error("Tên dài của team không hợp lệ.");
    const { data: existing, error: readError } = await client.from("team_submissions").select("id").eq("collection_id", data.id).eq("team_key", team_key).order("updated_at").limit(1).maybeSingle();
    if (readError) throw new Error("Không đọc được danh sách team.");
    const token_hash = await hashTeamKey(key);
    const result = existing
      ? await client.from("team_submissions").update({ token_hash, revoked: false }).eq("id", existing.id).select("id").single()
      : await client.from("team_submissions").insert({ collection_id: data.id, team_key, game_name: data.gameName, display_name: data.displayName, token_hash }).select("id").single();
    if (result.error || !result.data) throw new Error("Không tạo được link team.");
    return { id: result.data.id, key, created: !existing };
  });

export const listSharedTeamsFn = createServerFn({ method: "POST" }).inputValidator(teamAccessSchema).handler(async ({ data }) => {
  const client = await owner(data);
  const { data: collection, error: metaError } = await client.from("team_collections").select("generation").eq("id", data.id).single();
  if (metaError || !collection) throw new Error("Không tải được bảng.");
  const { data: entries, error: joinError } = await client.from("team_participations").select("team_id, time_slot, created_at, seat_order").eq("collection_id", data.id).eq("generation", collection.generation);
  if (joinError) throw new Error("Không tải được đội tham gia.");
  const { data: teams, error } = await client.from("team_submissions").select("id, game_name, display_name, logo_url, updated_at, revoked, members").eq("collection_id", data.id).order("game_name");
  if (error) throw new Error("Không tải được danh sách team.");
  const active = (teams ?? []).filter((team) => entries?.some((entry) => entry.team_id === team.id));
  return { generation: collection.generation, revokedTeams: (teams ?? []).filter((team) => team.revoked).map((team) => ({ id: team.id, gameName: team.game_name, displayName: team.display_name })), teams: await Promise.all(active.map(async ({ logo_url, members, ...team }) => ({ ...team, members: publicMembers(members), slots: (entries ?? []).filter((e) => e.team_id === team.id).map((e) => e.time_slot), joined: Object.fromEntries((entries ?? []).filter((e) => e.team_id === team.id).map((e) => [e.time_slot, e.created_at])) as Record<string, string>, order: Object.fromEntries((entries ?? []).filter((e) => e.team_id === team.id).map((e) => [e.time_slot, e.seat_order])) as Record<string, number | null>, logo: await logoData(logo_url) }))) };
});

async function adminOwner(access: z.infer<typeof teamAccessSchema>) {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  const client = await owner(access);
  const { data, error } = await client.from("team_collections").select("generation").eq("id", access.id).single();
  if (error || !data) throw new Error("Không tải được bảng.");
  return { client, generation: data.generation };
}
const slotSchema = teamAccessSchema.extend({ slot: slotCodeSchema });

/** Admin: save the room order of one time slot (seat 01 first). */
export const orderTeamSlotFn = createServerFn({ method: "POST" }).inputValidator(slotSchema.extend({ teams: z.array(z.string().uuid()).max(60) })).handler(async ({ data }) => {
  const { client, generation } = await adminOwner(data);
  const { error } = await client.rpc("order_team_slot", { p_collection: data.id, p_generation: generation, p_slot: data.slot, p_teams: data.teams });
  if (error) throw new Error("Không sắp xếp được phòng.");
  return { ok: true };
});

/** Admin: take one team out of one time slot. */
export const removeTeamFromSlotFn = createServerFn({ method: "POST" }).inputValidator(slotSchema.extend({ teamId: z.string().uuid() })).handler(async ({ data }) => {
  const { client, generation } = await adminOwner(data);
  const { error } = await client.from("team_participations").delete().eq("collection_id", data.id).eq("generation", generation).eq("time_slot", data.slot).eq("team_id", data.teamId);
  if (error) throw new Error("Không xoá được team khỏi khung giờ.");
  return { ok: true };
});

/** Admin: clear every team of one time slot; other slots are untouched. */
export const resetTeamSlotFn = createServerFn({ method: "POST" }).inputValidator(slotSchema).handler(async ({ data }) => {
  const { client, generation } = await adminOwner(data);
  const { error } = await client.from("team_participations").delete().eq("collection_id", data.id).eq("generation", generation).eq("time_slot", data.slot);
  if (error) throw new Error("Không làm mới được khung giờ.");
  return { ok: true };
});

export const getMyParticipationFn = createServerFn({ method: "POST" }).inputValidator(teamAccessSchema).handler(async ({ data }) => {
  const { client, row } = await invited(data);
  const { data: collection, error } = await client.from("team_collections").select("generation, registration_open").eq("id", row.collection_id).single();
  if (error || !collection) throw new Error("Không tải được khung giờ.");
  const { data: entries, error: entryError } = await client.from("team_participations").select("time_slot").eq("team_id", row.id).eq("generation", collection.generation);
  if (entryError) throw new Error("Không tải được đăng ký.");
  const { data: boardJoins } = await client.from("registration_teams").select("board_id").eq("team_id", row.id);
  return { collectionId: row.collection_id, generation: collection.generation, open: collection.registration_open, boardIds: (boardJoins ?? []).map((b)=>b.board_id), slots: (entries ?? []).map((e) => e.time_slot), gameName: row.game_name, displayName: row.display_name, logo: await logoData(row.logo_url) };
});

export const joinTeamSlotFn = createServerFn({ method: "POST" }).inputValidator(teamAccessSchema.extend({ generation: z.number().int().min(0), slot: slotCodeSchema, join: z.boolean() })).handler(async ({ data }) => {
  const { client, row } = await invited(data);
  if (data.join) await assertSlot(data.slot);
  // invited() already checked the key (private link or password sign-in); the RPC re-checks the stored hash.
  const { error } = await client.rpc("join_team_slot", { p_team: row.id, p_hash: row.token_hash, p_generation: data.generation, p_slot: data.slot, p_join: data.join });
  if (error) throw new Error("Khung giờ đã đổi hoặc đăng ký đã đóng. Hãy tải lại.");
  return { ok: true };
});

export const revokeTeamInviteFn = createServerFn({ method: "POST" }).inputValidator(teamAccessSchema.extend({ teamId: z.string().uuid() })).handler(async ({ data }) => {
  const client = await owner(data);
  const { error } = await client.from("team_submissions").update({ revoked: true }).eq("id", data.teamId).eq("collection_id", data.id);
  if (error) throw new Error("Không thu hồi được link.");
  return { ok: true };
});

export const restoreTeamInviteFn = createServerFn({ method: "POST" }).inputValidator(teamAccessSchema.extend({ teamId: z.string().uuid() })).handler(async ({ data }) => {
  const client = await owner(data);
  const { data: restored, error } = await client.from("team_submissions").update({ revoked: false }).eq("id", data.teamId).eq("collection_id", data.id).select("id").maybeSingle();
  if (error || !restored) throw new Error("Không cấp lại được quyền cho đội này.");
  return { ok: true };
});

export const getInvitedTeamFn = createServerFn({ method: "POST" }).inputValidator(teamAccessSchema).handler(async ({ data }) => {
  const { client, row, via } = await invited(data);
  return { gameName: row.game_name, displayName: row.display_name, logo: await logoData(row.logo_url), members: publicMembers(row.members), loginName: await ensureLoginName(client, row), hasPassword: !!row.password_hash, via };
});

/**
 * Team sets, changes or removes its optional password. Changing it signs out other password sessions;
 * removing it needs the private link, so a member who only knows the password cannot lock the team out.
 */
export const setTeamPasswordFn = createServerFn({ method: "POST" })
  .inputValidator(teamAccessSchema.extend({ password: teamPasswordSchema.nullable() }))
  .handler(async ({ data }) => {
    const { client, row, via } = await invited(data);
    if (data.password === null && via !== "link") throw new Error("Chỉ link chỉnh sửa riêng của team mới xoá được mật khẩu.");
    const password_hash = data.password === null ? null : await hashTeamPassword(data.password);
    let query = client.from("team_submissions").update({ password_hash, login_failures: 0, login_locked_until: null }).eq("id", row.id).eq("revoked", false);
    query = via === "link" ? query.eq("token_hash", row.token_hash) : query.eq("password_hash", row.password_hash!);
    const { data: updated, error } = await query.select("id").maybeSingle();
    if (error || !updated) throw new Error("Không lưu được mật khẩu; hãy tải lại trang.");
    const loginName = await ensureLoginName(client, row);
    // a password session gets its new key so it keeps working after the change
    return { loginName, hasPassword: !!password_hash, key: via === "login" && password_hash ? await passwordLoginKey(row.id, password_hash) : data.key };
  });

/** Members sign in with the team's login name + password and get an edit key for that team. */
export const teamLoginFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ loginName: loginNameSchema, password: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const client = await db();
    const collectionId = await mainCollectionId(client);
    const wrong = "Sai tên đăng nhập hoặc mật khẩu.";
    if (!collectionId) throw new Error(wrong);
    const { data: row } = await client.from("team_submissions").select("id, password_hash, revoked, login_failures, login_locked_until").eq("collection_id", collectionId).eq("login_name", normalizeLoginName(data.loginName)).maybeSingle();
    if (!row || !row.password_hash) throw new Error(wrong);
    if (row.login_locked_until && new Date(row.login_locked_until).getTime() > Date.now()) throw new Error(`Nhập sai quá nhiều lần. Thử lại sau ${LOCK_MINUTES} phút.`);
    if (!await verifyTeamPassword(data.password, row.password_hash)) {
      const failures = row.login_failures + 1;
      const lock = failures >= MAX_LOGIN_FAILURES;
      await client.from("team_submissions").update({ login_failures: lock ? 0 : failures, login_locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null }).eq("id", row.id);
      throw new Error(lock ? `Nhập sai quá nhiều lần. Thử lại sau ${LOCK_MINUTES} phút.` : wrong);
    }
    if (row.revoked) throw new Error("Quyền chỉnh sửa của team này đã bị admin thu hồi.");
    if (row.login_failures) await client.from("team_submissions").update({ login_failures: 0, login_locked_until: null }).eq("id", row.id);
    return { id: row.id, key: await passwordLoginKey(row.id, row.password_hash) };
  });

type TeamRow = Awaited<ReturnType<typeof invited>>["row"];
/** Saves name/logo/members of one team; the team's own link must still be valid unless an admin saves. */
async function saveTeamDetails(client: Awaited<ReturnType<typeof db>>, row: TeamRow, data: z.infer<typeof teamDetailsSchema>, mode: "admin" | "link" | "login") {
  const { assertTeamRegistrationEditable } = await import("@/lib/registration/registration.server");
  await assertTeamRegistrationEditable(client, row.id);
  const asAdmin = mode === "admin";
  const patch: { display_name: string; logo_url: string | null; logo_hd_path?: string | null; updated_at: string; game_name?: string; team_key?: string; members?: StoredMember[] } = { display_name: data.displayName, logo_url: null, updated_at: new Date().toISOString() };
  // several teams may share a long name; the login name (AT, AT1…) keeps them apart
  if (data.gameName && data.gameName !== row.game_name) {
    const key = teamKey(data.gameName);
    if (!key) throw new Error("Tên dài của team không hợp lệ.");
    patch.game_name = data.gameName;
    patch.team_key = key;
  }
  const uploaded: string[] = [];
  const upload = async (dataUrl: string, prefix: string) => {
    const { bytes, mime, ext } = decodeImage(dataUrl);
    const path = `${row.id}/${prefix}${crypto.randomUUID()}.${ext}`;
    const { error } = await client.storage.from("team-logos").upload(path, bytes, { contentType: mime });
    if (error) throw new Error("Không lưu được ảnh.");
    uploaded.push(path);
    return path;
  };
  const before = storedMembers(row.members);
  try {
    if (data.logo) patch.logo_url = await upload(data.logo, "");
    // no logo → no sharp copy either; a new sharp copy replaces the old one
    if (!data.logo) patch.logo_hd_path = null;
    else if (data.logoHd) patch.logo_hd_path = await upload(data.logoHd, "hd-");
    if (data.members) {
      const next: StoredMember[] = [];
      for (const [i, m] of data.members.entries()) {
        const photo = m.photo === "keep" ? (before[i]?.photo ?? null) : m.photo ? await upload(m.photo, "m-") : null;
        const codeName = (m.codeName ?? before[i]?.codeName ?? "").trim();
        next.push({ name: m.name, gameId: m.gameId, photo, ...(codeName ? { codeName } : {}) });
      }
      patch.members = next;
    }
  } catch (e) {
    if (uploaded.length) await client.storage.from("team-logos").remove(uploaded);
    throw e;
  }
  // Recheck token in the UPDATE predicate: revocation/rotation during upload must win.
  try { await assertTeamRegistrationEditable(client, row.id); }
  catch (e) { if (uploaded.length) await client.storage.from("team-logos").remove(uploaded); throw e; }
  let query = client.from("team_submissions").update(patch).eq("id", row.id);
  if (mode === "link") query = query.eq("token_hash", row.token_hash).eq("revoked", false);
  if (mode === "login") query = query.eq("password_hash", row.password_hash!).eq("revoked", false);
  const { data: updated, error } = await query.select("id").maybeSingle();
  if (error || !updated) {
    if (uploaded.length) await client.storage.from("team-logos").remove(uploaded);
    throw new Error((asAdmin ? "Không lưu được thông tin team." : "Không lưu được thông tin; link có thể đã bị thu hồi."));
  }
  const kept = new Set((patch.members ?? before).map((m) => m.photo).filter(Boolean));
  const oldHd = patch.logo_hd_path !== undefined ? row.logo_hd_path : null;
  const stale = [row.logo_url, oldHd, ...(patch.members ? before.map((m) => m.photo) : [])].filter((p): p is string => !!p && !kept.has(p));
  if (stale.length) await client.storage.from("team-logos").remove(stale);
  return { ok: true };
}

export const saveInvitedTeamFn = createServerFn({ method: "POST" }).inputValidator(teamAccessSchema.merge(teamDetailsSchema)).handler(async ({ data }) => {
  const { client, row, via } = await invited(data);
  return saveTeamDetails(client, row, data, via);
});

export const joinTournamentBoardFn = createServerFn({ method: "POST" })
  .inputValidator(teamAccessSchema.extend({ boardId: z.string().uuid(), join: z.boolean().default(true) }))
  .handler(async ({ data }) => {
    const { client, row } = await invited(data);
    const { data: board } = await client.from("logo_boards").select("*").eq("id", data.boardId).eq("kind", "giai").eq("bot_deleted", false).maybeSingle();
    if (!board) throw new Error("Không tìm thấy bảng giải.");
    const { registrationClosed } = await import("@/lib/registration/deadline");
    const { loadTimeSlots } = await import("@/lib/time-slots/time-slots.functions");
    if (!board.is_open || (!board.registration_override && registrationClosed(board.play_date, board.time_slot, await loadTimeSlots()))) throw new Error("Bảng đã đóng trước giờ bắn 5 phút.");
    const result = await client.rpc("select_tournament_board", { p_team: row.id, p_board: board.id, p_join: data.join });
    if (result.error) throw new Error(result.error.message);
    // Keep the existing slot aggregate for Live identity, without collapsing the registration board roster.
    if (data.join && board.time_slot) {
      const {data: collection} = await client.from("team_collections").select("generation").eq("id", row.collection_id).single();
      if (collection) {
        await client.from("team_participations").delete().eq("team_id", row.id).eq("generation", collection.generation).neq("time_slot", board.time_slot);
        await client.from("team_participations").upsert({team_id:row.id,collection_id:row.collection_id,generation:collection.generation,time_slot:board.time_slot},{onConflict:"team_id,generation,time_slot",ignoreDuplicates:true});
      }
    }
    return {ok:true};
  });

async function adminTeam(teamId: string) {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  const client = await db();
  const { data, error } = await client.from("team_submissions").select("*").eq("id", teamId).maybeSingle();
  if (error || !data) throw new Error("Không tìm thấy team.");
  return { client, row: data };
}
const adminTeamSchema = z.object({ teamId: z.string().uuid() });

/** Admin: every registered team of the main sign-up list (joined or not, revoked included). */
export const adminListTeamsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  const client = await db();
  const id = await mainCollectionId(client);
  if (!id) return { teams: [] };
  const { data, error } = await client.from("team_submissions").select("id, collection_id, game_name, display_name, revoked, updated_at, login_name, password_hash").eq("collection_id", id).order("game_name");
  if (error) throw new Error("Không tải được danh sách team.");
  const teams = await Promise.all((data ?? []).map(async (t) => ({ id: t.id, gameName: t.game_name, displayName: t.display_name, revoked: t.revoked, updatedAt: t.updated_at, loginName: await ensureLoginName(client, t).catch(() => null), hasPassword: !!t.password_hash })));
  return { teams };
});

/** Admin: one team's full profile, without the team's private link. */
export const adminGetTeamFn = createServerFn({ method: "POST" }).inputValidator(adminTeamSchema).handler(async ({ data }) => {
  const { row } = await adminTeam(data.teamId);
  // the sharp copy lets the admin re-crop the logo without it going blurry
  const logoHd = row.logo_hd_path ? await logoData(row.logo_hd_path).catch(() => null) : null;
  return { gameName: row.game_name, displayName: row.display_name, logo: await logoData(row.logo_url), logoHd, members: publicMembers(row.members) };
});

/** Admin: remove a team's password (e.g. forgotten); members then use the private link or set a new one. */
export const adminClearTeamPasswordFn = createServerFn({ method: "POST" }).inputValidator(adminTeamSchema).handler(async ({ data }) => {
  const { client, row } = await adminTeam(data.teamId);
  const { error } = await client.from("team_submissions").update({ password_hash: null, login_failures: 0, login_locked_until: null }).eq("id", row.id);
  if (error) throw new Error("Không xoá được mật khẩu.");
  return { ok: true };
});

/** Admin: edit any team's name, logo and members for them. */
export const adminSaveTeamFn = createServerFn({ method: "POST" }).inputValidator(adminTeamSchema.merge(teamDetailsSchema)).handler(async ({ data }) => {
  const { client, row } = await adminTeam(data.teamId);
  return saveTeamDetails(client, row, data, "admin");
});

/** Admin: logos of the given teams for the room-logo ZIP (sharp copy when the team sent one). */
export const roomLogosFn = createServerFn({ method: "POST" }).inputValidator(teamAccessSchema.extend({ teams: z.array(z.string().uuid()).max(30) })).handler(async ({ data }) => {
  const { client } = await adminOwner(data);
  if (!data.teams.length) return { logos: [] };
  const { data: rows, error } = await client.from("team_submissions").select("id, logo_url, logo_hd_path").eq("collection_id", data.id).in("id", data.teams);
  if (error) throw new Error("Không tải được logo.");
  const logos = await Promise.all((rows ?? []).map(async (r) => {
    let logo: string | null = null, hd = false;
    if (r.logo_hd_path) { try { logo = await logoData(r.logo_hd_path); hd = true; } catch { /* fall back to the small logo */ } }
    if (!logo && r.logo_url) logo = await logoData(r.logo_url).catch(() => null);
    return { id: r.id, logo, hd };
  }));
  return { logos };
});

/**
 * Admin: add a team that registered by private message — name, short name, optional logo, and the
 * time slots it plays today. Returns its private edit link key so the admin can pass it on.
 */
export const adminAddTeamFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    gameName: z.string().trim().min(1).max(80),
    displayName: z.string().trim().min(1).max(80),
    logo: teamDetailsSchema.shape.logo,
    logoHd: teamDetailsSchema.shape.logoHd,
    slots: z.array(slotCodeSchema).max(24).default([]),
  }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("@/lib/admin/admin-session.server");
    await requireAdmin();
    const client = await db();
    const collectionId = await mainCollectionId(client);
    if (!collectionId) throw new Error("Hãy mở tab Team đăng ký một lần để tạo danh sách đăng ký chung.");
    const team_key = teamKey(data.gameName);
    if (!team_key) throw new Error("Tên dài của team không hợp lệ.");
    const key = randomTeamKey();
    const { data: row, error } = await client.from("team_submissions").insert({ collection_id: collectionId, team_key, game_name: data.gameName, display_name: data.displayName, token_hash: await hashTeamKey(key) }).select("*").single();
    if (error || !row) throw new Error("Không thêm được team.");
    try {
      if (data.logo) await saveTeamDetails(client, row, { displayName: data.displayName, logo: data.logo, logoHd: data.logoHd }, "admin");
      if (data.slots.length) {
        const { data: c } = await client.from("team_collections").select("generation").eq("id", collectionId).single();
        const generation = c?.generation ?? 0;
        const { error: joinError } = await client.from("team_participations").insert(data.slots.map((time_slot) => ({ team_id: row.id, collection_id: collectionId, generation, time_slot })));
        if (joinError) throw new Error("Đã thêm team nhưng chưa xếp được vào khung giờ.");
      }
    } catch (e) {
      await client.from("team_submissions").delete().eq("id", row.id);
      throw e;
    }
    return { id: row.id, key, loginName: await ensureLoginName(client, row).catch(() => null) };
  });

/** Admin: put any registered team into (or take it out of) one of today's time slots. */
export const adminSetTeamSlotFn = createServerFn({ method: "POST" })
  .inputValidator(adminTeamSchema.extend({ slot: slotCodeSchema, join: z.boolean() }))
  .handler(async ({ data }) => {
    const { client, row } = await adminTeam(data.teamId);
    if (data.join) await assertSlot(data.slot);
    const { data: c, error: cError } = await client.from("team_collections").select("generation").eq("id", row.collection_id).single();
    if (cError || !c) throw new Error("Không tải được khung giờ.");
    const { error } = data.join
      ? await client.from("team_participations").upsert({ team_id: row.id, collection_id: row.collection_id, generation: c.generation, time_slot: data.slot }, { onConflict: "team_id,generation,time_slot", ignoreDuplicates: true })
      : await client.from("team_participations").delete().eq("team_id", row.id).eq("generation", c.generation).eq("time_slot", data.slot);
    if (error) throw new Error("Không cập nhật được khung giờ.");
    return { ok: true };
  });

/**
 * Admin "Code tên": every non-revoked team of the main list with its members (ID, name, name code),
 * colour and nation, plus the time slots it joined (room order) — no logos, so it stays light.
 */
export const adminNameCodeTeamsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  const client = await db();
  const id = await mainCollectionId(client);
  if (!id) return { teams: [] };
  const { data: collection } = await client.from("team_collections").select("generation").eq("id", id).single();
  const { data: entries } = await client.from("team_participations").select("team_id, time_slot, seat_order, created_at").eq("collection_id", id).eq("generation", collection?.generation ?? 0);
  const { data, error } = await client.from("team_submissions").select("id, game_name, display_name, members, name_color, code_nation, updated_at").eq("collection_id", id).eq("revoked", false).order("game_name");
  if (error) throw new Error("Không tải được danh sách team.");
  return {
    teams: (data ?? []).map((t) => {
      const mine = (entries ?? []).filter((e) => e.team_id === t.id);
      return {
        id: t.id,
        gameName: t.game_name,
        displayName: t.display_name,
        color: t.name_color || "#FFFFFF",
        nation: t.code_nation,
        updatedAt: t.updated_at,
        members: storedMembers(t.members).map(({ name, gameId, codeName }) => ({ name, gameId, codeName: codeName ?? "" })),
        slots: Object.fromEntries(mine.map((e) => [e.time_slot, { order: e.seat_order, joined: e.created_at }])) as Record<string, { order: number | null; joined: string }>,
      };
    }),
  };
});

/** Admin: name-code colour and/or nation (PlayerNation) of one team, or of many teams at once. */
export const adminSetNameCodeFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      teamIds: z.array(z.string().uuid()).min(1).max(200),
      color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      nation: z.string().trim().max(40).regex(/^[^\u0000-\u001f"\\]*$/).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("@/lib/admin/admin-session.server");
    await requireAdmin();
    const client = await db();
    const patch: { name_color?: string; code_nation?: string } = {};
    if (data.color) patch.name_color = data.color.toUpperCase();
    if (data.nation !== undefined) patch.code_nation = data.nation;
    if (!Object.keys(patch).length) return { ok: true };
    const { error } = await client.from("team_submissions").update(patch).in("id", data.teamIds);
    if (error) throw new Error("Không lưu được màu / tên team cho code tên.");
    return { ok: true };
  });
