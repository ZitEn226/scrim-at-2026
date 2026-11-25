/** How the team placed their logo inside the round frame: zoom (1 = whole logo fits the square) and offset in frame units (-1..1 = one frame width). */
export type LogoCrop = { zoom: number; x: number; y: number };

export const LOGO_ZOOM_MIN = 0.3;
export const LOGO_ZOOM_MAX = 5;

export const clampZoom = (z: number) => Math.min(LOGO_ZOOM_MAX, Math.max(LOGO_ZOOM_MIN, z));

/** Where the image lands on a size×size square for a given crop. */
export function logoDrawRect(w: number, h: number, size: number, crop: LogoCrop) {
  const s = (size / Math.max(w, h)) * crop.zoom;
  const dw = w * s;
  const dh = h * s;
  return { dx: (size - dw) / 2 + crop.x * size, dy: (size - dh) / 2 + crop.y * size, dw, dh };
}

/** Zoom that keeps every corner of the logo inside the circle. */
export const zoomInsideCircle = (w: number, h: number) => Math.max(w, h) / Math.hypot(w, h);
/** Zoom that fills the whole circle with no empty edge. */
export const zoomFillCircle = (w: number, h: number) => Math.max(w, h) / Math.min(w, h);

/** Draws the cropped logo on a transparent square and encodes it under maxChars. */
export function renderLogo(image: CanvasImageSource & { width: number; height: number }, crop: LogoCrop, size: number, maxChars = Infinity): string {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (!g) throw new Error("Không thể xử lý ảnh này.");
  g.imageSmoothingQuality = "high";
  const r = logoDrawRect(image.width, image.height, size, crop);
  g.drawImage(image, r.dx, r.dy, r.dw, r.dh);
  for (const q of [0.92, 0.85, 0.75, 0.6]) {
    const webp = c.toDataURL("image/webp", q);
    if (!webp.startsWith("data:image/webp")) break;
    if (webp.length <= maxChars) return webp;
  }
  const png = c.toDataURL("image/png");
  if (png.length <= maxChars) return png;
  throw new Error("Logo quá lớn, hãy dùng ảnh nhỏ hơn.");
}
