import { z } from "zod";

export const PROMO_KINDS = { tournament: "Giải đấu", event: "Sự kiện", offer: "Ưu đãi" } as const;
export type PromoKind = keyof typeof PROMO_KINDS;

export const promoInputSchema = z.object({
  id: z.string().uuid().nullable(),
  kind: z.enum(["tournament", "event", "offer"]),
  title: z.string().trim().min(1, "Nhập tên giải / sự kiện").max(120),
  info: z.string().trim().max(2000).default(""),
  formUrl: z.union([z.literal(""), z.string().trim().url("Link form không hợp lệ").max(500).refine((u) => /^https?:\/\//i.test(u), "Link phải bắt đầu bằng http(s)://")]),
  active: z.boolean(),
  sortOrder: z.number().int().min(-1000).max(1000),
  /** New poster as a data URL; null keeps the current one. */
  poster: z.string().max(6_000_000).regex(/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/).nullable(),
  removePoster: z.boolean().default(false),
});
export type PromoInput = z.infer<typeof promoInputSchema>;

export interface Promo {
  id: string;
  kind: PromoKind;
  title: string;
  info: string;
  formUrl: string;
  active: boolean;
  sortOrder: number;
  poster: string | null;
}
