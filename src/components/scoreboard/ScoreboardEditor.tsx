import { useRef } from "react";
import { ArrowDownWideNarrow, Check, ImagePlus, MonitorPlay, Plus, Smartphone, Trash2, X } from "lucide-react";

import { TEMPLATE_URLS } from "./ScoreboardPreview";
import { LANDSCAPE_URLS } from "./useLandscapePlayer";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readFileAsDataUrl, squareLogo } from "@/lib/image-utils";
import {
  MAX_TEAMS,
  TIME_SLOTS,
  championOf,
  sortTeams,
  type LayoutKind,
  type ScoreboardData,
  type TemplateKind,
  type TeamRow,
} from "@/lib/scoreboard-types";
import { cn } from "@/lib/utils";

type Props = {
  data: ScoreboardData;
  onChange: (next: ScoreboardData) => void;
};

function LogoPicker({
  value,
  onChange,
  size = "sm",
  label,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  size?: "sm" | "lg";
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const pick = async (file?: File) => {
    if (!file) return;
    const url = await readFileAsDataUrl(file);
    onChange(await squareLogo(url, size === "lg" ? 400 : 192));
  };
  const dim = size === "lg" ? "size-20" : "size-9";
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => ref.current?.click()}
        aria-label={label}
        title={label}
        className={cn(
          dim,
          "grid place-items-center overflow-hidden rounded-full border border-primary/50 bg-background text-muted-foreground transition-colors hover:border-primary hover:text-primary",
        )}
      >
        {value ? (
          <img src={value} alt="" className="size-full object-cover" />
        ) : (
          <ImagePlus className={size === "lg" ? "size-6" : "size-4"} />
        )}
      </button>
      {value && (
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="Xoá ảnh"
          className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-destructive text-destructive-foreground"
        >
          <X className="size-3" />
        </button>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function Section({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="ad-panel p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-display text-xl font-bold uppercase tracking-wide">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

const TEMPLATE_OPTIONS: Array<{ id: TemplateKind; title: string; hint: Record<LayoutKind, string> }> = [
  {
    id: "mvp",
    title: "Có MVP Kill",
    hint: { portrait: "Khung MVP: người chơi, đội, kill, damage", landscape: "Khung MVP: người chơi, đội, kill, damage" },
  },
  {
    id: "top1",
    title: "Không MVP",
    hint: {
      portrait: "Thay bằng khung TOP 1 TEAM — đội hạng 01",
      landscape: "Thay bằng khung TEAM CHAMPION — đội hạng 01",
    },
  },
];

const LAYOUT_OPTIONS: Array<{ id: LayoutKind; title: string; hint: string; icon: typeof Smartphone }> = [
  { id: "portrait", title: "Dọc", hint: "Poster · PNG + GIF gửi Zalo", icon: Smartphone },
  { id: "landscape", title: "Ngang", hint: "1920×1080 · gắn OBS live", icon: MonitorPlay },
];

const num = (v: string) => {
  const n = Number(v.replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export function ScoreboardEditor({ data, onChange }: Props) {
  const set = (patch: Partial<ScoreboardData>) => onChange({ ...data, ...patch });
  const setTeam = (id: string, patch: Partial<TeamRow>) =>
    set({ teams: data.teams.map((t) => (t.id === id ? { ...t, ...patch } : t)) });

  const teamNames = data.teams.map((t) => t.name).filter(Boolean);

  const champ = championOf(data.teams);

  return (
    <div className="space-y-4">
      <Section title="Mẫu bảng điểm">
        <div className="mb-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Kiểu bảng điểm">
          {LAYOUT_OPTIONS.map((o) => {
            const active = data.layout === o.id;
            const Icon = o.icon;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => set({ layout: o.id })}
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-all",
                  active ? "border-primary bg-primary text-primary-foreground shadow-neon" : "border-border hover:border-primary/50",
                )}
              >
                <Icon className="size-5 shrink-0" />
                <span className="min-w-0">
                  <span className="block font-display text-lg font-black uppercase leading-none">{o.title}</span>
                  <span className={cn("block text-[11px]", active ? "text-primary-foreground/80" : "text-muted-foreground")}>
                    {o.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Mẫu bảng điểm">
          {TEMPLATE_OPTIONS.map((o) => {
            const active = data.template === o.id;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => set({ template: o.id })}
                className={cn(
                  "relative flex gap-3 rounded-lg border p-2 text-left transition-all",
                  active
                    ? "border-primary bg-neon-soft shadow-neon"
                    : "border-border hover:border-primary/50",
                )}
              >
                <div className="relative h-24 w-[77px] shrink-0 overflow-hidden rounded border border-border bg-background">
                  {/* zoom on the bottom-left panel, which is the only difference */}
                  {data.layout === "landscape" ? (
                    <img
                      src={LANDSCAPE_URLS[o.id]}
                      alt=""
                      loading="lazy"
                      className="absolute left-0 top-0 max-w-none"
                      style={{ width: 640, transform: "translate(-14px, -199px)" }}
                    />
                  ) : (
                    <img
                      src={TEMPLATE_URLS[o.id]}
                      alt=""
                      loading="lazy"
                      className="absolute left-0 top-0 max-w-none"
                      style={{ width: 252, transform: "translate(-12px, -196px)" }}
                    />
                  )}
                </div>
                <div className="min-w-0 py-1">
                  <div className="font-display text-lg font-bold uppercase leading-tight">
                    {o.title}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{o.hint[data.layout]}</div>
                </div>
                {active && (
                  <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Ngày & khung giờ">
        <div className="grid gap-3 sm:grid-cols-[180px_1fr] sm:items-center">
          <Input
            value={data.date}
            onChange={(e) => set({ date: e.target.value })}
            placeholder="dd/mm/yyyy"
            className="font-display text-lg md:text-lg font-bold tracking-wider"
            aria-label="Ngày"
          />
          <div className="flex flex-wrap gap-2">
            {TIME_SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => set({ timeSlot: data.timeSlot === slot ? null : slot })}
                className={cn(
                  "rounded-full border px-3 py-1 font-display text-base font-bold transition-all",
                  data.timeSlot === slot
                    ? "border-primary bg-primary text-primary-foreground shadow-neon"
                    : "border-border text-foreground hover:border-primary/60",
                )}
              >
                {slot}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section
        title={`Bảng xếp hạng (${data.teams.length}/${MAX_TEAMS})`}
        action={
          <Button variant="ghost" size="sm" onClick={() => set({ teams: sortTeams(data.teams) })}>
            <ArrowDownWideNarrow /> Sắp xếp theo điểm
          </Button>
        }
      >
        <div className="mb-2 hidden grid-cols-[28px_36px_1fr_64px_64px_70px_32px] gap-2 px-1 font-display text-xs font-bold uppercase tracking-wider text-muted-foreground sm:grid">
          <span>#</span>
          <span>Logo</span>
          <span>Đội</span>
          <span className="text-center text-primary">Booyah</span>
          <span className="text-center">Kill</span>
          <span className="text-center text-primary">Points</span>
          <span />
        </div>
        <div className="space-y-2">
          {data.teams.map((t, i) => (
            <div
              key={t.id}
              className="grid grid-cols-[28px_36px_1fr_32px] items-center gap-2 rounded-lg bg-muted/50 p-1.5 sm:grid-cols-[28px_36px_1fr_64px_64px_70px_32px]"
            >
              <span
                className={cn(
                  "grid h-8 place-items-center rounded font-display text-base font-black",
                  i < 3 ? "bg-foreground text-background" : "bg-primary text-primary-foreground",
                )}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <LogoPicker
                value={t.logo}
                onChange={(logo) => setTeam(t.id, { logo })}
                label={`Logo ${t.name}`}
              />
              <Input
                value={t.name}
                onChange={(e) => setTeam(t.id, { name: e.target.value })}
                placeholder="Tên đội"
                className="h-9 font-semibold"
              />
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive sm:order-last"
                onClick={() => set({ teams: data.teams.filter((x) => x.id !== t.id) })}
                aria-label="Xoá đội"
              >
                <Trash2 />
              </Button>
              <div className="col-span-4 grid grid-cols-3 gap-2 sm:col-span-3 sm:contents">
                <Input
                  inputMode="numeric"
                  value={String(t.booyah)}
                  onChange={(e) => setTeam(t.id, { booyah: num(e.target.value) })}
                  className="h-9 text-center font-display text-lg md:text-lg font-bold text-primary"
                  aria-label="Booyah"
                />
                <Input
                  inputMode="numeric"
                  value={String(t.kills)}
                  onChange={(e) => setTeam(t.id, { kills: num(e.target.value) })}
                  className="h-9 text-center font-display text-lg md:text-lg font-bold"
                  aria-label="Kill"
                />
                <Input
                  inputMode="numeric"
                  value={String(t.points)}
                  onChange={(e) => setTeam(t.id, { points: num(e.target.value) })}
                  className="h-9 text-center font-display text-lg md:text-lg font-bold text-primary"
                  aria-label="Points"
                />
              </div>
            </div>
          ))}
        </div>
        {data.teams.length < MAX_TEAMS && (
          <Button
            variant="ghostNeon"
            className="mt-3 w-full"
            onClick={() =>
              set({
                teams: [
                  ...data.teams,
                  { id: crypto.randomUUID(), name: "", booyah: 0, kills: 0, points: 0, logo: null },
                ],
              })
            }
          >
            <Plus /> Thêm đội
          </Button>
        )}
      </Section>

      <Section title="Booyah từng trận">
        <datalist id="team-names">
          {teamNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <div className="grid gap-2 sm:grid-cols-2">
          {data.matches.map((m, j) => (
            <label key={j} className="flex items-center gap-2">
              <span className="w-16 shrink-0 font-display text-base font-bold uppercase text-primary">
                Trận {j + 1}
              </span>
              <Input
                list="team-names"
                value={m}
                onChange={(e) => {
                  const matches = [...data.matches];
                  matches[j] = e.target.value;
                  set({ matches });
                }}
                placeholder="Đội Booyah"
                className="h-9"
              />
            </label>
          ))}
        </div>
      </Section>

      {data.template === "top1" ? (
        <Section title={data.layout === "landscape" ? "Team Champion" : "Top 1 Team"}>
          <p className="text-sm text-muted-foreground">
            Khung {data.layout === "landscape" ? "TEAM CHAMPION" : "TOP 1"} tự lấy đội ở hàng <span className="font-bold text-primary">01</span>
            {champ?.name ? (
              <>
                {" "}
                — hiện là{" "}
                <span className="font-bold text-foreground">
                  {champ.name.toLocaleUpperCase("vi-VN")}
                </span>{" "}
                ({champ.booyah} booyah · {champ.kills} kill · {champ.points} points)
              </>
            ) : null}
            . Bấm “Sắp xếp theo điểm” để đưa đội nhiều điểm nhất lên đầu.
          </p>
        </Section>
      ) : (
        <Section title="MVP Kill">
          <div className="flex gap-4">
            <LogoPicker
              size="lg"
              value={data.mvp.avatar}
              onChange={(avatar) => set({ mvp: { ...data.mvp, avatar } })}
              label="Ảnh MVP"
            />
            <div className="grid flex-1 grid-cols-2 gap-2">
              <Input
                value={data.mvp.player}
                onChange={(e) => set({ mvp: { ...data.mvp, player: e.target.value } })}
                placeholder="Tên người chơi"
                className="col-span-2 h-9 sm:col-span-1"
              />
              <Input
                list="team-names"
                value={data.mvp.team}
                onChange={(e) => set({ mvp: { ...data.mvp, team: e.target.value } })}
                placeholder="Tên đội"
                className="col-span-2 h-9 sm:col-span-1"
              />
              <Input
                inputMode="numeric"
                value={data.mvp.kills}
                onChange={(e) => set({ mvp: { ...data.mvp, kills: e.target.value } })}
                placeholder="Kill"
                className="h-9 font-display text-lg md:text-lg font-bold text-primary"
              />
              <Input
                inputMode="numeric"
                value={data.mvp.damage}
                onChange={(e) => set({ mvp: { ...data.mvp, damage: e.target.value } })}
                placeholder="Damage"
                className="h-9 font-display text-lg md:text-lg font-bold text-primary"
              />
            </div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Không có ảnh MVP thì bảng sẽ dùng logo của đội MVP.
          </p>
        </Section>
      )}
    </div>
  );
}
