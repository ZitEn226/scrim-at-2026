import frameAsset from "@/assets/live/room-logo-frame-ring.png.asset.json";
import logoAsset from "@/assets/live/custom-at-logo.png.asset.json";
import { ROOM_AVATARS, type RoomRow } from "./room-table";

/** How the exported room logo is framed: the Custom AT ring frame, or the logo alone. */
export type LogoFrame = "custom" | "plain";
export const ROOM_LOGO_SIZE = 1000;

/**
 * Ring frame geometry (1000×1000, measured on the frame art): the chrome/red ring is a slightly wide
 * ellipse. The art's centre is see-through; a dark plate sits under it, the team logo on the plate.
 */
export const FRAME_RING = { cx: 500.9, cy: 501.4, rx: 463.3, ry: 436.5 } as const;
/** The logo is clipped to this ellipse, just inside the ring's inner edge. */
export const FRAME_HOLE = { cx: FRAME_RING.cx, cy: FRAME_RING.cy, rx: FRAME_RING.rx * 0.985, ry: FRAME_RING.ry * 0.985 } as const;
/** Every visible pixel of a transparent logo stays inside this ellipse, clear of the ring's glow. */
export const FRAME_WINDOW = { cx: FRAME_RING.cx, cy: FRAME_RING.cy, rx: FRAME_RING.rx * 0.94, ry: FRAME_RING.ry * 0.94 } as const;

/** File name Free Fire reads for a seat: the avatar's HEADPICS code. */
export function roomLogoFileName(seat: number) {
  const a = ROOM_AVATARS[seat - 1];
  return a ? `${a.code}.png` : null;
}

/** Seats that get a file: only seats 01–15 with a logo. */
export function roomLogoEntries<T extends { id: string }>(rows: RoomRow[], logos: Map<string, T>) {
  return rows.flatMap((r) => {
    const name = roomLogoFileName(r.no);
    const logo = logos.get(r.id);
    return name && logo ? [{ row: r, name, logo }] : [];
  });
}

const images = new Map<string, Promise<HTMLImageElement>>();
function load(src: string) {
  let p = images.get(src);
  if (!p) {
    p = (async () => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    })();
    p.catch(() => images.delete(src));
    images.set(src, p);
  }
  return p;
}

export type LogoBox = { x: number; y: number; w: number; h: number; solid: boolean; reach: number };

/**
 * Visible content of the logo: its box (so transparent padding does not shrink it), whether it still
 * has a solid background, and its reach — the farthest visible pixel from the box centre in the
 * window's ellipse metric (vertical offsets stretched by rx/ry), in source pixels.
 */
function contentBox(img: HTMLImageElement): LogoBox {
  const n = 128;
  const c = document.createElement("canvas");
  c.width = n;
  c.height = n;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, n, n);
  const a = g.getImageData(0, 0, n, n).data;
  const on = (x: number, y: number) => a[(y * n + x) * 4 + 3]! > 24;
  let x0 = n, y0 = n, x1 = -1, y1 = -1, edge = 0, opaqueEdge = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const alpha = a[(y * n + x) * 4 + 3]!;
      if (alpha > 24) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      if (x === 0 || y === 0 || x === n - 1 || y === n - 1) { edge++; if (alpha > 240) opaqueEdge++; }
    }
  // a logo whose border is (almost) all opaque still has its background: it fills the ring instead
  const solid = opaqueEdge / edge > 0.9;
  const sx = img.width / n, sy = img.height / n;
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = n - 1; y1 = n - 1; }
  const box = { x: x0 * sx, y: y0 * sy, w: (x1 - x0 + 1) * sx, h: (y1 - y0 + 1) * sy };
  const mx = box.x + box.w / 2, my = box.y + box.h / 2;
  const k = FRAME_WINDOW.rx / FRAME_WINDOW.ry;
  let reach = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (!on(x, y)) continue;
      // farthest corner of this sample cell
      const u = Math.max(Math.abs(x * sx - mx), Math.abs((x + 1) * sx - mx));
      const v = Math.max(Math.abs(y * sy - my), Math.abs((y + 1) * sy - my)) * k;
      reach = Math.max(reach, Math.hypot(u, v));
    }
  return { ...box, solid, reach: reach || Math.hypot(box.w / 2, (box.h / 2) * k) };
}

/**
 * Where the logo goes: a transparent logo is centred and scaled until its farthest visible pixel
 * touches the window ellipse (round logos fill the ring, square ones sit inscribed); a logo with a
 * solid background covers the whole hole and is clipped to it.
 */
export function logoPlacement(img: { width: number; height: number }, box: LogoBox) {
  const { cx, cy } = FRAME_WINDOW;
  if (box.solid) {
    const { rx, ry } = FRAME_HOLE;
    const s = Math.max((2 * rx) / img.width, (2 * ry) / img.height);
    return { sx: 0, sy: 0, sw: img.width, sh: img.height, dx: cx - (img.width * s) / 2, dy: cy - (img.height * s) / 2, dw: img.width * s, dh: img.height * s };
  }
  const s = FRAME_WINDOW.rx / box.reach;
  return { sx: box.x, sy: box.y, sw: box.w, sh: box.h, dx: cx - (box.w * s) / 2, dy: cy - (box.h * s) / 2, dw: box.w * s, dh: box.h * s };
}

function ellipse(g: CanvasRenderingContext2D, e: { cx: number; cy: number; rx: number; ry: number }, k = 1) {
  g.beginPath();
  g.ellipse(e.cx, e.cy, e.rx * k, e.ry * k, 0, 0, Math.PI * 2);
}

/** 1000×1000 PNG canvas: the logo inside the Custom AT ring frame, or the logo alone on transparency. */
async function drawRoomLogo(src: string, frame: LogoFrame) {
  const img = await load(src);
  const c = document.createElement("canvas");
  c.width = ROOM_LOGO_SIZE;
  c.height = ROOM_LOGO_SIZE;
  const g = c.getContext("2d", { alpha: true });
  if (!g) throw new Error("Không thể vẽ logo.");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  if (frame === "custom") {
    const art = await load(frameAsset.url);
    // dark plate under the see-through centre (and under the ring's soft inner glow)
    const { cx, cy, rx } = FRAME_RING;
    const plate = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
    plate.addColorStop(0, "#1c1b1f");
    plate.addColorStop(0.75, "#121114");
    plate.addColorStop(1, "#08080a");
    g.fillStyle = plate;
    ellipse(g, FRAME_RING, 1.08);
    g.fill();
    // team logo, clipped to the hole
    const p = logoPlacement(img, contentBox(img));
    g.save();
    ellipse(g, FRAME_HOLE);
    g.clip();
    g.drawImage(img, p.sx, p.sy, p.sw, p.sh, p.dx, p.dy, p.dw, p.dh);
    g.restore();
    // ring frame on top
    g.drawImage(art, 0, 0, ROOM_LOGO_SIZE, ROOM_LOGO_SIZE);
  } else {
    const s = Math.min(ROOM_LOGO_SIZE / img.width, ROOM_LOGO_SIZE / img.height);
    g.drawImage(img, (ROOM_LOGO_SIZE - img.width * s) / 2, (ROOM_LOGO_SIZE - img.height * s) / 2, img.width * s, img.height * s);
  }
  return c;
}

/** 1000×1000 PNG: the logo in the Custom AT ring frame, or the logo alone on transparency. */
export async function renderRoomLogo(src: string, frame: LogoFrame): Promise<Uint8Array> {
  const c = await drawRoomLogo(src, frame);
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Không xuất được PNG."))), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

/** Small preview of the frame (with the Custom AT logo as the sample team logo) for the admin panel. */
export async function roomFramePreview(size = 256): Promise<string> {
  const c = await drawRoomLogo(logoAsset.url, "custom");
  const t = document.createElement("canvas");
  t.width = size;
  t.height = size;
  const g = t.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(c, 0, 0, size, size);
  return t.toDataURL("image/png");
}
