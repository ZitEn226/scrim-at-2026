import { createOpenAI } from "@ai-sdk/openai";
import { NoObjectGeneratedError, Output, streamText } from "ai";

import { extractionSchema, type Extraction } from "@/lib/scoreboard-types";
import { createLovableAiGatewayRunIdFetch } from "./run-id.server";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";
const MODEL = "openai/gpt-6-astra";

const INSTRUCTIONS = `You read Free Fire tournament scoreboard images (Vietnamese or English) and extract the data exactly as printed.

Rules:
- teams: every team row that has a name, in the order shown (rank 1 first). Skip empty rows. Copy names exactly (keep capitalization, Vietnamese diacritics, spaces).
  - booyah = number in the BOOYAH / BOOYAH! column (0 if blank).
  - kills = number in the KILLS / KILL / HẠ GỤC column.
  - points = total points column (TỔNG / TOTAL / POINTS / ĐIỂM).
  - logoBox = bounding box of that team's small logo image in the LOGO column, as fractions of the full image width/height (x,y = top-left corner, w,h = size, all between 0 and 1). Use null if the row has no logo column. Return the box even if the logo slot looks empty.
- matches: one entry per GAME / TRẬN / MAP card in order (max 4). winner = the team name written on that card (the booyah team of that game) or null.
- mvp: the MVP / MVP KILL section. player = player in-game name, team = team name, kills = kill count, damage = damage number. If two unlabeled numbers appear, the smaller one is kills and the larger one is damage. avatarBox = bounding box (fractions) of the MVP picture/logo, or null. Use null for anything not shown.
- date: the match date if printed, formatted dd/mm/yyyy, else null.
Never invent data.`;

export class ExtractionError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function statusOf(error: unknown): number | undefined {
  if (error && typeof error === "object") {
    const e = error as { statusCode?: number; status?: number; cause?: unknown };
    if (typeof e.statusCode === "number") return e.statusCode;
    if (typeof e.status === "number") return e.status;
    if (e.cause) return statusOf(e.cause);
  }
  return undefined;
}

export async function extractScoreboard(imageDataUrl: string): Promise<Extraction> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new ExtractionError("Thiếu cấu hình AI (LOVABLE_API_KEY).", 401);

  const runIdFetch = createLovableAiGatewayRunIdFetch();
  const provider = createOpenAI({
    baseURL: GATEWAY_URL,
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: runIdFetch.fetch,
  });

  try {
    const result = streamText({
      model: provider.responses(MODEL),
      instructions: INSTRUCTIONS,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Extract all scoreboard data from this image." },
            {
              type: "file",
              data: new URL(imageDataUrl),
              mediaType: imageDataUrl.slice(5, imageDataUrl.indexOf(";")) || "image/jpeg",
            },
          ],
        },
      ],
      output: Output.object({ schema: extractionSchema }),
      providerOptions: {
        openai: {
          forceReasoning: true,
          reasoningEffort: "low",
          reasoningSummary: "auto",
          store: false,
          include: ["reasoning.encrypted_content"],
        },
      },
    });
    const output = await result.output;
    return output;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      throw new ExtractionError("AI không đọc được bảng điểm này. Hãy thử ảnh rõ hơn.", 422);
    }
    const status = statusOf(error);
    console.error("extractScoreboard failed", status, error);
    if (status === 402)
      throw new ExtractionError("Đã hết lượt dùng AI của workspace. Vui lòng nạp thêm credits.", 402);
    if (status === 429)
      throw new ExtractionError("AI đang quá tải, vui lòng thử lại sau ít phút.", 429);
    if (status === 403)
      throw new ExtractionError("Workspace chưa được phép dùng AI (giới hạn hoặc quyền truy cập).", 403);
    if (status === 400)
      throw new ExtractionError("Ảnh không hợp lệ hoặc quá lớn. Hãy thử ảnh khác.", 400);
    throw new ExtractionError("Không thể đọc bảng điểm lúc này. Vui lòng thử lại.", status ?? 500);
  }
}
