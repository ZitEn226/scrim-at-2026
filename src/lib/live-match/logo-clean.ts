/**
 * Automatic logo clean-up for team sign-up: removes a flat background (the colour around the
 * edges, flood-filled from the border so colours inside the logo are kept), finds the logo's
 * visible pixels, and fits it into the round frame. Pure pixel maths here; the canvas wrapper
 * is `cleanLogoImage` below. Lightweight on purpose: no model download on weak phones.
 */
export type Rgb = [number, number, number];

const dist = (d: ArrayLike<number>, i: number, c: Rgb) => Math.max(Math.abs(d[i]! - c[0]), Math.abs(d[i + 1]! - c[1]), Math.abs(d[i + 2]! - c[2]));

/** The flat background colour around the edges, or null when the edge is see-through or busy (a photo). */
export function edgeBackground(d: ArrayLike<number>, w: number, h: number, tol = 34): Rgb | null {
  const idx: number[] = [];
  const step = Math.max(1, Math.floor((w + h) / 400));
  for (let x = 0; x < w; x += step) idx.push(x * 4, ((h - 1) * w + x) * 4);
  for (let y = 0; y < h; y += step) idx.push(y * w * 4, (y * w + w - 1) * 4);
  const opaque = idx.filter((i) => d[i + 3]! > 200);
  if (opaque.length < idx.length * 0.7) return null;
  const med = (k: number) => { const v = opaque.map((i) => d[i + k]!).sort((a, b) => a - b); return v[v.length >> 1]!; };
  const bg: Rgb = [med(0), med(1), med(2)];
  const close = opaque.filter((i) => dist(d, i, bg) <= tol).length;
  return close >= opaque.length * 0.8 ? bg : null;
}

/** Copy of the pixels with the border-connected background made transparent (soft anti-aliased edge). */
export function removeFlatBackground(src: ArrayLike<number>, w: number, h: number, bg: Rgb, tol = 34): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(src.length));
  out.set(src);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (p: number) => { if (!seen[p] && dist(src, p * 4, bg) <= tol * 1.6) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop()!;
    const e = dist(src, p * 4, bg);
    // fully clear inside the tolerance, fade the anti-aliased rim between tol and 1.6 tol
    const keep = e <= tol ? 0 : (e - tol) / (tol * 0.6);
    out[p * 4 + 3] = Math.round(out[p * 4 + 3]! * Math.min(1, keep));
    if (e > tol) continue; // rim pixels do not spread the fill into the logo
    const x = p % w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < w * (h - 1)) push(p + w);
  }
  return out;
}

/** Bounding box and centre of the pixels that are actually visible, or null for an empty image. */
export function visibleBox(d: ArrayLike<number>, w: number, h: number, alpha = 24) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3]! > alpha) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  return { x0, y0, x1, y1, cx: (x0 + x1 + 1) / 2, cy: (y0 + y1 + 1) / 2 };
}

/** Distance from (cx, cy) to the farthest visible pixel corner: the logo's "radius". */
export function visibleRadius(d: ArrayLike<number>, w: number, h: number, cx: number, cy: number, alpha = 24) {
  let r = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3]! > alpha) {
        const dx = Math.max(Math.abs(x - cx), Math.abs(x + 1 - cx));
        const dy = Math.max(Math.abs(y - cy), Math.abs(y + 1 - cy));
        r = Math.max(r, dx * dx + dy * dy);
      }
  return Math.sqrt(r);
}

/** Average colour of the logo's saturated pixels (its brand colour), grey when it has none. */
export function accentColor(d: ArrayLike<number>): Rgb {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) {
    if (d[i + 3]! < 200) continue;
    const mx = Math.max(d[i]!, d[i + 1]!, d[i + 2]!), mn = Math.min(d[i]!, d[i + 1]!, d[i + 2]!);
    if (mx - mn < 50) continue;
    r += d[i]!; g += d[i + 1]!; b += d[i + 2]!; n++;
  }
  return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [140, 140, 150];
}

/** Share of the logo circle the logo fills after auto-fit (rest is the new background). */
export const LOGO_FILL = 0.84;

export interface CleanedLogo {
  /** square PNG data URL: new background + the logo centred and fitted */
  src: string;
  /** true when a flat background was found and removed */
  removed: boolean;
}

/**
 * Browser only: removes the logo's flat background, puts a dark backdrop in the logo's own colour
 * behind it and fits it into a square so the round frame shows the whole logo. Photo-like logos
 * (busy edges) keep their picture and are just centred to fill the frame.
 */
export async function cleanLogoImage(img: HTMLImageElement, out = 720): Promise<CleanedLogo> {
  const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const work = document.createElement("canvas");
  work.width = w; work.height = h;
  const wg = work.getContext("2d", { willReadFrequently: true });
  if (!wg) throw new Error("Không thể xử lý ảnh này.");
  wg.drawImage(img, 0, 0, w, h);
  const raw = wg.getImageData(0, 0, w, h);
  const bg = edgeBackground(raw.data, w, h);
  const transparentEdge = !bg && visibleBox(raw.data, w, h) && raw.data[3]! < 40;
  const pixels = bg ? removeFlatBackground(raw.data, w, h, bg) : raw.data;
  const cut = !!bg || !!transparentEdge;
  const c = document.createElement("canvas");
  c.width = out; c.height = out;
  const g = c.getContext("2d");
  if (!g) throw new Error("Không thể xử lý ảnh này.");
  g.imageSmoothingQuality = "high";
  if (!cut) {
    // photo-like logo: cover the square, centred
    const s = out / Math.min(w, h);
    g.drawImage(work, (out - w * s) / 2, (out - h * s) / 2, w * s, h * s);
    return { src: c.toDataURL("image/png"), removed: false };
  }
  wg.putImageData(new ImageData(pixels, w, h), 0, 0);
  const box = visibleBox(pixels, w, h);
  if (!box) throw new Error("Không tìm thấy logo trong ảnh.");
  const radius = Math.max(1, visibleRadius(pixels, w, h, box.cx, box.cy));
  const [r, gg, b] = accentColor(pixels);
  const dark = (k: number) => `rgb(${Math.round(r * k)}, ${Math.round(gg * k)}, ${Math.round(b * k)})`;
  const back = g.createRadialGradient(out / 2, out / 2, out * 0.05, out / 2, out / 2, out * 0.72);
  back.addColorStop(0, dark(0.55));
  back.addColorStop(0.55, dark(0.22));
  back.addColorStop(1, "rgb(10, 10, 14)");
  g.fillStyle = back;
  g.fillRect(0, 0, out, out);
  // thin bright ring behind the logo so it lifts off the backdrop
  g.strokeStyle = `rgba(${r}, ${gg}, ${b}, 0.45)`;
  g.lineWidth = out * 0.012;
  g.beginPath();
  g.arc(out / 2, out / 2, out * 0.47, 0, Math.PI * 2);
  g.stroke();
  const s = ((out / 2) * LOGO_FILL) / radius;
  g.shadowColor = "rgba(0, 0, 0, 0.55)";
  g.shadowBlur = out * 0.03;
  g.drawImage(work, out / 2 - box.cx * s, out / 2 - box.cy * s, w * s, h * s);
  return { src: c.toDataURL("image/png"), removed: !!bg };
}
