/**
 * Browser only: turns the /td board SVG into a PNG the same way the bot does — fonts and every
 * linked image are inlined first, because an SVG drawn into a canvas cannot load anything itself.
 * In-picture references ("#bym", the BOOYAH! mark) stay as they are.
 */
import { TDB_FONTS as FACES } from "./td-board";

async function dataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ok(null); r.readAsDataURL(blob); });
  } catch { return null; }
}

const unescape = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export async function svgToPng(svg: string, width: number, height: number): Promise<string> {
  let out = svg;
  const hrefs = [...new Set([...svg.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!).filter((h) => !h.startsWith("data:") && !h.startsWith("#")))];
  for (const h of hrefs) {
    const d = await dataUrl(unescape(h));
    out = out.split(`href="${h}"`).join(d ? `href="${d}"` : `href=""`);
  }
  const faces = await Promise.all(FACES.map(async ([family, url]) => `@font-face{font-family:"${family}";src:url(${await dataUrl(url)}) format("truetype");}`));
  out = out.replace("<defs>", `<defs><style>${faces.join("")}</style>`);
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([out], { type: "image/svg+xml" }));
  await img.decode();
  await new Promise((r) => setTimeout(r, 150));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
  URL.revokeObjectURL(img.src);
  return canvas.toDataURL("image/png");
}
