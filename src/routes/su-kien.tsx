import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, ImagePlus, Loader2, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { AppNav } from "@/components/AppNav";
import { MascotPosterCart } from "@/components/promo/MascotPosterCart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { requireAdminRoute } from "@/lib/admin/guard";
import { downscaleDataUrl, readFileAsDataUrl } from "@/lib/image-utils";
import { PROMO_KINDS, promoInputSchema, type Promo, type PromoKind } from "@/lib/promo/promo";
import { deletePromoFn, listAdminPromosFn, savePromoFn } from "@/lib/promo/promo.functions";

export const Route = createFileRoute("/su-kien")({
  beforeLoad: requireAdminRoute,
  head: () => ({ meta: [
    { title: "Sự kiện & ưu đãi — Custom AT Admin" },
    { name: "description", content: "Thêm giải đấu, sự kiện, ưu đãi với poster và link form để hiện trên trang đăng ký team." },
    { property: "og:title", content: "Sự kiện & ưu đãi — Custom AT Admin" },
    { property: "og:description", content: "Quản lý poster giải đấu, sự kiện và ưu đãi trên trang đăng ký team." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: PromoAdmin,
});

type Draft = { id: string | null; kind: PromoKind; title: string; info: string; formUrl: string; active: boolean; sortOrder: number; posterPreview: string | null; newPoster: string | null; removePoster: boolean };
const empty = (): Draft => ({ id: null, kind: "tournament", title: "", info: "", formUrl: "", active: true, sortOrder: 0, posterPreview: null, newPoster: null, removePoster: false });
const fromPromo = (p: Promo): Draft => ({ id: p.id, kind: p.kind, title: p.title, info: p.info, formUrl: p.formUrl, active: p.active, sortOrder: p.sortOrder, posterPreview: p.poster, newPoster: null, removePoster: false });

function PromoAdmin() {
  const list = useQuery({ queryKey: ["admin-promos"], queryFn: () => listAdminPromosFn() });
  const [draft, setDraft] = useState<Draft>(empty);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((x) => ({ ...x, [k]: v }));

  const pickPoster = async (file?: File) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { toast.error("Chọn ảnh PNG, JPG hoặc WebP."); return; }
    try {
      const small = await downscaleDataUrl(await readFileAsDataUrl(file), 1600, 0.86);
      setDraft((x) => ({ ...x, newPoster: small, posterPreview: small, removePoster: false }));
    } catch { toast.error("Không đọc được ảnh poster."); }
  };

  const save = async () => {
    const parsed = promoInputSchema.safeParse({ id: draft.id, kind: draft.kind, title: draft.title, info: draft.info, formUrl: draft.formUrl.trim(), active: draft.active, sortOrder: draft.sortOrder, poster: draft.newPoster, removePoster: draft.removePoster });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ."); return; }
    setBusy(true);
    try {
      await savePromoFn({ data: parsed.data });
      toast.success(draft.id ? "Đã cập nhật." : "Đã thêm vào trang đăng ký team.");
      setDraft(empty());
      await list.refetch();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Không lưu được."); }
    finally { setBusy(false); }
  };

  const remove = async (p: Promo) => {
    if (!confirm(`Xoá "${p.title}"?`)) return;
    setBusy(true);
    try { await deletePromoFn({ data: { id: p.id } }); if (draft.id === p.id) setDraft(empty()); await list.refetch(); toast.success("Đã xoá."); }
    catch { toast.error("Không xoá được."); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen">
      <AppNav />
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section>
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.4em] text-primary">Trang đăng ký team · Quảng cáo</div>
          <h1 className="font-ffws text-4xl font-black uppercase italic leading-[1.05] sm:text-5xl">
            <span className="text-chrome">Sự kiện,</span> <span className="text-primary text-glow">giải đấu &amp; ưu đãi</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">Mục đang hiện sẽ chạy thành slide poster trên link đăng ký logo & tên team, kèm thông tin và nút mở form đăng ký.</p>

          <form className="ad-plate mt-6 space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold uppercase">{draft.id ? "Sửa mục" : "Thêm mục mới"}</h2>
              {draft.id && <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(empty())}><X /> Huỷ sửa</Button>}
            </div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Loại">
              {(Object.keys(PROMO_KINDS) as PromoKind[]).map((k) => (
                <Button key={k} type="button" role="radio" aria-checked={draft.kind === k} variant={draft.kind === k ? "neon" : "ghostNeon"} size="sm" onClick={() => set("kind", k)}>{PROMO_KINDS[k]}</Button>
              ))}
            </div>
            <div className="space-y-1.5"><label htmlFor="p-title" className="text-sm font-semibold">Tên giải / sự kiện</label><Input id="p-title" value={draft.title} onChange={(e) => set("title", e.target.value)} maxLength={120} required /></div>
            <div className="space-y-1.5"><label htmlFor="p-info" className="text-sm font-semibold">Thông tin (thời gian, giải thưởng, thể lệ…)</label><Textarea id="p-info" value={draft.info} onChange={(e) => set("info", e.target.value)} maxLength={2000} rows={6} /></div>
            <div className="space-y-1.5"><label htmlFor="p-form" className="text-sm font-semibold">Link form đăng ký</label><Input id="p-form" value={draft.formUrl} onChange={(e) => set("formUrl", e.target.value)} placeholder="https://forms.gle/…" inputMode="url" /></div>
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1.5"><label htmlFor="p-order" className="text-sm font-semibold">Thứ tự</label><Input id="p-order" type="number" value={draft.sortOrder} onChange={(e) => set("sortOrder", Number(e.target.value) || 0)} className="w-24" /></div>
              <label className="flex items-center gap-2 pb-2 text-sm font-semibold"><Switch checked={draft.active} onCheckedChange={(v) => set("active", v)} /> Hiện trên trang đăng ký</label>
            </div>
            <div className="flex items-center gap-4">
              <button type="button" onClick={() => fileRef.current?.click()} className="grid aspect-[4/5] w-32 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-dashed border-primary/40 bg-neon-soft/30 transition hover:border-primary" aria-label="Chọn poster">
                {draft.posterPreview && !draft.removePoster ? <img src={draft.posterPreview} alt="Poster" className="size-full object-cover" /> : <ImagePlus className="size-8 text-primary" />}
              </button>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>Poster dọc (tỉ lệ 4:5 đẹp nhất), PNG/JPG/WebP.</p>
                <div className="flex gap-2">
                  <Button type="button" variant="ghostNeon" size="sm" onClick={() => fileRef.current?.click()}><ImagePlus /> Chọn poster</Button>
                  {draft.posterPreview && !draft.removePoster && <Button type="button" variant="ghost" size="sm" onClick={() => setDraft((x) => ({ ...x, newPoster: null, posterPreview: null, removePoster: true }))}><Trash2 /> Bỏ</Button>}
                </div>
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { void pickPoster(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
            <Button type="submit" variant="neon" className="h-12 w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : draft.id ? <Save /> : <Plus />} {draft.id ? "Lưu thay đổi" : "Thêm vào trang đăng ký"}</Button>
          </form>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold uppercase">Danh sách ({list.data?.length ?? 0})</h2>
          {list.isPending ? <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải…</p>
            : list.isError ? <p role="alert" className="text-destructive">Không tải được danh sách.</p>
            : !list.data.length ? <p className="ad-panel p-5 text-muted-foreground">Chưa có sự kiện nào. Thêm mục đầu tiên ở bên trái.</p>
            : list.data.map((p) => (
              <article key={p.id} className={`ad-plate flex gap-4 p-4 ${p.active ? "" : "opacity-60"}`}>
                <div className="aspect-[4/5] w-24 shrink-0 overflow-hidden rounded-lg bg-muted">{p.poster && <img src={p.poster} alt="" className="size-full object-cover" />}</div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.3em] text-primary">{PROMO_KINDS[p.kind]} · #{p.sortOrder}</div>
                  <h3 className="break-words font-display text-xl font-bold uppercase">{p.title}</h3>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{p.info}</p>
                  {p.formUrl && <a href={p.formUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-primary underline">{p.formUrl}</a>}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">{p.active ? <><Eye className="size-3" /> Đang hiện</> : <><EyeOff className="size-3" /> Đang ẩn</>}</span>
                    <Button variant="ghostNeon" size="sm" onClick={() => { setDraft(fromPromo(p)); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Pencil /> Sửa</Button>
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => remove(p)} aria-label={`Xoá ${p.title}`}><Trash2 /></Button>
                  </div>
                </div>
              </article>
            ))}
        </section>
      </main>
      <MascotPosterCart promos={list.data ?? []} />
    </div>
  );
}
