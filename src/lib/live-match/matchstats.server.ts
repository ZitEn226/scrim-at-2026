import { md5 } from "js-md5";

import type { MatchResult, PlayerOp } from "./standings";

const BASE = "https://matchstats.sea.ffesports.com";
// Request signing used by the public matchstats web app (see its app bundle).
const SIGN_SALT = "88KwGROQXqR5jydLJbUZX97xpHyjqaIpPzx/ubjl3GPffamZ0mjz/g";

export class MatchStatsError extends Error {}

type Json = Record<string, unknown>;

function signed(body: Json): Json {
  const data: Json = { ...body, _ts: Math.floor(Date.now() / 1000) };
  const joined = Object.keys(data)
    .map((k) => `${k}=${String(data[k])}`)
    .sort()
    .join("");
  return { ...data, _sign: md5(SIGN_SALT + joined) };
}

async function post<T>(path: string, body: Json): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/plain, */*",
        origin: BASE,
        referer: `${BASE}/`,
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      },
      body: JSON.stringify(signed(body)),
    });
  } catch (e) {
    console.error("matchstats network error", e);
    throw new MatchStatsError("Không kết nối được trang matchstats, thử lại sau.");
  }
  const text = await res.text();
  if (!res.ok) {
    console.error(`matchstats ${path} failed [${res.status}]: ${text.slice(0, 300)}`);
    throw new MatchStatsError(`Trang matchstats đang lỗi (${res.status}), thử lại sau.`);
  }
  let json: { status?: string; msg?: string; data?: T };
  try {
    json = JSON.parse(text);
  } catch {
    throw new MatchStatsError("Trang matchstats trả dữ liệu lạ, thử lại sau.");
  }
  if (json.status !== "success" || !json.data) {
    const msg = String(json.msg ?? "");
    console.error(`matchstats ${path} returned ${json.status}: ${msg}`);
    if (/not found/i.test(msg)) throw new MatchStatsError("Không tìm thấy trận này. Kiểm tra lại MATCH ID (trận phải đã kết thúc).");
    if (/busy/i.test(msg)) throw new MatchStatsError("Matchstats đang bận, đợi vài giây rồi bấm lại.");
    throw new MatchStatsError("Matchstats không trả kết quả cho MATCH ID này.");
  }
  return json.data;
}

interface SearchData {
  match_stats?: { single_match_id: number; match_id: string; start_time?: number }[];
}

interface ApiTeam {
  team_name?: string;
  kills?: number;
  booyah?: number;
  ranking_score?: number;
  killing_score?: number;
  total_score?: number;
  damage?: number;
  player_data?: ApiPlayer[];
}

interface ApiSkill {
  name?: string;
  skill?: string;
}

interface ApiPlayer {
  player_id?: number | string;
  player_name?: string;
  team_name?: string;
  kills?: number;
  damage?: number;
  assists?: number;
  knock_down?: number;
  headshots?: number;
  survival_time?: number;
  rescue_members?: number;
  on_target?: string;
  headshot_kill_rate?: string;
  icewall_use?: number;
  moving_distance?: string | number;
  weapon?: { weapon?: string; kills?: number; damage?: number; headshots?: number }[];
  active_skills?: ApiSkill[];
  passive_skills?: ApiSkill[];
  pet_skills?: ApiSkill[];
}

interface MatchData {
  team_stats?: { match_id: string; team_stats?: ApiTeam[] }[];
}

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : 0);
const pos = (v: unknown) => Math.max(0, n(typeof v === "string" ? Number(v) : v));
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Weapons that are not real guns/throwables (fists) are left out of the loadout. */
const NOT_A_WEAPON = /^(fist|vehicle kill|oil kill)$/i;

/** The player's "Operation" data: skills, pet, weapons (most damage first) and extra stats. */
export function playerOp(p: ApiPlayer): PlayerOp {
  const weapons = (p.weapon ?? [])
    .map((w) => ({ name: str(w.weapon, 40), kills: pos(w.kills), damage: pos(w.damage), headshots: pos(w.headshots) }))
    .filter((w) => w.name && !NOT_A_WEAPON.test(w.name) && (w.kills > 0 || w.damage > 0))
    .sort((a, b) => b.damage - a.damage || b.kills - a.kills)
    .slice(0, 6);
  return {
    active: str(p.active_skills?.[0]?.name, 60) || null,
    passives: (p.passive_skills ?? []).map((s) => str(s.name, 60)).filter(Boolean).slice(0, 4),
    pet: str(p.pet_skills?.[0]?.name, 60) || null,
    weapons,
    knockdowns: pos(p.knock_down),
    headshots: pos(p.headshots),
    survival: pos(p.survival_time),
    revives: pos(p.rescue_members),
    accuracy: str(p.on_target, 12),
    headshotRate: str(p.headshot_kill_rate, 12),
    gloowalls: pos(p.icewall_use),
    distance: pos(p.moving_distance),
  };
}

export async function fetchMatch(matchId: string): Promise<MatchResult> {
  const search = await post<SearchData>("/api/match_stats/search", {
    search_type: 1,
    param: [matchId],
    field: "match",
    size: 20,
    page: 1,
    order_by: "-match_id",
    season_id: -1,
    event_id: -1,
  });
  const hit = search.match_stats?.find((m) => String(m.match_id) === matchId);
  if (!hit) throw new MatchStatsError("Không tìm thấy trận này. Kiểm tra lại MATCH ID (trận phải đã kết thúc).");

  const data = await post<MatchData>("/api/match_stats/match_data", {
    match_ids: [matchId],
    single_match_id: [hit.single_match_id],
  });
  const block = data.team_stats?.find((t) => String(t.match_id) === matchId) ?? data.team_stats?.[0];
  const apiTeams = block?.team_stats ?? [];
  if (apiTeams.length === 0) throw new MatchStatsError("Trận này chưa có dữ liệu đội.");

  const teams = apiTeams.slice(0, 60).map((t) => ({
    name: String(t.team_name ?? "").slice(0, 80),
    kills: Math.max(0, n(t.kills)),
    booyah: Math.max(0, n(t.booyah)),
    placePts: n(t.ranking_score),
    killPts: n(t.killing_score),
    points: n(t.total_score),
    damage: Math.max(0, n(t.damage)),
  }));
  const players = apiTeams
    .flatMap((t) =>
      (t.player_data ?? []).map((p) => ({
        name: String(p.player_name ?? "").slice(0, 80),
        id: p.player_id != null && /^\d{1,24}$/.test(String(p.player_id)) ? String(p.player_id) : "",
        team: String(p.team_name ?? t.team_name ?? "").slice(0, 80),
        kills: Math.max(0, n(p.kills)),
        damage: Math.max(0, n(p.damage)),
        assists: Math.max(0, n(p.assists)),
        op: playerOp(p),
      })),
    )
    .slice(0, 240);

  return { matchId, startTime: typeof hit.start_time === "number" ? hit.start_time : null, teams, players };
}
