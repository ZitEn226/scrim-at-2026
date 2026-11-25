import { useEffect, useState } from "react";

import { listPublicPromosFn } from "@/lib/promo/promo.functions";
import type { Promo } from "@/lib/promo/promo";

/** Switched-on promotions that have a poster, refreshed every 10 minutes (OBS keeps the page open for hours). */
export function useWaitPosters(enabled = true): Promo[] {
  const [posters, setPosters] = useState<Promo[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = () =>
      listPublicPromosFn()
        .then((list) => {
          if (!live) return;
          const withPoster = list.filter((p) => p.poster);
          // warm the images so a slide never opens on an empty frame
          withPoster.forEach((p) => {
            const img = new Image();
            img.src = p.poster!;
          });
          setPosters(withPoster);
        })
        .catch(() => {});
    void load();
    const t = setInterval(load, 10 * 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [enabled]);
  return posters;
}
