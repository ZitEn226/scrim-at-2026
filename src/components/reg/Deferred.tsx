import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Renders its children only once the spot scrolls near the screen, after the page is interactive.
 * Keeps the first load of the public team pages to the form itself, so weak phones open them fast.
 */
export function WhenVisible({ children, minHeight = 120 }: { children: ReactNode; minHeight?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || show) return;
    if (typeof IntersectionObserver === "undefined") { setShow(true); return; }
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setShow(true); io.disconnect(); } }, { rootMargin: "300px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [show]);
  return <div ref={ref} style={show ? undefined : { minHeight }}>{show && <Suspense fallback={null}>{children}</Suspense>}</div>;
}

/** Promotions and weekly honours load as separate small files, only when they come into view. */
export const LazyPromoCarousel = lazy(() => import("./PromoCarousel").then((m) => ({ default: m.PromoCarousel })));
export const LazyWeeklyHonors = lazy(() => import("@/components/honors/WeeklyHonors").then((m) => ({ default: m.WeeklyHonors })));
