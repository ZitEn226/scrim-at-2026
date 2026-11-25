import { z } from "zod";

import { isGun, matchChar, matchPet, matchWeapon } from "./ff-catalog";

import {
  LIVE_MATCHES,
  LIVE_ROWS,
  computeMatch,
  computeStandings,
  latestMatchIndex,
  rankMoves,
  teamKey,
  topOverall,
  topPlayers,
  type MatchResult,
  type MvpResult,
  type PlayerOp,
} from "./standings";
import { matchTeamKey } from "./team-match";
import { championOdds, lobbyPlayerMax, playerStats, teamMax, teamStatsAll, type TeamStats } from "./insights";
import { MEMBER_URL_RE, booyahSquad, championSquad, findMemberName, findMemberPhoto, type TeamMember } from "./members";

const text = (max: number) => z.string().max(max);
const image = (max: number) => z.string().startsWith("data:image/").max(max);
const int = z.number().int().min(-100_000).max(1_000_000);
/** A hand-uploaded photo (data URL) or a team member photo served from our own origin. */
const photoRef = (max: number) => z.union([image(max), z.string().max(200).regex(MEMBER_URL_RE)]);

const mvpSchema = z.object({
  player: text(80),
  team: text(80),
  teamKey: text(80),
  kills: text(20),
  damage: text(20),
  assists: text(20).default(""),
});

const id = z.number().int().min(0).max(1_000_000).nullable();

/** Zoom limits for the hand-placed overall MVP photo. */
export const PHOTO_FIT_MIN = 0.4;
export const PHOTO_FIT_MAX = 2.5;
/**
 * How the organiser placed the overall MVP photo: x/y shift as a fraction of the photo box,
 * s = zoom around the player's feet. Fractions keep it independent of where it is shown.
 */
export const photoFitSchema = z.object({
  x: z.number().min(-1).max(1).default(0),
  y: z.number().min(-1).max(1).default(0),
  s: z.number().min(PHOTO_FIT_MIN).max(PHOTO_FIT_MAX).default(1),
});
export type PhotoFit = z.infer<typeof photoFitSchema>;
export const DEFAULT_PHOTO_FIT: PhotoFit = { x: 0, y: 0, s: 1 };
const clampNum = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : (lo + hi) / 2);
/** Keeps a fit inside the allowed shift/zoom (also repairs values from older saves). */
export function clampFit(f: Partial<PhotoFit> | null | undefined): PhotoFit {
  return {
    x: clampNum(f?.x ?? 0, -1, 1),
    y: clampNum(f?.y ?? 0, -1, 1),
    s: clampNum(f?.s ?? 1, PHOTO_FIT_MIN, PHOTO_FIT_MAX),
  };
}

/** MVP showcase card: player cut-out photo + Free Fire loadout (ids from ff-catalog). */
export const mvpCardSchema = z.object({
  photo: photoRef(420_000).nullable().default(null),
  /** character whose active skill is used (shown big) */
  active: id.default(null),
  /** up to three passive-skill characters */
  passives: z.array(id).max(3).default([]),
  pet: id.default(null),
  weapon: id.default(null),
  weapon2: id.default(null),
});
export type MvpCard = z.infer<typeof mvpCardSchema>;
export const emptyMvpCard = (): MvpCard => ({ photo: null, active: null, passives: [null, null, null], pet: null, weapon: null, weapon2: null });

/** Extra MVP stats from matchstats "Operation" (weapons with kills/damage, knockdowns…). */
const mvpOpSchema = z.object({
  weapons: z
    .array(z.object({ name: text(40), id: id.default(null), kills: int, damage: int, headshots: int.default(0) }))
    .max(4)
    .default([]),
  knockdowns: int.default(0),
  headshots: int.default(0),
  survival: int.default(0),
  revives: int.default(0),
  accuracy: text(12).default(""),
  headshotRate: text(12).default(""),
  gloowalls: int.default(0),
  distance: int.default(0),
});
export type MvpOp = z.infer<typeof mvpOpSchema>;

const playerStatsSchema = z.object({ kills: int, damage: int, assists: int, knockdowns: int, headshots: int, survival: int });
const teamStatsSchema = z.object({ points: int, kills: int, placePts: int, booyah: int, damage: int, avgRank: z.number().min(0).max(99) });

/** Waiting-screen head-to-head of the 2 standout players of a match; `max` = best of the lobby per stat. */
const playerDuelSchema = z.object({
  players: z
    .array(
      z.object({
        player: text(80),
        team: text(80),
        teamKey: text(80),
        photo: z.string().max(200).regex(MEMBER_URL_RE).nullable(),
        stats: playerStatsSchema,
      }),
    )
    .length(2),
  max: playerStatsSchema,
});

/** The latest match on its own: its ranking, booyah team and MVP. */
const matchViewSchema = z.object({
  no: z.number().int().min(1).max(LIVE_MATCHES),
  matchId: text(32),
  rows: z
    .array(
      z.object({
        key: text(80),
        name: text(80),
        kills: int,
        killPts: int.default(0),
        placePts: int.default(0),
        points: int,
        booyah: int,
      }),
    )
    .max(LIVE_ROWS),
  booyah: z
    .object({
      key: text(80),
      name: text(80),
      kills: int,
      killPts: int.default(0),
      placePts: int.default(0),
      points: int,
      players: z.array(text(80)).max(8),
      overallRank: int,
      overallPoints: int,
      damage: int.default(0),
      /** 4 uploaded members who played this match (empty = classic booyah splash) */
      squad: z.array(z.object({ name: text(40), kills: int, damage: int, photo: photoRef(420_000) })).max(4).default([]),
    })
    .nullable(),
  mvp: mvpSchema.nullable(),
  /** loadout card of that match's MVP (null = nothing filled in yet) */
  mvpCard: mvpCardSchema.nullable().default(null),
  /** that MVP's operation stats from matchstats (null for results fetched before) */
  mvpOp: mvpOpSchema.nullable().default(null),
  /** top 5 players of the whole lobby this match (waiting screen); photo = registered member photo */
  top: z
    .array(
      z.object({
        player: text(80),
        team: text(80),
        teamKey: text(80),
        kills: int,
        damage: int,
        assists: int,
        photo: z.string().max(200).regex(MEMBER_URL_RE).nullable(),
      }),
    )
    .max(5)
    .default([]),
  /** 2 standout players of the match compared stat by stat (waiting screen) */
  duel: playerDuelSchema.nullable().default(null),
});

/** What the live board renders; also the payload stored for the OBS overlay. */
export const boardViewSchema = z.object({
  date: text(40),
  timeSlot: text(12).nullable(),
  winners: z.array(z.object({ key: text(80), name: text(80) })).max(LIVE_MATCHES),
  rows: z
    .array(
      z.object({
        key: text(80),
        name: text(80),
        booyah: int,
        kills: int,
        killPts: int.default(0),
        placePts: int.default(0),
        points: int,
        /** places climbed since before the latest match (null = no earlier ranking) */
        move: int.nullable().default(null),
      }),
    )
    .max(LIVE_ROWS),
  /** how many matches are counted in the totals */
  played: z.number().int().min(0).max(LIVE_MATCHES).default(0),
  match: matchViewSchema.nullable().default(null),
  mvp: mvpSchema,
  mvpPhoto: photoRef(300_000).nullable(),
  mvpPhotoFit: photoFitSchema.default(DEFAULT_PHOTO_FIT),
  logos: z.record(text(80), image(90_000)).refine((r) => Object.keys(r).length <= 60, "Quá nhiều logo"),
  /** overall top 1 with its registered members (photo) summed over every match; null before any match */
  champion: z
    .object({
      key: text(80),
      name: text(80),
      booyah: int,
      kills: int,
      points: int,
      damage: int.default(0),
      squad: z.array(z.object({ name: text(40), kills: int, damage: int, photo: photoRef(420_000) })).max(4).default([]),
      /** players without a photo, shown as faceless silhouettes next to the photographed ones */
      extras: z.array(z.object({ name: text(40), kills: int, damage: int })).max(3).default([]),
    })
    .nullable()
    .default(null),
  /** every team of the room (registered by hand or seen in a match), A→Z — the waiting screen lists them before match 1 */
  teams: z.array(z.object({ key: text(80), name: text(80) })).max(40).default([]),
  /** MVP race after the overall table: top 5 players over every played match (member photo when registered) */
  mvpRace: z
    .array(
      z.object({
        player: text(80),
        team: text(80),
        teamKey: text(80),
        kills: int,
        damage: int,
        assists: int,
        played: int.default(0),
        photo: z.string().max(200).regex(MEMBER_URL_RE).nullable().default(null),
      }),
    )
    .max(5)
    .default([]),
  /** BOOYAH team of each played match (in match order), shown one by one before the CHAMPION ending */
  recap: z
    .array(z.object({ no: z.number().int().min(1).max(LIVE_MATCHES), key: text(80), name: text(80), kills: int, points: int }))
    .max(LIVE_MATCHES)
    .default([]),
  /** top 2 teams of the day compared stat by stat (waiting screen); `max` = best of the room per stat */
  teamDuel: z
    .object({ teams: z.array(z.object({ key: text(80), name: text(80), stats: teamStatsSchema })).length(2), max: teamStatsSchema })
    .nullable()
    .default(null),
  /** chance of the top 5 teams to end the day top 1 (simulated remaining matches); empty when nothing is left to decide */
  odds: z.array(z.object({ key: text(80), name: text(80), pct: z.number().min(0).max(100), points: int })).max(5).default([]),
  /** matches still to play when the odds were worked out */
  oddsLeft: z.number().int().min(0).max(LIVE_MATCHES).default(0),
});

export type BoardView = z.infer<typeof boardViewSchema>;
export type MatchView = z.infer<typeof matchViewSchema>;

/** Everything the /live editor keeps (in browser storage). */
export interface LiveEditorState {
  date: string;
  timeSlot: string | null;
  matchIds: string[];
  results: (MatchResult | null)[];
  /** display-name overrides keyed by teamKey(original name) */
  names: Record<string, string>;
  /** logos keyed by teamKey(original name) */
  logos: Record<string, string>;
  /** teams the organiser registered by hand (in-game names), with or without matches */
  roster: string[];
  mvpPhoto: string | null;
  /** hand placement (drag/zoom) of the overall MVP photo */
  mvpPhotoFit: PhotoFit;
  /** MVP loadout cards keyed by teamKey(player name), so a player keeps their card across matches */
  mvpCards: Record<string, MvpCard>;
  /** members uploaded by shared teams, keyed by teamKey(long name) */
  members?: Record<string, TeamMember[]>;
}

export function today() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())} / ${pad(d.getMonth() + 1)} / ${d.getFullYear()}`;
}

export function emptyEditorState(): LiveEditorState {
  return {
    date: today(),
    timeSlot: null,
    matchIds: Array(LIVE_MATCHES).fill(""),
    results: Array(LIVE_MATCHES).fill(null),
    names: {},
    logos: {},
    roster: [],
    mvpPhoto: null,
    mvpPhotoFit: DEFAULT_PHOTO_FIT,
    mvpCards: {},
    members: {},
  };
}

/** The saved card of a player, or null when nothing on it is filled in. */
export function cardFor(cards: Record<string, MvpCard> | undefined, player: string): MvpCard | null {
  const c = cards?.[teamKey(player)];
  if (!c) return null;
  const filled = c.photo || c.active != null || c.pet != null || c.weapon != null || c.weapon2 != null || c.passives.some((p) => p != null);
  return filled ? { ...emptyMvpCard(), ...c, passives: [...c.passives].slice(0, 3) } : null;
}

/** Loadout read from matchstats: active/passive characters, pet and the two guns with most damage. */
export function autoCard(op: PlayerOp | null | undefined): MvpCard | null {
  if (!op) return null;
  const guns: number[] = [];
  for (const w of op.weapons) {
    const hit = matchWeapon(w.name);
    if (hit && isGun(hit) && !guns.includes(hit.id)) guns.push(hit.id);
  }
  const card: MvpCard = {
    photo: null,
    active: matchChar(op.active)?.id ?? null,
    passives: [0, 1, 2].map((i) => matchChar(op.passives[i])?.id ?? null),
    pet: matchPet(op.pet)?.id ?? null,
    weapon: guns[0] ?? null,
    weapon2: guns[1] ?? null,
  };
  return isFilled(card) ? card : null;
}

function isFilled(c: MvpCard) {
  return !!(c.photo || c.active != null || c.pet != null || c.weapon != null || c.weapon2 != null || c.passives.some((p) => p != null));
}

/** What the organiser picked by hand wins; empty slots fall back to the matchstats loadout. */
export function mergeCard(manual: MvpCard | null, auto: MvpCard | null): MvpCard | null {
  if (!manual && !auto) return null;
  const m = manual ?? emptyMvpCard();
  const a = auto ?? emptyMvpCard();
  const card: MvpCard = {
    photo: m.photo,
    active: m.active ?? a.active,
    passives: [0, 1, 2].map((i) => m.passives[i] ?? a.passives[i] ?? null),
    pet: m.pet ?? a.pet,
    weapon: m.weapon ?? a.weapon,
    weapon2: m.weapon2 ?? a.weapon2,
  };
  return isFilled(card) ? card : null;
}

/** Operation data of one player in one match (matched by in-game name). */
export function playerOpOf(result: MatchResult | null | undefined, player: string): PlayerOp | null {
  const k = teamKey(player);
  return result?.players.find((p) => teamKey(p.name) === k)?.op ?? null;
}

function mvpOpView(op: PlayerOp | null): MvpOp | null {
  if (!op) return null;
  return {
    weapons: op.weapons.slice(0, 4).map((w) => ({ name: w.name, id: matchWeapon(w.name)?.id ?? null, kills: w.kills, damage: w.damage, headshots: w.headshots })),
    knockdowns: op.knockdowns,
    headshots: op.headshots,
    survival: op.survival,
    revives: op.revives,
    accuracy: op.accuracy,
    headshotRate: op.headshotRate,
    gloowalls: op.gloowalls,
    distance: op.distance,
  };
}

/** In-game name + game ID of a player, read from any of the given results. */
function playerRef(results: (MatchResult | null)[], player: string) {
  const k = teamKey(player);
  for (const r of results) {
    const p = r?.players.find((x) => teamKey(x.name) === k && x.id);
    if (p) return { id: p.id, name: player };
  }
  return { name: player };
}

const EMPTY_MVP = { player: "", team: "", teamKey: "", kills: "", damage: "", assists: "" };

/**
 * Turns the editor state into the board: totals with rank movement since the
 * previous match, booyah per match, overall MVP, and the latest match (or the `focus`
 * slot, when reviewing an earlier match) on its own.
 */
export function buildBoardView(s: LiveEditorState, focus?: number | null): BoardView {
  const results = s.results.slice(0, LIVE_MATCHES);
  const st = computeStandings(results);
  // saved teams (logo uploads / typed names) are matched to in-game names even when spelled differently
  const library = [...new Set([...Object.keys(s.logos), ...Object.keys(s.names), ...s.roster.map(teamKey)])];
  const libCache = new Map<string, string | null>();
  // registered member game IDs tie an in-game team to its registration even when the names differ
  const idOwner = new Map<string, string>();
  for (const [k, list] of Object.entries(s.members ?? {})) for (const m of list) if (m.gameId) idOwner.set(m.gameId, k);
  const byMemberIds = (key: string): string | null => {
    if (!idOwner.size) return null;
    const votes = new Map<string, Set<string>>();
    for (const r of results) for (const p of r?.players ?? []) {
      const owner = p.id ? idOwner.get(p.id) : undefined;
      if (owner && teamKey(p.team) === key) votes.set(owner, (votes.get(owner) ?? new Set()).add(p.id!));
    }
    const ranked = [...votes.entries()].sort((a, b) => b[1].size - a[1].size);
    if (!ranked.length || (ranked[1] && ranked[1][1].size === ranked[0]![1].size)) return null;
    return ranked[0]![0];
  };
  const libKey = (key: string) => {
    if (s.logos[key] || s.names[key]?.trim()) return key;
    if (!libCache.has(key)) libCache.set(key, byMemberIds(key) ?? matchTeamKey(key, library));
    return libCache.get(key) ?? key;
  };
  const allMembers = Object.values(s.members ?? {}).flat();
  const display = (name: string) => {
    const key = teamKey(name);
    return (s.names[libKey(key)]?.trim() || name).slice(0, 80);
  };
  // an MVP who is a registered member is shown with the member name the team typed in
  const mvpView = (m: MvpResult) => ({
    player: (findMemberName(s.members, playerRef(results, m.player)) ?? m.player).slice(0, 80),
    team: display(m.team),
    teamKey: teamKey(m.team),
    kills: String(m.kills),
    damage: String(m.damage),
    assists: String(m.assists),
  });

  const played = results.filter(Boolean).length;
  // the overall MVP is only named once every match of the room is played
  const overallMvp = played >= LIVE_MATCHES ? st.mvp : null;
  const last = latestMatchIndex(results);
  const before = played > 1 ? computeStandings(results.map((r, i) => (i === last ? null : r))).rows : [];
  const moves = rankMoves(before, st.rows);

  const rows = st.rows.slice(0, LIVE_ROWS).map((r) => ({
    key: r.key,
    name: display(r.name),
    booyah: r.booyah,
    kills: r.kills,
    killPts: r.killPts,
    placePts: r.placePts,
    points: r.points,
    move: played > 1 ? (moves.get(r.key) ?? null) : null,
  }));
  const winners = st.winners.map((w) => ({ key: w ? teamKey(w) : "", name: w ? display(w) : "" }));

  let match: BoardView["match"] = null;
  // `focus` re-opens an earlier match for review; totals and rank movement stay on the latest
  const shownIdx = focus != null && results[focus] ? focus : last;
  const lastResult = shownIdx >= 0 ? results[shownIdx] : null;
  if (lastResult) {
    const one = computeMatch(lastResult);
    const wk = teamKey(one.winner);
    const wRow = one.rows.find((r) => r.key === wk);
    const overallIdx = st.rows.findIndex((r) => r.key === wk);
    const winnerTeam = lastResult.teams.find((t) => teamKey(t.name) === wk);
    const squad = wk ? booyahSquad(s.members?.[libKey(wk)], lastResult.players.filter((p) => teamKey(p.team) === wk), allMembers) : [];
    const topRaw = topPlayers(lastResult, 5);
    let mvpCard = one.mvp ? mergeCard(cardFor(s.mvpCards, one.mvp.player), autoCard(playerOpOf(lastResult, one.mvp.player))) : null;
    if (one.mvp && !mvpCard?.photo) {
      // MVP who is an uploaded team member (same game ID) gets their member photo automatically
      const photo = findMemberPhoto(s.members, playerRef([lastResult], one.mvp.player));
      if (photo) mvpCard = { ...(mvpCard ?? emptyMvpCard()), photo };
    }
    match = {
      no: shownIdx + 1,
      matchId: lastResult.matchId.slice(0, 32),
      rows: one.rows.slice(0, LIVE_ROWS).map((r) => ({
        key: r.key,
        name: display(r.name),
        kills: r.kills,
        killPts: r.killPts,
        placePts: r.placePts,
        points: r.points,
        booyah: r.booyah,
      })),
      booyah:
        wk && wRow
          ? {
              key: wk,
              name: display(one.winner),
              kills: wRow.kills,
              killPts: wRow.killPts,
              placePts: wRow.placePts,
              points: wRow.points,
              players: one.winnerPlayers.slice(0, 8).map((p) => p.slice(0, 80)),
              overallRank: overallIdx + 1,
              overallPoints: st.rows[overallIdx]?.points ?? 0,
              damage: winnerTeam?.damage ?? 0,
              squad,
            }
          : null,
      mvp: one.mvp ? mvpView(one.mvp) : null,
      mvpCard,
      mvpOp: one.mvp ? mvpOpView(playerOpOf(lastResult, one.mvp.player)) : null,
      top: topRaw.map((p) => {
        const ref = playerRef([lastResult], p.player);
        const photo = findMemberPhoto(s.members, ref);
        return {
          player: (findMemberName(s.members, ref) ?? p.player).slice(0, 80),
          team: display(p.team),
          teamKey: teamKey(p.team),
          kills: p.kills,
          damage: p.damage,
          assists: p.assists,
          photo: photo && MEMBER_URL_RE.test(photo) ? photo : null,
        };
      }),
      duel: null,
    };
    if (topRaw.length >= 2 && match) {
      const duelists = match.top.slice(0, 2).map((p, i) => ({ ...p, stats: playerStats(lastResult, topRaw[i]!.player) }));
      match.duel = {
        players: duelists.map((p) => ({ player: p.player, team: p.team, teamKey: p.teamKey, photo: p.photo, stats: p.stats })),
        max: lobbyPlayerMax(lastResult),
      };
    }
  }

  let champion: BoardView["champion"] = null;
  const top = st.rows[0];
  if (top) {
    // every player of the top-1 team, kills/damage added up over all matches (same player = same ID, else same name)
    const sum = new Map<string, { id?: string | undefined; name: string; kills: number; damage: number }>();
    let damage = 0;
    for (const r of results) {
      if (!r) continue;
      damage += r.teams.find((t) => teamKey(t.name) === top.key)?.damage ?? 0;
      for (const p of r.players) {
        if (teamKey(p.team) !== top.key) continue;
        const k = p.id || `n:${teamKey(p.name)}`;
        const cur = sum.get(k) ?? { id: p.id, name: p.name, kills: 0, damage: 0 };
        cur.kills += p.kills;
        cur.damage += p.damage;
        sum.set(k, cur);
      }
    }
    champion = {
      key: top.key,
      name: display(top.name),
      booyah: top.booyah,
      kills: top.kills,
      points: top.points,
      damage,
      ...championSquad(s.members?.[libKey(top.key)], [...sum.values()], allMembers),
    };
  }

  // every team of the room, A→Z (hand-registered roster + any team seen in a match)
  const teamMap = new Map<string, string>();
  for (const name of s.roster) if (name.trim()) teamMap.set(teamKey(name), display(name));
  for (const r of results) for (const t of r?.teams ?? []) teamMap.set(teamKey(t.name), display(t.name));
  const teams = [...teamMap.entries()]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi", { sensitivity: "base" }))
    .slice(0, 40);

  const recap: BoardView["recap"] = [];
  results.forEach((r, i) => {
    if (!r) return;
    const one = computeMatch(r);
    const wk = teamKey(one.winner);
    const row = one.rows.find((x) => x.key === wk);
    if (wk && row) recap.push({ no: i + 1, key: wk, name: display(one.winner), kills: row.kills, points: row.points });
  });

  const mvpRace = topOverall(results, 5).map((p) => {
    const ref = p.id ? { id: p.id, name: p.player } : playerRef(results, p.player);
    const photo = findMemberPhoto(s.members, ref);
    return {
      player: (findMemberName(s.members, ref) ?? p.player).slice(0, 80),
      team: display(p.team),
      teamKey: teamKey(p.team),
      kills: p.kills,
      damage: p.damage,
      assists: p.assists,
      played: p.played,
      photo: photo && MEMBER_URL_RE.test(photo) ? photo : null,
    };
  });

  // waiting-screen analysis: top 2 teams head-to-head and each team's chance of top 1
  const allTeamStats = teamStatsAll(results);
  const lead2 = st.rows.slice(0, 2);
  const teamDuel: BoardView["teamDuel"] =
    lead2.length === 2
      ? {
          teams: lead2.map((r) => ({ key: r.key, name: display(r.name), stats: teamStatsOnly(allTeamStats.get(r.key)!) })),
          max: teamMax(allTeamStats.values()),
        }
      : null;
  const oddsLeft = Math.max(0, LIVE_MATCHES - played);
  const odds = oddsLeft > 0 ? championOdds(results).map((o) => ({ ...o, name: display(o.name) })) : [];

  const used = new Set([...rows.map((r) => r.key), ...odds.map((o) => o.key), ...winners.map((w) => w.key), ...teams.map((t) => t.key), ...mvpRace.map((p) => p.teamKey)]);
  if (overallMvp) used.add(teamKey(overallMvp.team));
  if (match) {
    for (const r of match.rows) used.add(r.key);
    if (match.mvp) used.add(match.mvp.teamKey);
    for (const p of match.top) used.add(p.teamKey);
  }
  const logos: Record<string, string> = {};
  for (const k of used) {
    const v = s.logos[libKey(k)];
    if (v) logos[k] = v;
  }
  return {
    date: s.date.slice(0, 40),
    timeSlot: s.timeSlot,
    winners,
    rows,
    played,
    match,
    mvp: overallMvp ? mvpView(overallMvp) : EMPTY_MVP,
    mvpPhoto: overallMvp ? (s.mvpPhoto ?? findMemberPhoto(s.members, playerRef(results, overallMvp.player))) : null,
    mvpPhotoFit: overallMvp && s.mvpPhoto ? clampFit(s.mvpPhotoFit) : DEFAULT_PHOTO_FIT,
    logos,
    champion,
    teams,
    mvpRace,
    recap,
    teamDuel,
    odds,
    oddsLeft,
  };
}

function teamStatsOnly(t: TeamStats & { name: string }): TeamStats {
  return { points: t.points, kills: t.kills, placePts: t.placePts, booyah: t.booyah, damage: t.damage, avgRank: t.avgRank };
}

/** The CHAMPION ending only plays once every match of the room has a result. */
export const isFinal = (view: BoardView) => view.played >= LIVE_MATCHES && !!view.champion;

/**
 * The overall MVP shown with the match-MVP layout: totals across all counted matches, the
 * overall MVP photo, and — when the same player was MVP of the latest match — that loadout.
 * Null when there is no overall MVP yet.
 */
export function overallMvpMatch(view: BoardView): MatchView | null {
  if (!view.mvp.player) return null;
  const latest = view.match;
  const sameAsLatest = !!latest?.mvp && latest.mvp.player === view.mvp.player;
  const baseCard = sameAsLatest && latest?.mvpCard ? latest.mvpCard : mvpCardSchema.parse({});
  const photo = view.mvpPhoto ?? baseCard.photo;
  return {
    no: Math.min(LIVE_MATCHES, Math.max(1, view.played)),
    matchId: "",
    rows: [],
    booyah: null,
    mvp: view.mvp,
    mvpCard: { ...baseCard, photo },
    mvpOp: null,
    top: [],
    duel: null,
  };
}

/**
 * The finished room as kept for the weekly honours board: every team's totals (board names) and
 * every player's kills / damage over the played matches.
 */
export function roomResultOf(s: LiveEditorState) {
  const results = s.results.slice(0, LIVE_MATCHES);
  const view = buildBoardView(s);
  const shown = new Map(view.rows.map((r) => [r.key, r.name]));
  const st = computeStandings(results);
  const teams = st.rows.map((r) => ({ key: r.key, name: (shown.get(r.key) ?? s.names[r.key]?.trim() ?? r.name).slice(0, 80), points: r.points, kills: r.kills, booyah: r.booyah }));
  const players = topOverall(results, 200).map((p) => {
    const ref = p.id ? { id: p.id, name: p.player } : { name: p.player };
    const k = teamKey(p.team);
    return { name: (findMemberName(s.members, ref) ?? p.player).slice(0, 80), team: (shown.get(k) ?? p.team).slice(0, 80), teamKey: k, ...(p.id ? { id: p.id } : {}), kills: p.kills, damage: p.damage, assists: p.assists };
  });
  return { matches: results.filter(Boolean).length, teams, players };
}
