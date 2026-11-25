import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { promoInputSchema, type Promo, type PromoKind } from "./promo";

const BUCKET = "promo-posters";
const SIGNED_FOR = 60 * 60 * 24 * 7;

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function admin() {
  const { requireAdmin } = await import("@/lib/admin/admin-session.server");
  await requireAdmin();
  return db();
}

type Row = { id: string; kind: string; title: string; info: string; form_url: string; active: boolean; sort_order: number; poster_path: string | null };
async function withPosters(rows: Row[]): Promise<Promo[]> {
  const client = await db();
  const paths = rows.map((r) => r.poster_path).filter((p): p is string => !!p);
  const signed = paths.length ? (await client.storage.from(BUCKET).createSignedUrls(paths, SIGNED_FOR)).data ?? [] : [];
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as PromoKind,
    title: r.title,
    info: r.info,
    formUrl: r.form_url,
    active: r.active,
    sortOrder: r.sort_order,
    poster: signed.find((s) => s.path === r.poster_path)?.signedUrl ?? null,
  }));
}

const COLS = "id, kind, title, info, form_url, active, sort_order, poster_path";

/** Public: shown promotions for the team registration page. */
export const listPublicPromosFn = createServerFn({ method: "GET" }).handler(async () => {
  const client = await db();
  const { data, error } = await client.from("promotions").select(COLS).eq("active", true).order("sort_order").order("created_at", { ascending: false }).limit(20);
  if (error) throw new Error("Không tải được sự kiện.");
  return withPosters(data ?? []);
});

export const listAdminPromosFn = createServerFn({ method: "GET" }).handler(async () => {
  const client = await admin();
  const { data, error } = await client.from("promotions").select(COLS).order("sort_order").order("created_at", { ascending: false });
  if (error) throw new Error("Không tải được sự kiện.");
  return withPosters(data ?? []);
});

function decodePoster(dataUrl: string) {
  const [header, encoded] = dataUrl.split(",");
  if (!header || !encoded) throw new Error("Poster không hợp lệ.");
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
  const webp = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const mime = png ? "image/png" : webp ? "image/webp" : jpeg ? "image/jpeg" : null;
  if (!mime || !header.includes(mime)) throw new Error("Poster phải là ảnh PNG, WebP hoặc JPG.");
  return { bytes, mime };
}

export const savePromoFn = createServerFn({ method: "POST" })
  .inputValidator(promoInputSchema)
  .handler(async ({ data }) => {
    const client = await admin();
    let oldPath: string | null = null;
    if (data.id) {
      const { data: row, error } = await client.from("promotions").select("poster_path").eq("id", data.id).maybeSingle();
      if (error || !row) throw new Error("Không tìm thấy sự kiện.");
      oldPath = row.poster_path;
    }
    let path = data.removePoster ? null : oldPath;
    let uploaded: string | null = null;
    if (data.poster) {
      const { bytes, mime } = decodePoster(data.poster);
      uploaded = `${crypto.randomUUID()}.${mime.split("/")[1]}`;
      const { error } = await client.storage.from(BUCKET).upload(uploaded, bytes, { contentType: mime });
      if (error) throw new Error("Không lưu được poster.");
      path = uploaded;
    }
    const values = { kind: data.kind, title: data.title, info: data.info, form_url: data.formUrl, active: data.active, sort_order: data.sortOrder, poster_path: path, updated_at: new Date().toISOString() };
    const result = data.id
      ? await client.from("promotions").update(values).eq("id", data.id).select("id").single()
      : await client.from("promotions").insert(values).select("id").single();
    if (result.error || !result.data) {
      if (uploaded) await client.storage.from(BUCKET).remove([uploaded]);
      throw new Error("Không lưu được sự kiện.");
    }
    if (oldPath && oldPath !== path) await client.storage.from(BUCKET).remove([oldPath]);
    return { id: result.data.id };
  });

export const deletePromoFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const client = await admin();
    const { data: row, error } = await client.from("promotions").delete().eq("id", data.id).select("poster_path").maybeSingle();
    if (error) throw new Error("Không xoá được sự kiện.");
    if (row?.poster_path) await client.storage.from(BUCKET).remove([row.poster_path]);
    return { ok: true };
  });
