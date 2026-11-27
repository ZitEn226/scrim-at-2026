import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/AppNav";
import { RegistrationBoardsAdmin } from "@/components/live/RegistrationBoardsAdmin";
import { requireAdminRoute } from "@/lib/admin/guard";

export const Route = createFileRoute("/logo-bang")({
  beforeLoad: requireAdminRoute,
  head: () => ({ meta: [
    { title: "Logo phòng thường — Custom AT Control" },
    { name: "description", content: "Tạo bảng nhận logo cho phòng Custom AT thường và tải logo từng bảng." },
    { property: "og:title", content: "Logo phòng thường — Custom AT Control" },
    { property: "og:description", content: "Quản lý các bảng nhận logo của phòng Custom AT thường." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: LogoBoardsAdmin,
});

function LogoBoardsAdmin() {
  return <AdminPage kicker="Đăng ký" title="Logo" accent="theo bảng"><RegistrationBoardsAdmin /></AdminPage>;
}
