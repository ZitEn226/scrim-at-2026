import type { Box } from "./scoreboard-types";

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Không đọc được tệp"));
    r.readAsDataURL(file);
  });
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("Ảnh không hợp lệ"));
    im.src = src;
  });
}

/** Downscale an image (data URL) so its longest side is ≤ maxSide, as JPEG. */
export async function downscaleDataUrl(src: string, maxSide = 1800, quality = 0.9) {
  const im = await load(src);
  const s = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(im.naturalWidth * s);
  c.height = Math.round(im.naturalHeight * s);
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", quality);
}

/** Make a square, centered, small logo from any uploaded picture. */
export async function squareLogo(src: string, size = 256) {
  const im = await load(src);
  const side = Math.min(im.naturalWidth, im.naturalHeight);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  g.drawImage(
    im,
    (im.naturalWidth - side) / 2,
    (im.naturalHeight - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  );
  return c.toDataURL("image/png");
}

/**
 * Crop a region (fractions) out of the source image. Returns null when the
 * region looks like an empty placeholder (almost uniform colour).
 */
function squareRegion(src: HTMLImageElement, box: NonNullable<Box>, inset: number) {
  const W = src.naturalWidth;
  const H = src.naturalHeight;
  let x = (box.x + box.w * inset) * W;
  let y = (box.y + box.h * inset) * H;
  const w = box.w * (1 - inset * 2) * W;
  const h = box.h * (1 - inset * 2) * H;
  const side = Math.min(w, h);
  x += (w - side) / 2;
  y += (h - side) / 2;
  if (side < 4 || x < 0 || y < 0 || x + side > W || y + side > H) return null;
  return { x, y, side };
}

export async function cropBox(src: HTMLImageElement, box: Box, size = 192): Promise<string | null> {
  if (!box) return null;
  // Emptiness is judged on the inner area (frame borders excluded),
  // the output keeps a small inset so the logo is not cut.
  const inner = squareRegion(src, box, 0.18);
  const outer = squareRegion(src, box, 0.06);
  if (!inner || !outer) return null;

  const t = document.createElement("canvas");
  t.width = 64;
  t.height = 64;
  const tg = t.getContext("2d", { willReadFrequently: true })!;
  tg.drawImage(src, inner.x, inner.y, inner.side, inner.side, 0, 0, 64, 64);
  const d = tg.getImageData(0, 0, 64, 64).data;
  let sum = 0;
  let sum2 = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
    sum += l;
    sum2 += l * l;
    n++;
  }
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  if (std < 20) return null;

  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, outer.x, outer.y, outer.side, outer.side, 0, 0, size, size);
  return c.toDataURL("image/png");
}

export { load as loadPlainImage };
