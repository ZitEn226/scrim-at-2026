import mapQuanSu from "@/assets/live/intro/map-quansu.jpg.asset.json";
import mapSaMac from "@/assets/live/intro/map-samac.jpg.asset.json";
import mapTheKy from "@/assets/live/intro/map-theky.jpg.asset.json";
import mapThienDuong from "@/assets/live/intro/map-thienduong.jpg.asset.json";
import sceneQuanSu from "@/assets/live/intro/scene-quansu.jpg.asset.json";
import sceneSaMac from "@/assets/live/intro/scene-samac.jpg.asset.json";
import sceneTheKy from "@/assets/live/intro/scene-theky.jpg.asset.json";
import sceneThienDuong from "@/assets/live/intro/scene-thienduong.jpg.asset.json";
import catalog from "@/lib/live-match/ff-catalog.json";

export interface TodayMap {
  /** match number this map is played in */
  no: number;
  /** first and second word of the Vietnamese map name, drawn on two lines */
  top: string;
  bottom: string;
  /** international (English) map name */
  en: string;
  /** official overhead map (Garena ff.garena.com/vn/maps) */
  overview: string;
  /** official Free Fire loading-screen art of the map */
  scene: string;
  /** optional background framing of the loading-screen art (crops out text printed on it) */
  sceneFit?: { size: string; pos: string };
  /** map theme tag (the intro now uses the live board palette for every map) */
  tone: "jungle" | "paradise" | "desert" | "future";
  /** real Free Fire characters standing in the "TRẬN X" shot (ff-catalog names) */
  chars: [string, string, string];
}

/** The 4 maps of every Custom AT room, in match order. */
export const TODAY_MAPS: TodayMap[] = [
  { no: 1, top: "ĐẢO", bottom: "QUÂN SỰ", en: "BERMUDA", overview: mapQuanSu.url, scene: sceneQuanSu.url, tone: "jungle", chars: ["Alok", "Kelly", "Andrew"] },
  { no: 2, top: "ĐẢO", bottom: "THIÊN ĐƯỜNG", en: "PURGATORY", overview: mapThienDuong.url, scene: sceneThienDuong.url, tone: "paradise", chars: ["Wukong", "Moco", "Hayato"] },
  { no: 3, top: "ĐẢO", bottom: "SA MẠC", en: "KALAHARI", overview: mapSaMac.url, scene: sceneSaMac.url, tone: "desert", chars: ["Skyler", "Dasha", "Jota"] },
  { no: 4, top: "ĐẢO", bottom: "THẾ KỶ", en: "NEXTERRA", overview: mapTheKy.url, scene: sceneTheKy.url, sceneFit: { size: "128%", pos: "12% 8%" }, tone: "future", chars: ["Kairos", "Orion", "Sonia"] },
];

export const mapOf = (no: number): TodayMap => TODAY_MAPS[Math.min(TODAY_MAPS.length, Math.max(1, Math.round(no))) - 1]!;
export const mapName = (m: TodayMap) => `${m.top} ${m.bottom}`;

/** Official character art (cover) by name, from the bundled Free Fire catalog. */
export function charCover(name: string): string | undefined {
  return catalog.chars.find((c) => c.name.toLowerCase() === name.toLowerCase())?.cover;
}

/**
 * Countdown of the waiting screen: 5 minutes before match 1, 3 minutes between matches.
 * `played` = matches already counted.
 */
export const waitSeconds = (played: number) => (played <= 0 ? 300 : 180);

/** Match the waiting screen / intro announces next (null once all 4 are played). */
export const nextMatchNo = (played: number) => (played >= TODAY_MAPS.length ? null : Math.max(1, played + 1));

/** mm:ss of a remaining time in seconds (never negative). */
export function clock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
