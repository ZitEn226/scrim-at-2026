import { z } from "zod";

/** Fractional (0–1) bounding box inside the uploaded source image. */
export const boxSchema = z
  .object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })
  .nullable();

export const extractionSchema = z.object({
  date: z.string().nullable(),
  teams: z.array(
    z.object({
      name: z.string(),
      booyah: z.number(),
      kills: z.number(),
      points: z.number(),
      logoBox: boxSchema,
    }),
  ),
  matches: z.array(z.object({ winner: z.string().nullable() })),
  mvp: z.object({
    player: z.string().nullable(),
    team: z.string().nullable(),
    kills: z.number().nullable(),
    damage: z.number().nullable(),
    avatarBox: boxSchema,
  }),
});

export type Extraction = z.infer<typeof extractionSchema>;
export type Box = z.infer<typeof boxSchema>;

export const MAX_TEAMS = 15;
export const MATCH_COUNT = 4;
export const TIME_SLOTS = ["13H", "15H", "18H", "20H", "22H", "23H40"] as const;
export type TimeSlot = (typeof TIME_SLOTS)[number];

/** "mvp" = poster with the MVP KILL panel; "top1" = same poster with a TOP 1 TEAM panel instead. */
export const TEMPLATES = ["mvp", "top1"] as const;
export type TemplateKind = (typeof TEMPLATES)[number];

/** "portrait" = 1121×1403 poster (PNG/GIF); "landscape" = 1920×1080 board for OBS live. */
export const LAYOUTS = ["portrait", "landscape"] as const;
export type LayoutKind = (typeof LAYOUTS)[number];

export interface TeamRow {
  id: string;
  name: string;
  booyah: number;
  kills: number;
  points: number;
  /** data URL or null */
  logo: string | null;
}

export interface ScoreboardData {
  layout: LayoutKind;
  template: TemplateKind;
  date: string; // dd/mm/yyyy
  timeSlot: TimeSlot | null;
  teams: TeamRow[];
  matches: string[]; // winner team name per match ("" = none)
  mvp: {
    player: string;
    team: string;
    kills: string;
    damage: string;
    avatar: string | null;
  };
}

export function emptyScoreboard(): ScoreboardData {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    layout: "portrait",
    template: "mvp",
    date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
    timeSlot: null,
    teams: [],
    matches: ["", "", "", ""],
    mvp: { player: "", team: "", kills: "", damage: "", avatar: null },
  };
}

/** Sort rows by points, then booyah, then kills (all descending). */
export function sortTeams(teams: TeamRow[]): TeamRow[] {
  return [...teams].sort(
    (a, b) => b.points - a.points || b.booyah - a.booyah || b.kills - a.kills,
  );
}

/** The team shown in the TOP 1 panel: whoever sits on row 01 of the board. */
export function championOf(teams: TeamRow[]): TeamRow | null {
  return teams[0] ?? null;
}

/** Find a team's logo by (case-insensitive) name. */
export function findLogo(teams: TeamRow[], name: string): string | null {
  const key = name.trim().toLowerCase();
  if (!key) return null;
  return teams.find((t) => t.name.trim().toLowerCase() === key)?.logo ?? null;
}
