import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

import { AdminPage, Panel } from "@/components/AppNav";
import { AdminTeamEditor } from "@/components/live/AdminTeamEditor";
import { requireAdminRoute } from "@/lib/admin/guard";

export const Route = createFileRoute("/sua-team")({
  beforeLoad: requireAdminRoute,
  head: () => ({ meta: [
    { title: "Sửa thông tin team — Custom AT Control" },
    { name: "description", content: "Admin sửa tên, logo, thành viên và mật khẩu của bất kỳ team nào đã đăng ký Custom AT." },
    { property: "og:title", content: "Sửa thông tin team — Custom AT Control" },
    { property: "og:description", content: "Sửa tên, logo và thành viên của team đã đăng ký." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: EditTeamsTab,
});

function EditTeamsTab() {
  const qc = useQueryClient();
  return (
    <AdminPage kicker="Thông tin team" title="Sửa" accent="team" intro="Tìm team, sửa tên dài, tên ngắn, logo, 5 thành viên (ảnh, ID game) hoặc xoá mật khẩu team. Bảng điểm tự dùng thông tin mới.">
      <Panel title="Danh sách team">
        <AdminTeamEditor onSaved={() => void qc.invalidateQueries({ queryKey: ["shared-teams"] })} />
      </Panel>
    </AdminPage>
  );
}
