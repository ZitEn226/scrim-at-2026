import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Extraction } from "@/lib/scoreboard-types";

export type ExtractResult = { ok: true; data: Extraction } | { ok: false; error: string };

export const extractScoreboardFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      image: z
        .string()
        .startsWith("data:image/")
        .max(12_000_000, "Ảnh quá lớn"),
    }),
  )
  .handler(async ({ data }): Promise<ExtractResult> => {
    const { isAdmin } = await import("@/lib/admin/admin-session.server");
    if (!(await isAdmin())) return { ok: false, error: "Bạn cần đăng nhập admin." };
    const { extractScoreboard, ExtractionError } = await import("./extract.server");
    try {
      const result = await extractScoreboard(data.image);
      return { ok: true, data: result };
    } catch (error) {
      if (error instanceof ExtractionError) return { ok: false, error: error.message };
      console.error(error);
      return { ok: false, error: "Không thể đọc bảng điểm lúc này. Vui lòng thử lại." };
    }
  });
