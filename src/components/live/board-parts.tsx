import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";

import logoAsset from "@/assets/live/custom-at-logo.png.asset.json";
import { TEAM_AVATAR_FRAME } from "@/lib/live-match/avatar-frame";

export const LOGO_URL = logoAsset.url;

export type Vars = CSSProperties & Record<`--${string}`, string>;
/** Delay of one reveal piece, counted from the scene's --t0. */
export const d = (s: number): Vars => ({ "--d": `${s.toFixed(2)}s` });

/** Seconds from scene mount until its reveal starts (same value as the scene's --t0). */
export const SceneT0 = createContext(0);

/** 1 → "1ST", 2 → "2ND", 11 → "11TH" (as on FFWS boards). */
export function ordinal(n: number) {
  const v = n % 100;
  const s = v >= 11 && v <= 13 ? "TH" : n % 10 === 1 ? "ST" : n % 10 === 2 ? "ND" : n % 10 === 3 ? "RD" : "TH";
  return { n: String(n), s };
}

/** A number that counts up from 0 when its reveal plays. */
export function Num({ value, delay, className = "" }: { value: number | string | null | undefined; delay: number; className?: string }) {
  const t0 = useContext(SceneT0);
  const target = typeof value === "number" ? value : Number.NaN;
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!Number.isFinite(target) || target <= 0) return setN(null);
    let raf = 0;
    const start = performance.now() + (t0 + delay) * 1000;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / 900));
      setN(Math.round(target * (1 - Math.pow(1 - p, 4))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setN(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, t0, delay]);
  const shown = n === null ? (value ?? "—") : n;
  return (
    <span className={`lb-a bb-num-pop inline-block tabular-nums ${className}`} style={d(delay)}>
      {shown === "" ? "—" : shown}
    </span>
  );
}

/** Team logo; without one, the team's first letters in a soft chrome disc. */
/** How an uploaded logo sits in its frame: transparent logos are padded, logos on a solid background fill it. */
type LogoFit = { solid: false } | { solid: true; x: number; y: number; w: number; h: number };
const fitCache = new Map<string, LogoFit>();

/** Looks at the logo once: is its edge opaque (background not removed), and where is the visible content? */
function analyseLogo(src: string): Promise<LogoFit> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const n = 48;
        const c = document.createElement("canvas");
        c.width = n;
        c.height = n;
        const g = c.getContext("2d", { willReadFrequently: true });
        if (!g) return resolve({ solid: false });
        g.drawImage(img, 0, 0, n, n);
        const a = g.getImageData(0, 0, n, n).data;
        const alpha = (x: number, y: number) => a[(y * n + x) * 4 + 3]!;
        let x0 = n, y0 = n, x1 = -1, y1 = -1;
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++)
            if (alpha(x, y) > 24) {
              if (x < x0) x0 = x;
              if (y < y0) y0 = y;
              if (x > x1) x1 = x;
              if (y > y1) y1 = y;
            }
        if (x1 < 0) return resolve({ solid: false });
        // border of the visible content: mostly opaque → the logo still has its background
        // (checked one pixel inside, since the outermost row is softened when scaled down)
        const [ix0, iy0, ix1, iy1] = x1 - x0 > 4 && y1 - y0 > 4 ? [x0 + 1, y0 + 1, x1 - 1, y1 - 1] : [x0, y0, x1, y1];
        let edge = 0, opaque = 0;
        for (let x = ix0; x <= ix1; x++) for (const y of [iy0, iy1]) { edge++; if (alpha(x, y) > 200) opaque++; }
        for (let y = iy0; y <= iy1; y++) for (const x of [ix0, ix1]) { edge++; if (alpha(x, y) > 200) opaque++; }
        if (opaque / edge < 0.8) return resolve({ solid: false });
        resolve({ solid: true, x: ix0 / n, y: iy0 / n, w: (ix1 - ix0 + 1) / n, h: (iy1 - iy0 + 1) / n });
      } catch {
        resolve({ solid: false });
      }
    };
    img.onerror = () => resolve({ solid: false });
    img.src = src;
  });
}

/** Cached check: does this image still have its own (opaque) background? */
export async function imageHasBackground(src: string): Promise<boolean> {
  let f = fitCache.get(src);
  if (!f) {
    f = await analyseLogo(src);
    fitCache.set(src, f);
  }
  return f.solid;
}

export function useLogoFit(src: string | undefined): LogoFit {
  const [fit, setFit] = useState<LogoFit>(() => (src && fitCache.get(src)) || { solid: false });
  useEffect(() => {
    if (!src) return;
    const known = fitCache.get(src);
    if (known) return setFit(known);
    let live = true;
    void analyseLogo(src).then((f) => {
      fitCache.set(src, f);
      if (live) setFit(f);
    });
    return () => {
      live = false;
    };
  }, [src]);
  return fit;
}

/**
 * Team logo in one fixed round frame everywhere: a dark disc with a thin chrome ring. Logos with a
 * removed background float inside with padding; logos still on their own background are cropped to
 * fill the disc, so every team looks the same size and shape.
 */
export function Logo({ src, size, name = "", className = "", shine = false }: { src?: string | undefined; size: number; name?: string | undefined; className?: string; shine?: boolean }) {
  const fit = useLogoFit(src);
  if (!src && !name) return <div className={`shrink-0 ${className}`} style={{ width: size, height: size }} />;
  let imgStyle: CSSProperties | undefined;
  if (src && fit.solid) {
    // scale so the content box covers the disc, centred on it
    const k = 1 / Math.min(fit.w, fit.h);
    imgStyle = {
      width: size * k,
      height: size * k,
      left: size / 2 - (fit.x + fit.w / 2) * size * k,
      top: size / 2 - (fit.y + fit.h / 2) * size * k,
    };
  }
  return (
    <div className={`team-logo shrink-0 ${className}`} style={{ width: size, height: size }}>
      <div className="team-logo-disc">
        {src ? (
          fit.solid ? (
            <img src={src} alt="" className="team-logo-fill" style={imgStyle} draggable={false} />
          ) : (
            <img src={src} alt="" className="team-logo-float" draggable={false} />
          )
        ) : (
          <span className="team-logo-text" style={{ fontSize: size * 0.34 }}>
            {name.slice(0, 3).toUpperCase()}
          </span>
        )}
        {shine ? <span className="fx-shine" aria-hidden="true" /> : null}
      </div>
      <img src={TEAM_AVATAR_FRAME} alt="" className="team-avatar-frame" draggable={false} />
    </div>
  );
}

/** Round photo/logo with a thin rotating neon arc. */
export function RingLogo({ src, size, delay, cover = false, fallback }: { src?: string | undefined; size: number; delay: number; cover?: boolean; fallback?: string | undefined }) {
  return (
    <div className="lb-a lb-pop relative shrink-0" style={{ ...d(delay), width: size, height: size }}>
      <div className="bb-logo-ring" />
      <div className="relative grid h-full w-full place-items-center overflow-hidden rounded-full border border-chrome/40 bg-fw-deep shadow-[0_0_30px_-6px_var(--neon)]">
        {src ? (
          <img src={src} alt="" className={`h-full w-full ${cover ? "object-cover" : "object-contain p-1"}`} />
        ) : (
          <span className="font-ffws font-black italic text-chrome" style={{ fontSize: size * 0.32 }}>
            {(fallback ?? "").slice(0, 3).toUpperCase()}
          </span>
        )}
      </div>
    </div>
  );
}

type Tone = "neon" | "lime" | "chrome" | "dark";
const PILL: Record<Tone, string> = { neon: "cx-pill-neon", lime: "cx-pill-lime", chrome: "cx-pill-chrome", dark: "cx-pill-dark" };

/** Small soft slanted label (FFWS "ELIMS PTS" style). */
export function Tab({ children, tone = "chrome", className = "" }: { children: ReactNode; tone?: Tone | "hl" | "light"; className?: string }) {
  const t: Tone = tone === "hl" ? "lime" : tone === "light" ? "chrome" : tone;
  return (
    <div className={`cx-pill ${PILL[t]} h-[26px] w-full px-2 ${className}`}>
      <span className="font-ffws text-[14px] font-bold uppercase leading-none tracking-wide">{children}</span>
    </div>
  );
}

/** Soft slanted ribbon chip. */
export function Ribbon({ children, delay, tone = "neon" }: { children: ReactNode; delay: number; tone?: "neon" | "light" | "dark" }) {
  const t: Tone = tone === "light" ? "chrome" : tone;
  return (
    <div className="lb-a lb-from-left" style={d(delay)}>
      <div className={`cx-pill ${PILL[t]} h-[44px] px-7`}>
        <span className="font-ffws text-[24px] font-extrabold italic uppercase leading-none">{children}</span>
      </div>
    </div>
  );
}

/** Event logo used in the top-left corner of every scene. */
export function CornerLogo({ delay = 0 }: { delay?: number }) {
  return (
    <div className="lb-a lb-logo-in absolute left-[58px] top-[26px]" style={d(delay)}>
      <SpinLogo size={148} />
    </div>
  );
}

/**
 * Custom AT logo doing a periodic 360° turn on its vertical axis. The back face is a second copy
 * pre-flipped so the lettering never reads mirrored mid-turn.
 */
export function SpinLogo({ size }: { size: number }) {
  return (
    <div className="lb-spin-stage" style={{ width: size, height: size }}>
      <div className="lb-logo-spin">
        <img src={LOGO_URL} alt="Custom AT" className="lb-face" draggable={false} />
        <img src={LOGO_URL} alt="" aria-hidden className="lb-face lb-face-back" draggable={false} />
      </div>
    </div>
  );
}

/** Broadcast header: event logo, spaced tagline, chrome title, ribbon chips, side label. */
export function BoardFrame({
  title,
  ribbons,
  side,
  children,
}: {
  title: string;
  ribbons: { text: string; tone?: "neon" | "light" | "dark" }[];
  side: [string, string];
  children: ReactNode;
}) {
  return (
    <>
      <CornerLogo />

      <div className="lb-a lb-track cx-label absolute left-[240px] top-[38px] flex items-center gap-5 text-[15px]" style={d(0.05)}>
        <span>Custom AT</span>
        <span className="bs-dots" />
        <span>Free Fire</span>
        <span className="text-neon">↘</span>
        <span>2026</span>
      </div>
      <div className="absolute left-[232px] top-[54px] flex flex-col items-start">
        <div className="lb-a lb-drop cx-title whitespace-nowrap" style={{ ...d(0.12), fontSize: title.length > 15 ? 90 : 98 }}>
          {title}
        </div>
        <div className="mt-1 flex gap-3 pl-2">
          {ribbons.map((r, i) => (
            <Ribbon key={r.text} delay={0.32 + i * 0.08} tone={r.tone ?? (i === 0 ? "neon" : "light")}>
              {r.text}
            </Ribbon>
          ))}
        </div>
      </div>

      <div className="lb-a lb-from-right absolute right-[64px] top-[44px] flex items-center gap-6" style={d(0.22)}>
        <div className="h-[92px] w-px bg-gradient-to-b from-transparent via-chrome/40 to-transparent" />
        <div className="text-right">
          <div className="cx-title text-[70px]">{side[0]}</div>
          <div className="mt-1 font-ffws text-[22px] font-bold uppercase italic tracking-[0.18em] text-neon">{side[1]}</div>
        </div>
      </div>

      <div className="lb-a lb-grow absolute left-[800px] right-[64px] top-[206px]" style={d(0.4)}>
        <div className="cx-hairline" />
      </div>

      {children}
    </>
  );
}

/** Tilted champion card (booyah team / leader). */
export function ChampionCard({
  label,
  name,
  logo,
  stats,
  delay,
}: {
  label: string;
  name: string;
  logo?: string | undefined;
  stats: { label: string; value: number | null | undefined; hl?: boolean }[];
  delay: number;
}) {
  return (
    <div className="lb-a cx-card-wrap absolute left-[74px] top-[304px] h-[572px] w-[640px]" style={d(delay)}>
      <div className="cx-card-tilt">
        <div className="cx-card">
          <div className="cx-card-rays" />
          <div className="cx-card-sheen" />
          <div className="absolute inset-x-0 bottom-0 h-[260px] bg-gradient-to-t from-ink/90 to-transparent" />
        </div>

        <div className="absolute inset-x-0 top-[44px] flex justify-center">
          <div className="lb-a lb-pop" style={d(delay + 0.35)}>
            <div className="cx-float">
              <Logo src={logo} name={name} size={250} className="cx-logo-glow" shine />
            </div>
          </div>
        </div>

        <div className="lb-a lb-pop absolute left-[38px] top-[280px]" style={d(delay + 0.5)}>
          <div className="cx-pill cx-pill-lime h-[56px] px-6">
            <span className="font-ffws text-[40px] font-black italic leading-none">
              1<sup className="ml-0.5 text-[0.48em]">ST</sup>
            </span>
          </div>
        </div>

        <div className="lb-a lb-wipe absolute left-[34px] right-[34px] top-[350px]" style={d(delay + 0.55)}>
          <div className="flex h-[78px] items-center gap-4 rounded-[18px] border border-chrome/25 bg-gradient-to-r from-neon-deep/90 via-fw-row/90 to-fw-deep/70 px-6 shadow-[inset_0_1px_0_oklch(1_0_0/0.15),0_14px_30px_-12px_oklch(0_0_0/0.8)]">
            <Logo src={logo} name={name} size={54} />
            <span data-text={name || "—"} className="fx-text-shine truncate font-ffws text-[46px] font-black italic uppercase leading-none text-chrome">{name || "—"}</span>
          </div>
        </div>

        <div className="absolute bottom-[24px] left-[44px] right-[44px] grid grid-cols-3 gap-5">
          {stats.map((s, i) => (
            <div key={s.label} className="lb-a lb-rise flex flex-col items-center" style={d(delay + 0.62 + i * 0.07)}>
              <Tab tone={s.hl ? "lime" : "chrome"}>{s.label}</Tab>
              <span className={`mt-1 font-ffws text-[72px] font-black italic leading-none ${s.hl ? "cx-total-num" : "text-chrome"}`}>
                <Num value={s.value} delay={delay + 0.7 + i * 0.08} />
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="lb-a cx-slam absolute -left-[30px] -top-[104px]" style={d(delay + 0.3)}>
        <div className="relative -rotate-[5deg]">
          <div className="cx-booyah whitespace-nowrap" style={{ fontSize: label.length > 7 ? 100 : 120 }}>
            {label}
          </div>
          <div className="cx-smear left-[30px] top-[44%] w-[260px]" style={d(delay + 0.3)} />
          <div className="cx-smear left-[180px] top-[72%] w-[200px]" style={d(delay + 0.5)} />
        </div>
      </div>
    </div>
  );
}

/** MVP strip under the champion card: photo, player, team, kill / damage / assists. */
export function MvpStrip({
  scope,
  player,
  team,
  kills,
  damage,
  assists,
  photo,
  delay,
}: {
  scope: string;
  player: string;
  team: string;
  kills: string;
  damage: string;
  assists: string;
  photo?: string | null | undefined;
  delay: number;
}) {
  const num = (v: string) => (v === "" ? null : Number(v));
  return (
    <div className="lb-a lb-rise absolute left-[56px] top-[906px] h-[124px] w-[700px]" style={d(delay)}>
      <div className="cx-panel flex h-full items-center gap-4 pl-6 pr-5">
        <div className="absolute left-0 top-[22px] bottom-[22px] w-[4px] rounded-full bg-gradient-neon shadow-[0_0_16px_var(--neon)]" />
        <div className="flex w-[100px] flex-col items-center">
          <span className="cx-title text-[54px]">MVP</span>
          <span className="cx-label -mt-1 text-[11px] tracking-[0.28em] text-neon">{scope}</span>
        </div>
        <RingLogo src={photo ?? undefined} size={82} delay={delay + 0.15} cover fallback={player} />
        <div className="min-w-0 flex-1 pl-1">
          <div className="truncate font-ffws text-[30px] font-black italic uppercase leading-tight text-chrome">{player || "—"}</div>
          <div className="mt-0.5 truncate font-ffws text-[19px] font-semibold uppercase tracking-wider text-neon">{team || "—"}</div>
        </div>
        {[
          ["KILL", kills],
          ["DMG", damage],
          ["HỖ TRỢ", assists],
        ].map(([l, v], i) => (
          <div key={l} className="flex w-[74px] flex-col items-center gap-1">
            <Tab tone={i === 0 ? "lime" : "chrome"}>{l}</Tab>
            <span className="font-ffws text-[34px] font-black italic leading-none text-chrome">
              <Num value={num(v ?? "")} delay={delay + 0.3 + i * 0.08} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const TABLE_LEFT = 790;
export const TABLE_TOP = 262;

/** Column tabs above the table (numeric columns only, like FFWS). */
export function TableHead({ cols, tabs }: { cols: string; tabs: { text: string; hl?: boolean }[] }) {
  return (
    <div className={`lb-a lb-fade grid ${cols} h-[32px] items-end`} style={d(0.35)}>
      <span />
      <span />
      <span className="cx-label pl-4 text-[12px]">Team</span>
      {tabs.map((t) => (
        <div key={t.text} className="px-1.5">
          <Tab tone={t.hl ? "lime" : "chrome"}>{t.text}</Tab>
        </div>
      ))}
    </div>
  );
}

/** One table row: soft rank capsule with ordinal, logo, name, numeric cells. */
export function TableRow({
  rank,
  index,
  cols,
  delay,
  filled,
  logo,
  name,
  extra,
  cells,
}: {
  rank: number;
  index: number;
  cols: string;
  delay: number;
  filled: boolean;
  logo?: string | undefined;
  name: string;
  extra?: ReactNode;
  cells: { value: ReactNode; hl?: boolean }[];
}) {
  const o = ordinal(rank);
  const top = filled && rank <= 3;
  return (
    <div className={`lb-a cx-row-in h-[48px] ${filled ? "" : "opacity-35"}`} style={{ ...d(delay), "--i": String(index) } as Vars}>
      <div className={`cx-row grid ${cols} items-center ${top ? "cx-row-top" : ""}`}>
        <div className="flex h-full items-center justify-center pl-2">
          <div className={`cx-rank flex h-[36px] w-[84px] items-center justify-center ${top ? "cx-rank-top" : "text-chrome"}`}>
            <span className="font-ffws text-[26px] font-black italic leading-none">
              {o.n}
              <sup className="ml-0.5 text-[13px]">{o.s}</sup>
            </span>
          </div>
        </div>
        <div className="flex justify-center">{filled ? <Logo src={logo} name={name} size={38} /> : null}</div>
        <div className="flex min-w-0 items-center gap-3 pl-4">
          <span className="truncate font-ffws text-[25px] font-bold uppercase leading-none text-foreground">{name}</span>
          {extra}
        </div>
        {cells.map((c, i) => (
          <span
            key={i}
            className={`flex h-full items-center justify-center font-ffws leading-none ${
              c.hl ? "cx-total-cell text-[31px] font-black italic" : "cx-sep text-[26px] font-semibold text-chrome"
            }`}
          >
            {c.hl ? <span className="cx-total-num">{c.value}</span> : c.value}
          </span>
        ))}
      </div>
    </div>
  );
}
