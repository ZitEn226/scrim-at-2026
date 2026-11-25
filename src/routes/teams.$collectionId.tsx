import { createFileRoute } from "@tanstack/react-router";

import { TeamSignup } from "@/components/reg/TeamSignup";

export const Route = createFileRoute("/teams/$collectionId")({
  head: () => ({ meta: [
    { title: "Đăng ký team Custom AT — Tên dài, tên ngắn & logo" },
    { name: "description", content: "Gửi tên dài, tên ngắn và logo team, chọn khung giờ custom và xem avatar phải mang trong phòng Custom AT." },
    { property: "og:title", content: "Đăng ký team Custom AT" },
    { property: "og:description", content: "Muốn có tương lai — đăng ký ngay Custom AT. Tạo tên team, chọn khung giờ và gửi code tên thành viên." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "robots", content: "noindex, nofollow" },
    { name: "referrer", content: "no-referrer" },
  ] }),
  component: RegistrationPage,
});

function RegistrationPage() {
  const { collectionId } = Route.useParams();
  return <TeamSignup collectionId={collectionId} />;
}
