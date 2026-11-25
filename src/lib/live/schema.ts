import { z } from "zod";

import { LAYOUTS, TEMPLATES, TIME_SLOTS, type ScoreboardData } from "@/lib/scoreboard-types";

const imageUrl = (max: number) => z.string().startsWith("data:image/").max(max).nullable();
const text = (max: number) => z.string().max(max);
const int = z.number().int().min(0).max(1_000_000);

/** Board payload stored for the OBS overlay (logos already downsized by the editor). */
export const liveDataSchema = z.object({
  layout: z.enum(LAYOUTS).default("landscape"),
  template: z.enum(TEMPLATES),
  date: text(40),
  timeSlot: z.enum(TIME_SLOTS).nullable(),
  teams: z
    .array(
      z.object({
        id: text(64),
        name: text(80),
        booyah: int,
        kills: int,
        points: int,
        logo: imageUrl(120_000),
      }),
    )
    .max(15),
  matches: z.array(text(80)).max(4),
  mvp: z.object({
    player: text(60),
    team: text(80),
    kills: text(20),
    damage: text(20),
    avatar: imageUrl(300_000),
  }),
});

export type LiveData = z.infer<typeof liveDataSchema>;

export function toScoreboardData(d: LiveData): ScoreboardData {
  return { ...d, layout: "landscape" };
}
