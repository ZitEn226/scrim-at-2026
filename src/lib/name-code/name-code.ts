/**
 * "Code tên" file for Free Fire custom rooms (PlayerNameOverwrite.json): pasted straight into the
 * game data, it shows each player's name code in the chosen colour and the team name as nation.
 */
export interface NameCodeMember { gameId: string; name: string; codeName?: string | undefined }
export interface NameCodeTeam { nation: string; color: string; members: NameCodeMember[] }
export interface NameCodeOptions {
  /** TeamRegion text of every seat (e.g. "SCRIM AT") */
  region: string;
  regionColor: string;
  /** number of seats in the room (TeamID 1..n) */
  seats: number;
}
export interface NameCodeFile {
  PlayerNameList: { PlayerID: number; PlayerNameOverwrite: string; PlayerNation: string; Color: string }[];
  TeamRegionList: { TeamID: number; TeamRegion: string; Color: string }[];
}

export const DEFAULT_COLOR = "#FFFFFF";
export const DEFAULT_NAME_CODE_OPTIONS: NameCodeOptions = { region: "SCRIM AT", regionColor: DEFAULT_COLOR, seats: 15 };
export const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export const normalizeHex = (c: string | null | undefined) => (c && HEX_RE.test(c.trim()) ? c.trim().toUpperCase() : DEFAULT_COLOR);

/** The name the game shows for a member: their name code, or the plain member name. */
export const memberCode = (m: NameCodeMember) => (m.codeName ?? "").trim() || m.name.trim();

export function buildNameCodeFile(teams: NameCodeTeam[], opts: NameCodeOptions = DEFAULT_NAME_CODE_OPTIONS): NameCodeFile {
  const seen = new Set<string>();
  const PlayerNameList: NameCodeFile["PlayerNameList"] = [];
  for (const t of teams) {
    const nation = t.nation.trim();
    const color = normalizeHex(t.color);
    for (const m of t.members) {
      const id = m.gameId.trim();
      const code = memberCode(m);
      if (!/^\d{1,20}$/.test(id) || !code || seen.has(id)) continue;
      seen.add(id);
      PlayerNameList.push({ PlayerID: Number(id), PlayerNameOverwrite: code, PlayerNation: nation, Color: color });
    }
  }
  const seats = Math.max(1, Math.min(60, Math.round(opts.seats)));
  const TeamRegionList = Array.from({ length: seats }, (_, i) => ({ TeamID: i + 1, TeamRegion: opts.region.trim(), Color: normalizeHex(opts.regionColor) }));
  return { PlayerNameList, TeamRegionList };
}

/** Same layout as the game's own file (2-space indent). */
export const nameCodeJson = (file: NameCodeFile) => JSON.stringify(file, null, 2);

/** Safe file name part: "SIX SEVEN" → "SIX-SEVEN". */
export const fileSlug = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "team";

/** Plain member name (no accents/spaces) derived from a name code, for result matching. */
export const plainName = (code: string) =>
  code.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40);

/**
 * "Nhập nhanh": one member per line as `ID TÊN`, `TÊN ID`, `ID-TÊN`, `ID.TÊN`, `TÊN-ID`, `TÊN.ID`
 * (also tab / | / : separators). A line without a game ID is the team name. Spelling is kept as typed.
 */
export function parseQuickPaste(text: string): { team: string; members: { gameId: string; codeName: string }[] } {
  let team = "";
  const members: { gameId: string; codeName: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/\s+/g, " ").trim();
    if (!line) continue;
    // "1. 12345678 Tên" / "1) …" — a short list number, not a game ID
    line = line.replace(/^\d{1,2}[.)]\s+(?=\S)/, "");
    const front = /^(\d{6,20})\s*[\s\-.:|]\s*(.+)$/.exec(line);
    const back = /^(.+?)\s*[\s\-.:|]\s*(\d{6,20})$/.exec(line);
    const hit = front?.[1] && front[2] ? { gameId: front[1], codeName: front[2].trim() } : back?.[2] && back[1] ? { gameId: back[2], codeName: back[1].trim() } : null;
    if (hit && hit.codeName) members.push({ gameId: hit.gameId, codeName: hit.codeName.slice(0, 30) });
    else if (!team && !/^\d+$/.test(line)) team = line.replace(/^(tên team|team)\s*[:\-]\s*/i, "").slice(0, 80);
  }
  return { team, members };
}

/** Colour palette for name codes (the game reads any #RRGGBB). */
export const NAME_COLORS: { hex: string; label: string }[] = [
  { hex: "#FFFFFF", label: "Mặc định (trắng)" },
  { hex: "#000000", label: "Đen" },
  { hex: "#FF0000", label: "Đỏ" },
  { hex: "#E11D48", label: "Đỏ hồng" },
  { hex: "#FF4D4D", label: "Đỏ san hô" },
  { hex: "#B91C1C", label: "Đỏ đô" },
  { hex: "#FF6A00", label: "Cam" },
  { hex: "#FF8C00", label: "Cam đậm" },
  { hex: "#FFA94D", label: "Cam nhạt" },
  { hex: "#FFD700", label: "Vàng gold" },
  { hex: "#FFFF00", label: "Vàng chanh" },
  { hex: "#FACC15", label: "Vàng nắng" },
  { hex: "#D4AF37", label: "Vàng kim" },
  { hex: "#ADFF2F", label: "Xanh nõn chuối" },
  { hex: "#00FF00", label: "Xanh lá neon" },
  { hex: "#22C55E", label: "Xanh lá" },
  { hex: "#15803D", label: "Xanh rêu" },
  { hex: "#10B981", label: "Ngọc lục bảo" },
  { hex: "#00FFC8", label: "Xanh bạc hà" },
  { hex: "#00FFFF", label: "Xanh cyan" },
  { hex: "#06B6D4", label: "Xanh ngọc" },
  { hex: "#38BDF8", label: "Xanh trời" },
  { hex: "#00BFFF", label: "Xanh biển sáng" },
  { hex: "#1E90FF", label: "Xanh dương" },
  { hex: "#2563EB", label: "Xanh hoàng gia" },
  { hex: "#1E3A8A", label: "Xanh navy" },
  { hex: "#6366F1", label: "Chàm" },
  { hex: "#8B5CF6", label: "Tím" },
  { hex: "#A855F7", label: "Tím violet" },
  { hex: "#C084FC", label: "Tím lavender" },
  { hex: "#7E22CE", label: "Tím đậm" },
  { hex: "#FF00FF", label: "Hồng tím neon" },
  { hex: "#EC4899", label: "Hồng" },
  { hex: "#FF69B4", label: "Hồng phấn" },
  { hex: "#F9A8D4", label: "Hồng nhạt" },
  { hex: "#8B4513", label: "Nâu" },
  { hex: "#C0C0C0", label: "Bạc" },
  { hex: "#9CA3AF", label: "Xám" },
  { hex: "#4B5563", label: "Xám đậm" },
  { hex: "#F5F5DC", label: "Kem" },
];
