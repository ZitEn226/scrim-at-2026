import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { AdminPage, Panel } from "@/components/AppNav";
import { AdminAddTeam } from "@/components/live/AdminAddTeam";
import { TeamSharePanel } from "@/components/live/TeamSharePanel";
import { RegistrationBoardsAdmin } from "@/components/live/RegistrationBoardsAdmin";
import { TimeSlotsAdmin } from "@/components/live/TimeSlotsAdmin";
import { requireAdminRoute } from "@/lib/admin/guard";
import { clearEditorForSlot } from "@/lib/live-match/editor-store";

export const Route = createFileRoute("/dang-ky")({
  beforeLoad: requireAdminRoute,
  head: () => ({ meta: [
    { title: "Team đăng ký — Custom AT Control" },
    { name: "description", content: "Mở link đăng ký chung, xem phòng từng khung giờ, thêm team đăng ký qua tin nhắn và xếp team vào khung giờ." },
    { property: "og:title", content: "Team đăng ký — Custom AT Control" },
    { property: "og:description", content: "Quản lý các team đăng ký custom theo từng khung giờ." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: TeamsTab,
});

function TeamsTab() {
  const qc = useQueryClient();
  return (
    <AdminPage kicker="Quản lý đăng ký" title="Team" accent="đăng ký" intro="Mở link đăng ký chung cho các đội, xem và sắp xếp phòng từng khung giờ, thêm đội đăng ký qua tin nhắn riêng.">
      <Panel title="Khung giờ custom">
        <TimeSlotsAdmin />
      </Panel>
      <RegistrationBoardsAdmin initialKind="giai" />
      <Panel title="Thêm team / xếp khung giờ">
        <AdminAddTeam onAdded={() => void qc.invalidateQueries({ queryKey: ["shared-teams"] })} />
      </Panel>
      <Panel title="Link đăng ký & phòng từng khung giờ">
        <TeamSharePanel onSlotReset={(slot) => { void clearEditorForSlot(slot).then((done) => done && toast.info(`Bảng điểm LIVE đang ở khung ${slot} cũng đã được làm mới cho mọi admin.`)).catch(() => undefined); }} />
      </Panel>
    </AdminPage>
  );
}
