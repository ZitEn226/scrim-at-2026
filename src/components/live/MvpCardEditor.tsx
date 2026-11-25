import { useMemo, useRef, useState } from "react";
import { ImagePlus, Loader2, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { autoCard, emptyMvpCard, mergeCard, playerOpOf, type LiveEditorState, type MvpCard } from "@/lib/live-match/board";
import { FF_CHARS, FF_PETS, FF_WEAPONS, ffChar, ffPet, ffWeapon, fold } from "@/lib/live-match/ff-catalog";
import { cutoutPhoto } from "@/lib/live-match/image";
import { removePhotoBackground } from "@/lib/live-match/remove-bg";
import { computeMatch, teamKey } from "@/lib/live-match/standings";
import { cn } from "@/lib/utils";
import { imageHasBackground, useLogoFit } from "./board-parts";

type Update = (fn: (s: LiveEditorState) => LiveEditorState) => void;
type Kind = "char" | "pet" | "weapon";
type SlotKey = "active" | "p0" | "p1" | "p2" | "pet" | "weapon" | "weapon2";

const SLOT_KIND: Record<SlotKey, Kind> = { active: "char", p0: "char", p1: "char", p2: "char", pet: "pet", weapon: "weapon", weapon2: "weapon" };
const SLOT_TITLE: Record<SlotKey, string> = {
  active: "Nhân vật kỹ năng chủ động",
  p0: "Kỹ năng bị động 1",
  p1: "Kỹ năng bị động 2",
  p2: "Kỹ năng bị động 3",
  pet: "Trợ thủ (pet)",
  weapon: "Vũ khí chính",
  weapon2: "Vũ khí phụ",
};

function slotValue(card: MvpCard, slot: SlotKey): number | null {
  if (slot === "active" || slot === "pet" || slot === "weapon" || slot === "weapon2") return card[slot];
  return card.passives[Number(slot[1])] ?? null;
}

function slotItem(card: MvpCard, slot: SlotKey) {
  const id = slotValue(card, slot);
  const kind = SLOT_KIND[slot];
  if (kind === "char") {
    const c = ffChar(id);
    return c ? { name: c.name, img: slot === "active" ? c.cover : c.head } : null;
  }
  if (kind === "pet") {
    const p = ffPet(id);
    return p ? { name: p.name, img: p.img } : null;
  }
  const w = ffWeapon(id);
  return w ? { name: w.name, img: w.img } : null;
}

/** Grid picker with accent-insensitive search for characters, pets or weapons. */
function Picker({ kind, title, current, onPick, onClose }: { kind: Kind; title: string; current: number | null; onPick: (id: number | null) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<string>("");
  const types = useMemo(() => [...new Set(FF_WEAPONS.map((w) => w.type).filter(Boolean))], []);
  const items = useMemo(() => {
    const f = fold(q);
    const list =
      kind === "char"
        ? FF_CHARS.map((c) => ({ id: c.id, name: c.name, sub: c.skill, img: c.head, search: `${c.name} ${c.title} ${c.skill}` }))
        : kind === "pet"
          ? FF_PETS.map((p) => ({ id: p.id, name: p.name, sub: "", img: p.img, search: p.name }))
          : FF_WEAPONS.filter((w) => !type || w.type === type).map((w) => ({ id: w.id, name: w.name, sub: w.type, img: w.img, search: `${w.name} ${w.type}` }));
    return f ? list.filter((x) => fold(x.search).includes(f)) : list;
  }, [kind, q, type]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="ad-plate max-h-[86vh] max-w-3xl overflow-hidden border-primary/30 p-0">
        <DialogHeader className="space-y-1 px-5 pt-5">
          <DialogTitle className="font-display text-2xl font-black uppercase tracking-wide">{title}</DialogTitle>
          <DialogDescription>
            {kind === "char" ? `${FF_CHARS.length} nhân vật` : kind === "pet" ? `${FF_PETS.length} trợ thủ` : `${FF_WEAPONS.length} vũ khí`} lấy từ trang Free Fire chính thức.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2 px-5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên…" className="h-9 pl-9" aria-label="Tìm" />
          </div>
          {current != null ? (
            <Button variant="ghost" size="sm" onClick={() => onPick(null)}>
              <X /> Bỏ chọn
            </Button>
          ) : null}
        </div>
        {kind === "weapon" ? (
          <div className="flex flex-wrap gap-1.5 px-5">
            {["", ...types].map((t) => (
              <button
                key={t || "all"}
                type="button"
                aria-pressed={type === t}
                onClick={() => setType(t)}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 font-display text-sm font-bold uppercase transition-colors",
                  type === t ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-primary/60",
                )}
              >
                {t || "Tất cả"}
              </button>
            ))}
          </div>
        ) : null}
        <div className="max-h-[56vh] overflow-y-auto px-5 pb-5">
          <div className={cn("grid gap-2", kind === "weapon" ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-3 sm:grid-cols-5")}>
            {items.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => onPick(it.id)}
                className={cn(
                  "group flex flex-col items-center gap-1 rounded-xl border bg-muted/40 p-2 text-center transition-all hover:border-primary hover:bg-neon-soft",
                  current === it.id ? "border-primary bg-neon-soft shadow-neon" : "border-border/60",
                )}
              >
                <div className={cn("grid w-full place-items-center overflow-hidden rounded-lg bg-background/60", kind === "weapon" ? "h-16" : "aspect-square")}>
                  <img src={it.img} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} className={cn("max-h-full max-w-full transition-transform group-hover:scale-105", kind === "char" ? "size-full object-cover" : "object-contain")} />
                </div>
                <span className="w-full truncate font-display text-sm font-bold uppercase leading-tight">{it.name}</span>
                {it.sub ? <span className="w-full truncate text-[10px] text-muted-foreground">{it.sub}</span> : null}
              </button>
            ))}
          </div>
          {items.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Không tìm thấy.</p> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SlotButton({
  card,
  slot,
  onOpen,
  auto = false,
  big = false,
  wide = false,
}: {
  card: MvpCard;
  slot: SlotKey;
  onOpen: (s: SlotKey) => void;
  /** the slot shows what matchstats reported (nothing picked by hand) */
  auto?: boolean;
  big?: boolean;
  wide?: boolean;
}) {
  const item = slotItem(card, slot);
  const kind = SLOT_KIND[slot];
  return (
    <button
      type="button"
      onClick={() => onOpen(slot)}
      title={SLOT_TITLE[slot]}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border bg-muted/40 text-left transition-all hover:border-primary",
        item ? "border-primary/40" : "border-dashed border-border",
        big ? "row-span-2" : "",
        wide ? "col-span-2" : "",
      )}
    >
      <div className={cn("relative grid w-full flex-1 place-items-center overflow-hidden", big ? "min-h-[150px]" : "min-h-[64px]")}>
        {item ? (
          <img src={item.img} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} className={cn("absolute inset-0 size-full", kind === "char" ? "object-cover object-top" : "object-contain p-1.5")} />
        ) : (
          <Plus className="size-5 text-muted-foreground transition-colors group-hover:text-primary" />
        )}
        {item && auto ? (
          <span className="absolute right-1 top-1 rounded-sm bg-primary px-1 font-mono text-[9px] font-bold uppercase tracking-wider text-primary-foreground">Auto</span>
        ) : null}
      </div>
      <div className="w-full border-t border-border/60 bg-background/70 px-1.5 py-1">
        <div className="truncate text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{SLOT_TITLE[slot]}</div>
        <div className="truncate font-display text-sm font-bold uppercase leading-tight">{item?.name ?? "Chọn"}</div>
      </div>
    </button>
  );
}

/** Editor for the match-MVP showcase: player cut-out + active/passive characters, pet and weapons. */
export function MvpCardEditor({ state, update }: { state: LiveEditorState; update: Update }) {
  const mvps = useMemo(
    () =>
      state.results
        .map((r, i) => (r ? { slot: i, mvp: computeMatch(r).mvp } : null))
        .filter((x): x is { slot: number; mvp: NonNullable<ReturnType<typeof computeMatch>["mvp"]> } => !!x?.mvp),
    [state.results],
  );
  const latest = mvps[mvps.length - 1];
  const [picked, setPicked] = useState<string | null>(null);
  const sel = mvps.find((m) => teamKey(m.mvp.player) === picked) ?? latest;
  const key = sel ? teamKey(sel.mvp.player) : "";
  const manual: MvpCard = { ...emptyMvpCard(), ...(state.mvpCards?.[key] ?? {}) };
  const op = sel ? playerOpOf(state.results[sel.slot], sel.mvp.player) : null;
  const auto = autoCard(op);
  const card: MvpCard = mergeCard(manual, auto) ?? manual;
  const isAuto = (slot: SlotKey) => slotValue(manual, slot) == null && auto != null && slotValue(auto, slot) != null;
  const [open, setOpen] = useState<SlotKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [original, setOriginal] = useState<{ key: string; src: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const framed = useLogoFit(card.photo ?? undefined).solid;

  if (!sel) return <p className="text-sm text-muted-foreground">Lấy kết quả ít nhất một trận để hiện MVP của trận.</p>;

  const setCard = (patch: Partial<MvpCard>) =>
    update((s) => ({ ...s, mvpCards: { ...s.mvpCards, [key]: { ...emptyMvpCard(), ...(s.mvpCards?.[key] ?? {}), ...patch } } }));

  const setSlot = (slot: SlotKey, id: number | null) => {
    if (slot === "active" || slot === "pet" || slot === "weapon" || slot === "weapon2") setCard({ [slot]: id });
    else {
      const passives = [0, 1, 2].map((i) => manual.passives[i] ?? null);
      passives[Number(slot[1])] = id;
      setCard({ passives });
    }
  };

  /** Cuts the player out; if that fails the photo simply stays in its frame. */
  const cutBackground = async (src: string) => {
    setRemoving(true);
    try {
      setCard({ photo: await removePhotoBackground(src) });
      toast.success("Đã xoá nền ảnh tuyển thủ.");
    } catch {
      toast.error("Không xoá nền được ảnh này, ảnh sẽ được đặt trong khung.");
    } finally {
      setRemoving(false);
    }
  };

  const pickPhoto = async (file: File) => {
    setBusy(true);
    try {
      const src = await cutoutPhoto(file);
      setCard({ photo: src });
      setOriginal({ key, src });
      setBusy(false);
      // photo still has its background → remove it automatically (the frame is the fallback)
      if (await imageHasBackground(src)) await cutBackground(src);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không đọc được ảnh này.");
    } finally {
      setBusy(false);
    }
  };
  const canRevert = !!(card.photo && original && original.key === key && original.src !== card.photo);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn MVP của trận">
        {mvps.map((m) => {
          const active = teamKey(m.mvp.player) === key;
          return (
            <button
              key={m.slot}
              type="button"
              aria-pressed={active}
              onClick={() => setPicked(teamKey(m.mvp.player))}
              className={cn(
                "rounded-full border px-3 py-1 text-left font-display text-sm font-bold uppercase transition-all",
                active ? "border-primary bg-primary text-primary-foreground shadow-neon" : "border-border hover:border-primary/60",
              )}
            >
              Trận {m.slot + 1} · {m.mvp.player}
            </button>
          );
        })}
      </div>

      <div className="text-sm text-muted-foreground">
        <b className="uppercase text-foreground">{sel.mvp.player}</b> · {sel.mvp.team} · {sel.mvp.kills} kill · {sel.mvp.damage} dmg · {sel.mvp.assists} hỗ trợ
        {op ? (
          <span className="block">
            {op.knockdowns} hạ gục · {op.headshots} headshot · sống {Math.floor(op.survival / 60)}:{String(op.survival % 60).padStart(2, "0")} · cứu {op.revives}
            {op.weapons[0] ? ` · súng chính ${op.weapons[0].name} (${op.weapons[0].kills} kill, ${op.weapons[0].damage} dmg)` : ""}
          </span>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-[132px_1fr]">
        <div className="relative">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Ảnh tuyển thủ MVP"
            className="grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-xl border border-dashed border-primary/50 bg-[radial-gradient(circle_at_50%_30%,var(--neon-soft),transparent_70%)] text-muted-foreground transition-colors hover:border-primary hover:text-primary"
          >
            {busy ? (
              <Loader2 className="size-6 animate-spin" />
            ) : card.photo ? (
              <>
                <img src={card.photo} alt="" className={cn("size-full object-bottom", framed ? "object-cover" : "object-contain")} />
                {removing ? (
                  <span className="absolute inset-0 grid place-items-center bg-background/70 px-2 text-center text-xs font-semibold text-foreground">
                    <span className="flex flex-col items-center gap-1">
                      <Loader2 className="size-5 animate-spin" />
                      Đang xoá nền…
                    </span>
                  </span>
                ) : null}
              </>
            ) : (
              <span className="flex flex-col items-center gap-1 px-2 text-center text-xs">
                <ImagePlus className="size-6" />
                Ảnh tuyển thủ
                <span className="text-[10px] opacity-80">Tự xoá nền</span>
              </span>
            )}
          </button>
          {card.photo ? (
            <button
              type="button"
              onClick={() => setCard({ photo: null })}
              aria-label="Xoá ảnh tuyển thủ"
              className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-destructive text-destructive-foreground"
            >
              <X className="size-3" />
            </button>
          ) : null}
          {card.photo && !removing && !busy ? (
            <div className="mt-1.5 space-y-1">
              {framed ? (
                <>
                  <p className="text-center text-[11px] leading-tight text-muted-foreground">Ảnh còn nền → hiện trong khung</p>
                  <Button type="button" size="sm" variant="outline" className="h-7 w-full text-xs" onClick={() => card.photo && cutBackground(card.photo)}>
                    Xoá nền ảnh
                  </Button>
                </>
              ) : null}
              {canRevert ? (
                <Button type="button" size="sm" variant="ghost" className="h-7 w-full text-xs" onClick={() => original && setCard({ photo: original.src })}>
                  Dùng ảnh gốc (có khung)
                </Button>
              ) : null}
            </div>
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) pickPhoto(f);
            }}
          />
        </div>

        <div className="grid grid-cols-4 gap-2">
          <SlotButton card={card} slot="active" auto={isAuto("active")} onOpen={setOpen} big />
          <SlotButton card={card} slot="p0" auto={isAuto("p0")} onOpen={setOpen} />
          <SlotButton card={card} slot="p1" auto={isAuto("p1")} onOpen={setOpen} />
          <SlotButton card={card} slot="p2" auto={isAuto("p2")} onOpen={setOpen} />
          <SlotButton card={card} slot="pet" auto={isAuto("pet")} onOpen={setOpen} />
          <SlotButton card={card} slot="weapon" auto={isAuto("weapon")} onOpen={setOpen} />
          <SlotButton card={card} slot="weapon2" auto={isAuto("weapon2")} onOpen={setOpen} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Ô có nhãn <b className="text-primary">AUTO</b> lấy thẳng từ mục Operation trên matchstats (kỹ năng, pet, 2 khẩu gây nhiều sát thương
        nhất). Bấm vào ô để chọn tay — lựa chọn tay luôn được ưu tiên và được nhớ theo tên tuyển thủ.
      </p>

      {open ? (
        <Picker
          kind={SLOT_KIND[open]}
          title={SLOT_TITLE[open]}
          current={slotValue(manual, open)}
          onClose={() => setOpen(null)}
          onPick={(id) => {
            setSlot(open, id);
            setOpen(null);
          }}
        />
      ) : null}
    </div>
  );
}
