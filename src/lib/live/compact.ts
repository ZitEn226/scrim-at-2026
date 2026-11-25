import type { ScoreboardData } from "@/lib/scoreboard-types";

import type { LiveData } from "./schema";

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("image"));
    im.src = src;
  });
}

async function shrink(src: string, size: number) {
  const im = await load(src);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  const s = Math.max(size / im.naturalWidth, size / im.naturalHeight);
  const w = im.naturalWidth * s;
  const h = im.naturalHeight * s;
  g.drawImage(im, (size - w) / 2, (size - h) / 2, w, h);
  const webp = c.toDataURL("image/webp", 0.85);
  return webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/png");
}

/** Downsizes logos/avatar so the OBS payload stays small; results are cached per source image. */
export async function compactForLive(data: ScoreboardData, cache: Map<string, string>): Promise<LiveData> {
  const get = async (src: string | null, size: number) => {
    if (!src) return null;
    const key = `${size}:${src}`;
    const hit = cache.get(key);
    if (hit) return hit;
    try {
      const out = await shrink(src, size);
      cache.set(key, out);
      return out;
    } catch {
      return null;
    }
  };
  const teams = await Promise.all(
    data.teams.slice(0, 15).map(async (t) => ({
      id: t.id.slice(0, 64),
      name: t.name.slice(0, 80),
      booyah: Math.max(0, Math.round(t.booyah)),
      kills: Math.max(0, Math.round(t.kills)),
      points: Math.max(0, Math.round(t.points)),
      logo: await get(t.logo, 96),
    })),
  );
  return {
    layout: "landscape",
    template: data.template,
    date: data.date.slice(0, 40),
    timeSlot: data.timeSlot,
    teams,
    matches: data.matches.slice(0, 4).map((m) => m.slice(0, 80)),
    mvp: {
      player: data.mvp.player.slice(0, 60),
      team: data.mvp.team.slice(0, 80),
      kills: data.mvp.kills.slice(0, 20),
      damage: data.mvp.damage.slice(0, 20),
      avatar: await get(data.mvp.avatar, 256),
    },
  };
}
