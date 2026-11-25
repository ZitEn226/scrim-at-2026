import type { ReactNode } from "react";

import bgLite from "@/assets/reg/bg-lite.webp";
import logoLite from "@/assets/reg/logo-224.webp";

import { MARQUEE_TOP, marqueeWith } from "@/lib/slogan";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";

export { MARQUEE_TOP };

function Marquee({ position }: { position: "top" | "bottom" }) {
  // Slanted with skewX instead of italic so phones never download the italic font files.
  // Enough copies to cover wide screens, duplicated once for a seamless CSS-only loop (no JS, no images).
  const lines = marqueeWith(useSlotCodes());
  const run = [...lines, ...lines];
  const items = [...run, ...run];
  return (
    <div className={`rg-marquee rg-marquee-${position}`} role="marquee" aria-label={lines.join(" · ")}>
      <div className="rg-track" aria-hidden="true">
        {items.map((text, i) => (
          <span key={i} className={`rg-item ${i % 2 ? "rg-item-alt" : ""}`}>
            {text}
            <span className="rg-diamond" />
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Public team pages (registration link, team edit link, team login). Built to open instantly on any
 * phone: one small static background picture, a small logo, CSS-only banners, no canvas / video /
 * filters / 3D, and nothing that animates except the two banners.
 */
export function RegShell({ kicker, title, accent, children }: { kicker: string; title: string; accent?: string; children: ReactNode }) {
  return (
    <div className="rg-page">
      <div className="rg-stage" aria-hidden="true" style={{ backgroundImage: `url(${bgLite})` }} />
      <Marquee position="top" />
      <div className="rg-content mx-auto max-w-6xl px-4 pb-10 pt-6 sm:px-6 sm:pt-8">
        <header className="mb-6 flex flex-col items-center gap-3 text-center sm:mb-8 sm:flex-row sm:items-end sm:gap-4 sm:text-left">
          <img src={logoLite} alt="Custom AT" width={96} height={93} className="size-20 shrink-0 object-contain sm:size-24" fetchPriority="high" />
          <div className="min-w-0 flex-1">
            <div className="rg-kicker">{kicker}</div>
            <h1 className="mt-4 flex flex-wrap items-end justify-center gap-x-[0.28em] gap-y-[0.3em] [word-spacing:0.14em] sm:mt-6 sm:justify-start" style={{ fontSize: "clamp(34px, 9vw, 80px)" }}>
              <span className="ig-thorn ig-thorn-bone" style={{ fontSize: "1em" }}><span className="ig-thorn-text">{title}</span></span>
              {accent && <span className="ig-thorn ig-thorn-red" style={{ fontSize: "1em" }}><span className="ig-thorn-text">{accent}</span></span>}
            </h1>
          </div>
        </header>
        {children}
      </div>
      <Marquee position="bottom" />
    </div>
  );
}
