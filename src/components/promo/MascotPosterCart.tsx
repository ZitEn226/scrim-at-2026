import push from "@/assets/mascot/push.webp";
import type { Promo } from "@/lib/promo/promo";

/**
 * Bottom-left corner: the Custom AT mascot pushes a small board that shows every event poster
 * as a mini collage. Purely decorative; posters without art show their title.
 */
export function MascotPosterCart({ promos }: { promos: Promo[] }) {
  const items = promos.filter((p) => p.active).slice(0, 6);
  if (!items.length) return null;
  const cols = items.length === 1 ? 1 : items.length <= 4 ? 2 : 3;
  return (
    <div className="mpc pointer-events-none fixed bottom-3 left-3 z-40 hidden md:block" aria-hidden="true">
      <div className="mpc-roll flex items-end">
        <div className="mpc-board">
          <div className="mpc-head">SỰ KIỆN CUSTOM AT</div>
          <div className="mpc-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {items.map((p) => (
              <div key={p.id} className="mpc-cell">
                {p.poster ? <img src={p.poster} alt="" loading="lazy" /> : <span>{p.title}</span>}
              </div>
            ))}
          </div>
          <div className="mpc-wheels"><i /><i /></div>
        </div>
        <img src={push} alt="" className="mpc-mascot" />
      </div>
    </div>
  );
}
