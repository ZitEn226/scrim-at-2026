import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calculator, Download, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { AdminPage, Panel } from "@/components/AppNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { requireAdminRoute } from "@/lib/admin/guard";
import { TDB_H, TDB_W } from "@/lib/scoring/td-board";
import { computeScoresFn, garenaStatusFn, saveGarenaCookieFn } from "@/lib/scoring/td.functions";
import { slotRange } from "@/lib/time-slots/time-slots";
import { useTimeSlots } from "@/lib/time-slots/use-time-slots";

export const Route = createFileRoute("/tinh-diem")({
  beforeLoad: requireAdminRoute,
  head: () => ({ meta: [
    { title: "Tính điểm theo ID game — Custom AT Control" },
    { name: "description", content: "Tính điểm các trận custom trong một khung giờ bằng ID game Free Fire và tạo bảng điểm dọc." },
    { property: "og:title", content: "Tính điểm theo ID game — Custom AT Control" },
    { property: "og:description", content: "Bảng điểm dọc Custom AT theo khung giờ, lấy điểm từ Garena bằng ID game." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: ScoringPage,
});

type Result = Awaited<ReturnType<typeof computeScoresFn>>;
const PREVIEW_W = 420;

function GarenaSession() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["garena-status"], queryFn: () => garenaStatusFn() });
  const [cookie, setCookie] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await saveGarenaCookieFn({ data: { cookie } }); setCookie(""); toast.success("Đã lưu phiên Garena mới."); await qc.invalidateQueries({ queryKey: ["garena-status"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Không lưu được."); } finally { setBusy(false); }
  };
  const s = status.data;
  return (
    <Panel title="Phiên Garena (congdong.ff.garena.vn)">
      <div className="space-y-3 text-sm">
        {status.isLoading ? <p className="text-muted-foreground">Đang kiểm tra…</p>
          : s?.player ? <p>✅ Đang dùng phiên của <b>{s.player.nickName || s.player.accountId}</b> ({s.source === "web" ? "dán trên web" : "khoá bí mật"}).</p>
          : <p className="text-destructive">⚠️ {s?.error ?? "Chưa có phiên Garena — bot chưa tính điểm được."}</p>}
        <label className="block space-y-1 text-xs text-muted-foreground">Dán Cookie mới khi phiên cũ hết hạn (đăng nhập congdong.ff.garena.vn → F12 → Network → chép dòng Cookie)
          <Textarea value={cookie} onChange={(e) => setCookie(e.target.value)} rows={3} className="font-mono text-xs" placeholder="Dán Cookie ở đây — không ai xem lại được sau khi lưu" />
        </label>
        <Button type="button" variant="ghostNeon" onClick={() => void save()} disabled={busy || !cookie.trim()}>{busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Lưu phiên</Button>
      </div>
    </Panel>
  );
}

function ScoringPage() {
  const slots = useTimeSlots();
  const [gameId, setGameId] = useState("");
  const [windowText, setWindowText] = useState("1");
  const [day, setDay] = useState(() => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10));
  const [drop, setDrop] = useState("");
  const [cpr, setCpr] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const run = async () => {
    setBusy("compute"); setResult(null);
    try {
      const r = await computeScoresFn({ data: { gameId: gameId.trim(), window: windowText, day, drop, cpr: cpr.trim() ? Number(cpr) : null } });
      setResult(r);
      if (!r.matches) toast.message("Không tìm thấy trận custom nào của ID này trong khung giờ.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Không tính được điểm."); }
    finally { setBusy(null); }
  };
  const download = async () => {
    if (!result) return;
    setBusy("png");
    try {
      const { svgToPng } = await import("@/lib/scoring/svg-png");
      const a = document.createElement("a");
      a.href = await svgToPng(result.svg, TDB_W, TDB_H);
      a.download = `bang-diem-${result.label.replace(/[^0-9]+/g, "-")}${result.cpr ? `-cpr${result.cpr.target}` : ""}.png`;
      a.click();
    } catch { toast.error("Không tạo được ảnh."); } finally { setBusy(null); }
  };

  return (
    <AdminPage kicker="Zalo · /td" title="Tính điểm" accent="theo ID game" intro="Người chơi gõ /td + ID game trong box tính điểm (hoặc admin trong box ID-MK), chọn khung giờ — bot tự tìm các trận custom của ID đó trên Garena, cộng điểm theo team và gửi ảnh bảng điểm. Trang này tính thử cùng cách đó.">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-6">
          <Panel title="ID game & khung giờ">
            <div className="space-y-3">
              <label className="block space-y-1 text-xs text-muted-foreground">ID game (1 người trong team đã đánh)
                <Input value={gameId} onChange={(e) => setGameId(e.target.value)} placeholder="1234567890" inputMode="numeric" className="max-w-[260px] font-mono" />
              </label>
              <label className="block space-y-1 text-xs text-muted-foreground">Số khung giờ hoặc khung tuỳ chọn (VD: 12h30 14h50)
                <Input value={windowText} onChange={(e) => setWindowText(e.target.value)} className="max-w-[260px]" />
              </label>
              <ol className="grid grid-cols-2 gap-1 text-xs text-muted-foreground sm:grid-cols-4">
                {slots.map((s, i) => <li key={s.code}><button type="button" className="underline-offset-2 hover:underline" onClick={() => setWindowText(String(i + 1))}>{i + 1}. {slotRange(s)}</button></li>)}
              </ol>
              <label className="block space-y-1 text-xs text-muted-foreground">Ngày đánh<Input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="max-w-[200px]" /></label>
              <label className="block space-y-1 text-xs text-muted-foreground">Bỏ trận (tuỳ chọn) — “2” = chỉ bỏ trận 2 · “1,2” = bỏ trận 1 và 2
                <Input value={drop} onChange={(e) => setDrop(e.target.value)} placeholder="để trống = tính hết" className="max-w-[260px]" />
              </label>
              <label className="block space-y-1 text-xs text-muted-foreground">Mốc Champion Rush (tuỳ chọn) — đủ mốc kích hoạt, BOOYAH trận sau vô địch
                <Input value={cpr} onChange={(e) => setCpr(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="VD: 55 · để trống = tính thường" inputMode="numeric" className="max-w-[260px]" />
              </label>
              <Button type="button" variant="neon" onClick={() => void run()} disabled={busy === "compute" || !/^\d{5,15}$/.test(gameId.trim()) || (!!cpr && Number(cpr) < 1)}>{busy === "compute" ? <Loader2 className="animate-spin" /> : <Calculator />} Tính điểm</Button>
            </div>
          </Panel>
          {result && (
            <Panel title={`Kết quả — ${result.matches} trận`}>
              {result.skipped > 0 && <p className="mb-3 text-sm text-destructive">Bỏ qua {result.skipped} trận không đọc được.</p>}
              {result.dropped.length > 0 && <p className="mb-3 text-sm text-muted-foreground">Đã bỏ trận {result.dropped.join(", ")}.</p>}
              {result.cpr && <p className="mb-3 text-sm text-muted-foreground">👑 Champion Rush mốc {result.cpr.target}: {result.cpr.championKey ? `${result.rows.find((r) => r.key === result.cpr?.championKey)?.name ?? result.cpr.championKey} vô địch bằng BOOYAH trận ${result.cpr.championMatch}.` : `${Object.keys(result.cpr.activated).length} đội đã kích hoạt; chờ một đội đã kích hoạt BOOYAH ở trận tiếp theo.`}</p>}
              {!result.rows.length ? <p className="text-sm text-muted-foreground">Không có trận nào trong khung giờ này.</p> : (
                <Button type="button" variant="ghostNeon" onClick={() => void download()} disabled={!!busy}>{busy === "png" ? <Loader2 className="animate-spin" /> : <Download />} Tải ảnh</Button>
              )}
            </Panel>
          )}
          <GarenaSession />
        </div>
        {result && result.rows.length > 0 && (
          <div className="td-preview overflow-hidden rounded-xl border border-border" style={{ width: PREVIEW_W, height: (PREVIEW_W * TDB_H) / TDB_W }}>
            <div style={{ transform: `scale(${PREVIEW_W / TDB_W})`, transformOrigin: "top left", width: TDB_W, height: TDB_H }} dangerouslySetInnerHTML={{ __html: result.svg }} />
          </div>
        )}
      </div>
    </AdminPage>
  );
}
