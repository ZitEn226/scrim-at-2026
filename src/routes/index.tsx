import { createFileRoute, redirect } from "@tanstack/react-router";

import { requireAdminRoute } from "@/lib/admin/guard";

// The image studio was removed; the control desk opens on the live tab.
export const Route = createFileRoute("/")({
  beforeLoad: async (ctx) => {
    await requireAdminRoute(ctx);
    throw redirect({ to: "/live" });
  },
  head: () => ({
    meta: [
      { title: "Custom AT Control — Bàn điều khiển giải custom Free Fire" },
      { name: "description", content: "Bàn điều khiển Custom AT: bảng điểm LIVE cho OBS, team đăng ký, bảng vàng tuần, video Shorts và lịch Zalo." },
      { property: "og:title", content: "Custom AT Control — Bàn điều khiển giải custom Free Fire" },
      { property: "og:description", content: "Điều khiển bảng điểm LIVE, team đăng ký, bảng vàng tuần và video Shorts cho Custom AT." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});
