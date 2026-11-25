import catalog from "./ff-catalog.json";

/** Free Fire characters, pets and weapons mirrored from ff.garena.com/vn (images on our CDN). */
export type FfChar = (typeof catalog.chars)[number];
export type FfPet = (typeof catalog.pets)[number];
export type FfWeapon = (typeof catalog.weapons)[number];

export const FF_CHARS: FfChar[] = catalog.chars;
export const FF_PETS: FfPet[] = catalog.pets;
export const FF_WEAPONS: FfWeapon[] = catalog.weapons;

const byId = <T extends { id: number }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
const CHARS = byId(FF_CHARS);
const PETS = byId(FF_PETS);
const WEAPONS = byId(FF_WEAPONS);

export const ffChar = (id: number | null | undefined) => (id == null ? undefined : CHARS.get(id));
export const ffPet = (id: number | null | undefined) => (id == null ? undefined : PETS.get(id));
export const ffWeapon = (id: number | null | undefined) => (id == null ? undefined : WEAPONS.get(id));

/** Accent-insensitive search used by the pickers ("long than" finds "Long Thần Arvon"). */
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();

/** Letters and digits only, upper case: "MAG-7" → "MAG7", "Mini Uzi" → "MINIUZI". */
const key = (s: string) => fold(s).replace(/[^a-z0-9]/g, "").toUpperCase();

/**
 * matchstats (English game names) → our catalog (Vietnamese site names).
 * Only names that differ need an entry; the rest match on their letters.
 */
const PET_ALIAS: Record<string, string> = {
  ARVON: "Long Thần Arvon",
  DREKI: "Rồng Dreki",
  BEASTON: "Đấu sĩ khỉ",
  FALCO: "Đại bàng",
  DETECTIVEPANDA: "Thám tử Panda",
  NIGHTPANTHER: "Báo bóng đêm",
  SPIRITFOX: "Hồ ly",
  ROCKIE: "Gấu mèo Rockie",
  AGENTHOP: "Mật vụ thỏ bông",
  SENSEITIG: "Tiểu Hổ",
  ZASIL: "Rồng Thiên Tài Zasil",
  FINN: "Cá Mập Finn",
  KITTY: "Mèo mèo",
  DUCKIE: "Vịt Vàng",
};

const WEAPON_ALIAS: Record<string, string> = {
  VSK: "VSK94",
  KINGFISHER: "Chim bói cá",
  WOODPECKER: "Chim gõ kiến",
  GRENADE: "Lựu đạn",
  SMOKEGRENADE: "Lựu khói",
  FLASHFREEZE: "Lựu choáng băng",
  GLOOGRENADE: "Bom keo",
  PAN: "Chảo",
  SCYTHE: "Lưỡi hái",
  MACHETE: "Đao",
  BAT: "Gậy",
  KATANA: "Katana",
  THROWINGKNIFE: "Phi đao",
  CROSSBOW: "Nỏ",
  UZI: "Mini Uzi",
  MINIUZI: "Mini Uzi",
  CHARGEBUSTER: "Súng sạc",
  TROGUN: "Trogon",
  TROGUNSHOTGUN: "Trogon",
  TROGUNGRENADE: "Trogon",
  BIZON: "PP19",
  PP19BIZON: "PP19",
  GATLING: "Súng máy Gatling",
  MINIGUN: "Súng máy Gatling",
  HANDCANNON: "Pháo cầm tay",
  FLAMETHROWER: "Súng phun lửa",
  DEAGLE: "DESERT EAGLE",
  SCORPION: "SKORP",
  SKORPION: "SKORP",
};

const CHAR_BY_KEY = new Map(FF_CHARS.map((c) => [key(c.name), c]));
const PET_BY_KEY = new Map(FF_PETS.map((p) => [key(p.name), p]));
const WEAPON_BY_KEY = new Map(FF_WEAPONS.map((w) => [key(w.name), w]));

/** "Moco Awaken'Enigma'" → Moco, "J.Biebs Chip" → J.Biebs, "Skyler" → Skyler. */
export function matchChar(name: string | null | undefined): FfChar | undefined {
  if (!name) return undefined;
  const base = name.replace(/['"‘’].*$/, "").replace(/\s+(awaken|awakened|chip)\b.*$/i, "").trim();
  return CHAR_BY_KEY.get(key(base)) ?? CHAR_BY_KEY.get(key(base.split(/\s+/)[0] ?? ""));
}

export function matchPet(name: string | null | undefined): FfPet | undefined {
  if (!name) return undefined;
  const k = key(name);
  const alias = PET_ALIAS[k];
  if (alias) return PET_BY_KEY.get(key(alias));
  return PET_BY_KEY.get(k) ?? FF_PETS.find((p) => key(p.name).includes(k) && k.length >= 4);
}

/** "GoldSVD-Y" → SVD, "M4A1-SUM" → M4A1, "Winchester-III" → Winchester, "VSK" → VSK94. */
export function matchWeapon(name: string | null | undefined): FfWeapon | undefined {
  if (!name) return undefined;
  const clean = name
    .replace(/^gold/i, "")
    .replace(/\(.*$/, "")
    .replace(/[-\s](sum|y|i{1,3}|iv|v)$/i, "")
    .trim();
  const k = key(clean);
  const alias = WEAPON_ALIAS[k];
  return WEAPON_BY_KEY.get(alias ? key(alias) : k) ?? WEAPON_BY_KEY.get(key(name));
}

/** Melee and throwables never take a big weapon slot on the MVP card. */
export const isGun = (w: FfWeapon) => w.type !== "Melee" && w.type !== "Projectiles";
