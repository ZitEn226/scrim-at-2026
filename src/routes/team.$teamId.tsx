import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { TeamParticipation } from "@/components/live/TeamParticipation";
import { LazyPromoCarousel, WhenVisible } from "@/components/reg/Deferred";
import { RegShell } from "@/components/reg/RegShell";
import { TeamEditForm, type TeamDetails } from "@/components/reg/TeamEditForm";
import { TeamPasswordPanel } from "@/components/reg/TeamPasswordPanel";
import { teamAccessSchema } from "@/lib/live-match/team-sharing";
import { getInvitedTeamFn, saveInvitedTeamFn } from "@/lib/live-match/team-sharing.functions";

export const Route = createFileRoute("/team/$teamId")({
  head: () => ({ meta: [
    { title: "Cập nhật team — Custom AT" },
    { name: "description", content: "Thông tin và logo team tham gia bảng điểm Custom AT." },
    { property: "og:title", content: "Cập nhật team — Custom AT" },
    { property: "og:description", content: "Thông tin và logo team tham gia bảng điểm Custom AT." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
    { name: "referrer", content: "no-referrer" },
  ] }),
  component: TeamPage,
});

function TeamPage() {
  const { teamId } = Route.useParams();
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => { setKey(window.location.hash.slice(1)); }, [teamId]);
  const access = teamAccessSchema.safeParse({ id: teamId, key });
  const team = useQuery({
    queryKey: ["invited-team", teamId, key],
    queryFn: () => { const parsed = teamAccessSchema.parse({ id: teamId, key }); return getInvitedTeamFn({ data: parsed }); },
    enabled: access.success,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const save = async (details: TeamDetails) => {
    if (!access.success) throw new Error("Link không hợp lệ.");
    await saveInvitedTeamFn({ data: { ...access.data, ...details } });
    return (await team.refetch()).data?.members;
  };
  const invalid = key !== null && (!access.success || team.isError);
  return (
    <RegShell kicker="Custom AT · Team profile" title="Thông tin" accent="Team">
      <div className="space-y-8">
        <div>
          {invalid ? <div role="alert" className="rg-panel p-6"><span className="rg-tag">Không hợp lệ</span><p className="mt-4 text-lg">Link không hợp lệ, đã được thu hồi hoặc mật khẩu team đã đổi.</p><Link to="/team-login" className="mt-4 inline-block underline">Đăng nhập lại bằng tên đăng nhập team</Link></div>
            : !team.data ? <div role="status" className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải team…</div>
            : <TeamEditForm key={teamId} initial={team.data} onSave={save} />}
        </div>
        {access.success && team.data && <div><TeamPasswordPanel access={access.data} onKeyChange={(next) => { window.history.replaceState(null, "", `#${next}`); setKey(next); }} /></div>}
        {access.success && team.data && <div><TeamParticipation access={access.data} /></div>}
        <WhenVisible minHeight={200}><LazyPromoCarousel /></WhenVisible>
      </div>
    </RegShell>
  );
}
