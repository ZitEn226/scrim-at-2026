/**
 * Matches an in-game team name to a team saved in the library (logo file name or typed name)
 * when they are not written exactly the same: "FX" ↔ "FX Esports.png", "Bruh-Esports" ↔ "BRUH ESPORTS",
 * "Đội Rồng" ↔ "DOI RONG", "Bruh Esports (BRU)" ↔ "BRU". Only a single unambiguous match is used.
 */

const FILLER = new Set(["ESPORTS", "ESPORT", "ES", "TEAM", "GAMING", "CLUB", "OFFICIAL", "FF", "FREEFIRE", "LOGO", "THE"]);

/** Upper-case ASCII words: diacritics removed, every non letter/digit is a separator. */
export function nameTokens(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "D")
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
}

const core = (tokens: string[]) => {
  const kept = tokens.filter((t) => !FILLER.has(t));
  return (kept.length ? kept : tokens).join("");
};

function score(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const ja = a.join("");
  const jb = b.join("");
  if (ja === jb) return 4;
  const ca = core(a);
  const cb = core(b);
  if (ca.length >= 2 && ca === cb) return 3;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.join("").length >= 2 && short.every((t, i) => long[i] === t)) return 2;
  const shortCore = core(short);
  if (shortCore.length >= 2 && long.includes(shortCore)) return 1;
  return 0;
}

/** The library key that best matches `key`, or null when none (or more than one equally) matches. */
export function matchTeamKey(key: string, library: Iterable<string>): string | null {
  const want = nameTokens(key);
  let best: string | null = null;
  let bestScore = 0;
  let tie = false;
  for (const cand of library) {
    const s = score(want, nameTokens(cand));
    if (s > bestScore) {
      best = cand;
      bestScore = s;
      tie = false;
    } else if (s && s === bestScore && cand !== best) {
      tie = true;
    }
  }
  return bestScore && !tie ? best : null;
}
