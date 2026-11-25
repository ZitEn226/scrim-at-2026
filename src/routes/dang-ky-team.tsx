import { createFileRoute } from "@tanstack/react-router";

import { MAIN_SIGNUP_ID, TeamSignup } from "@/components/reg/TeamSignup";

export const Route = createFileRoute("/dang-ky-team")({
  head: () => ({ meta: [
    { title: "Đăng ký team Custom AT" },
    { name: "description", content: "Đăng ký team Custom AT: tạo tên dài & tên ngắn, chọn khung giờ, rồi gửi code tên thành viên." },
    { property: "og:title", content: "Đăng ký team Custom AT" },
    { property: "og:description", content: "Muốn có tương lai — đăng ký ngay Custom AT." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "referrer", content: "no-referrer" },
  ] }),
  component: () => <TeamSignup collectionId={MAIN_SIGNUP_ID} />,
});
