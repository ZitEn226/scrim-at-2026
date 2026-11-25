/** Fits an uploaded image inside a transparent square thumbnail (small enough for the OBS payload). */
export async function containLogo(file: File, size = 128): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Vui lòng chọn một file ảnh.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    if (!g) throw new Error("Không thể xử lý ảnh này.");
    const s = Math.min(size / image.width, size / image.height);
    const w = image.width * s;
    const h = image.height * s;
    g.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
    const webp = c.toDataURL("image/webp", 0.88);
    return webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Square-cropped photo (cover) for the MVP circle. */
export async function coverPhoto(file: File, size = 320): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Vui lòng chọn một file ảnh.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    if (!g) throw new Error("Không thể xử lý ảnh này.");
    const s = Math.max(size / image.width, size / image.height);
    const w = image.width * s;
    const h = image.height * s;
    g.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
    const webp = c.toDataURL("image/webp", 0.85);
    return webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Player cut-out for the MVP showcase: keeps transparency (PNG with removed background
 * looks best), fits inside maxW×maxH and lowers quality until it fits the OBS payload.
 */
export async function cutoutPhoto(file: File, maxW = 600, maxH = 860, maxChars = 400_000): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Vui lòng chọn một file ảnh.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const s = Math.min(1, maxW / image.width, maxH / image.height);
    const c = document.createElement("canvas");
    c.width = Math.round(image.width * s);
    c.height = Math.round(image.height * s);
    const g = c.getContext("2d");
    if (!g) throw new Error("Không thể xử lý ảnh này.");
    g.drawImage(image, 0, 0, c.width, c.height);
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

/** Sharp copy of a team logo (fits 1000×1000, transparency kept) for the admin's room-logo ZIP. */
export async function hdLogo(file: File, size = 1000, maxChars = 1_800_000): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Vui lòng chọn một file ảnh.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const s = Math.min(1, size / image.width, size / image.height);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(image.width * s));
    c.height = Math.max(1, Math.round(image.height * s));
    const g = c.getContext("2d");
    if (!g) throw new Error("Không thể xử lý ảnh này.");
    g.imageSmoothingQuality = "high";
    g.drawImage(image, 0, 0, c.width, c.height);
    for (const q of [0.92, 0.85, 0.75, 0.6]) {
      const webp = c.toDataURL("image/webp", q);
      if (!webp.startsWith("data:image/webp")) break;
      if (webp.length <= maxChars) return webp;
    }
    const png = c.toDataURL("image/png");
    if (png.length <= maxChars) return png;
    throw new Error("Logo quá lớn, hãy dùng ảnh nhỏ hơn.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
