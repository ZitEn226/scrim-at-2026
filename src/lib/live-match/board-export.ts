import { LIVE_MATCHES } from "./standings";

/** Restored results are eligible too; saving images never depends on a local fetch. */
export function shouldSaveBoardImages(hydrated: boolean, played: number, slot: string | null, signature: string, savedSignature: string) {
  return hydrated && played >= LIVE_MATCHES && Boolean(slot) && signature !== savedSignature;
}