import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { MatchResult } from "./standings";

export type FetchMatchResult = { ok: true; match: MatchResult } | { ok: false; error: string };

/** Looks a MATCH ID up on matchstats.sea.ffesports.com and returns the per-team results. */
export const fetchMatchFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ matchId: z.string().regex(/^\d{6,25}$/, "MATCH ID chỉ gồm chữ số") }))
  .handler(async ({ data }): Promise<FetchMatchResult> => {
    const { fetchMatch, MatchStatsError } = await import("./matchstats.server");
    try {
      return { ok: true, match: await fetchMatch(data.matchId) };
    } catch (error) {
      if (error instanceof MatchStatsError) return { ok: false, error: error.message };
      console.error(error);
      return { ok: false, error: "Không lấy được dữ liệu trận, vui lòng thử lại." };
    }
  });
