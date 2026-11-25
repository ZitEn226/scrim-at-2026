import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ExternalLink, Trophy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PROMO_KINDS, type Promo } from "@/lib/promo/promo";
import { listPublicPromosFn } from "@/lib/promo/promo.functions";

const SLIDE_MS = 6000;

/** Auto-advancing poster slideshow of the tournaments / events / offers the admin published. */
export function PromoCarousel() {
  const promos = useQuery({ queryKey: ["public-promos"], queryFn: () => listPublicPromosFn(), staleTime: 60_000 });
  const list = promos.data ?? [];
  if (!list.length) return null;
  return <PromoSlides list={list} />;
}

function PromoSlides({ list }: { list: Promo[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = list.length;
  const go = (step: number) => setI((v) => (v + step + n) % n);
  useEffect(() => {
    if (paused || n < 2) return;
    const t = setTimeout(() => setI((v) => (v + 1) % n), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, paused, n]);
  const p = list[Math.min(i, n - 1)]!;

  return (
    <section className="rg-panel p-5 sm:p-7" aria-roledescription="carousel" aria-label="Giải đấu, sự kiện và ưu đãi" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <span className="rg-tag"><Trophy className="size-4" /> Giải đấu · Sự kiện · Ưu đãi</span>
        {n > 1 && (
          <div className="flex items-center gap-2">
            <Button variant="ghostNeon" size="icon" aria-label="Poster trước" onClick={() => go(-1)}><ChevronLeft /></Button>
            <Button variant="ghostNeon" size="icon" aria-label="Poster tiếp theo" onClick={() => go(1)}><ChevronRight /></Button>
          </div>
        )}
      </div>
      <div className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div key={`poster-${p.id}`} className="rg-promo-frame">
          {p.poster ? <img src={p.poster} alt={`Poster ${p.title}`} /> : <div className="grid h-full place-items-center"><Trophy className="size-20 text-primary" /></div>}
          <div className="rg-promo-shade" />
          <span className="ms-mono absolute bottom-3 left-3 text-sm text-foreground">{String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</span>
          <div className="rg-promo-wipe" />
        </div>
        <div key={`info-${p.id}`} className="rg-promo-in flex min-w-0 flex-col">
          <span className="rg-kicker">{PROMO_KINDS[p.kind]}</span>
          <h2 className="ms-xt mt-2 break-words text-3xl leading-[0.95] sm:text-4xl">{p.title}</h2>
          <div className="my-4 h-px w-full bg-gradient-to-r from-primary via-primary/30 to-transparent" />
          {p.info && <p className="whitespace-pre-line break-words text-base leading-relaxed text-foreground/90">{p.info}</p>}
          <div className="mt-auto pt-6">
            {p.formUrl && (
              <Button variant="neon" size="lg" className="rg-sweep h-14 w-full text-lg" asChild>
                <a href={p.formUrl} target="_blank" rel="noopener noreferrer"><ExternalLink /> Đăng ký tham gia</a>
              </Button>
            )}
          </div>
        </div>
      </div>
      {n > 1 && (
        <div className="mt-6 space-y-3">
          <div className="h-[3px] w-full bg-foreground/10">{!paused && <div key={`bar-${i}`} className="rg-progress" style={{ ["--rg-slide" as string]: `${SLIDE_MS}ms` }} />}</div>
          <div className="flex flex-wrap justify-center gap-2">
            {list.map((x, k) => (
              <button key={x.id} type="button" aria-label={`Xem ${x.title}`} aria-current={k === i} className={`rg-dot ${k === i ? "rg-dot-on" : ""}`} onClick={() => setI(k)} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
