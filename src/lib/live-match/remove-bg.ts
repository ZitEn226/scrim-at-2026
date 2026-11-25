/**
 * Removes the background of a player photo right in the browser (no upload). The remover and its
 * model are loaded on first use only, so the editor stays light until someone needs it.
 */
type RemoverConfig = NonNullable<Parameters<typeof import("@imgly/background-removal").removeBackground>[1]>;

/** WebGPU when the browser has it (several times faster), otherwise the CPU. */
const hasGpu = () => typeof navigator !== "undefined" && "gpu" in navigator;
/** GPU runs the fp16 model; on a CPU the small 8-bit model is about half the download and much faster. */
const config = (gpu = hasGpu()): RemoverConfig => ({ model: gpu ? "isnet_fp16" : "isnet_quint8", device: gpu ? "gpu" : "cpu", output: { format: "image/png" } });

let warm: Promise<void> | null = null;
/**
 * Downloads the background remover and its model ahead of time (call when a page with photo
 * uploads opens), so the first photo is cut out in a few seconds instead of waiting for the download.
 */
export function preloadPhotoRemover() {
  if (warm || typeof window === "undefined") return warm;
  warm = import("@imgly/background-removal")
    .then(({ preload }) => preload(config()))
    .catch(() => {
      warm = null;
    });
  return warm;
}

export async function removePhotoBackground(src: string, maxW = 600, maxH = 860, maxChars = 400_000): Promise<string> {
  const { removeBackground } = await import("@imgly/background-removal");
  let blob: Blob;
  try {
    blob = await removeBackground(src, config());
  } catch (e) {
    // some GPUs fail to start the model: fall back to the CPU once
    if (!hasGpu()) throw e;
    blob = await removeBackground(src, config(false));
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // trim the empty margin around the player so they stand at full height in the scene
    const probe = document.createElement("canvas");
    probe.width = img.width;
    probe.height = img.height;
    const pg = probe.getContext("2d", { willReadFrequently: true });
    if (!pg) throw new Error("Không thể xử lý ảnh này.");
    pg.drawImage(img, 0, 0);
    const a = pg.getImageData(0, 0, img.width, img.height).data;
    let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++)
        if (a[(y * img.width + x) * 4 + 3]! > 20) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 < 0) throw new Error("Không tìm thấy người trong ảnh.");
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const s = Math.min(1, maxW / w, maxH / h);
    const c = document.createElement("canvas");
    c.width = Math.round(w * s);
    c.height = Math.round(h * s);
    const g = c.getContext("2d");
    if (!g) throw new Error("Không thể xử lý ảnh này.");
    g.drawImage(probe, x0, y0, w, h, 0, 0, c.width, c.height);
    for (const q of [0.9, 0.8, 0.7, 0.6, 0.5]) {
      const webp = c.toDataURL("image/webp", q);
      if (!webp.startsWith("data:image/webp")) break;
      if (webp.length <= maxChars) return webp;
    }
    const png = c.toDataURL("image/png");
    if (png.length <= maxChars) return png;
    throw new Error("Ảnh quá lớn, hãy dùng ảnh nhỏ hơn.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
