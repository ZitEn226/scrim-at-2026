import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImagePlus, Loader2, QrCode, Save } from "lucide-react";
import { toast } from "sonner";

import { Panel } from "@/components/AppNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getPayInfoFn, savePayInfoFn } from "@/lib/zalo/bot.functions";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Có lỗi, thử lại.");
type Kind = "custom" | "td";
type PayData = Awaited<ReturnType<typeof getPayInfoFn>>;

const KIND: Record<Kind, { title: string; where: string }> = {
  custom: { title: "QR box Custom", where: "Gửi trong box chính, box ID-MK và khi nhắn riêng bot." },
  td: { title: "QR box tính điểm", where: "Gửi trong box tính điểm, khi gõ /mualuot và khi hết lượt /td." },
};

const readFile = (f: File) => new Promise<string>((ok, bad) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => bad(new Error("Không đọc được ảnh."));
  r.readAsDataURL(f);
});

/** One of the two payment QR codes: on/off, the message and the picture. */
function QrCard({ kind, data, shared, onSaved }: { kind: Kind; data: PayData["custom"]; shared: { keywords: string; cooldown: number }; onSaved: () => void }) {
  const [enabled, setEnabled] = useState(data.enabled);
  const [text, setText] = useState(data.text);
  const [image, setImage] = useState<string>("keep");
  const [preview, setPreview] = useState<string | null>(data.imageUrl);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await savePayInfoFn({ data: {
        kind, enabled, text, image,
        ...(kind === "custom" ? { keywords: shared.keywords.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean), cooldownSec: shared.cooldown } : {}),
      } });
      toast.success("Đã lưu — bot dùng trong vòng 1 phút.");
      setImage("keep");
      onSaved();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5_000_000) { toast.error("Ảnh quá lớn (tối đa 5MB)."); return; }
    const url = await readFile(f);
    setImage(url);
    setPreview(url);
  };
  return (
    <div className="space-y-3 rounded-lg border border-border bg-background/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-lg font-black uppercase"><QrCode className="size-5 text-primary" /> {KIND[kind].title}</h3>
        <label className="flex items-center gap-2 text-xs">{enabled ? "Đang bật" : "Đang tắt"}<Switch checked={enabled} onCheckedChange={setEnabled} aria-label={`Bật ${KIND[kind].title}`} /></label>
      </div>
      <p className="text-xs text-muted-foreground">{KIND[kind].where}</p>
      <div className="flex flex-wrap gap-4">
        <div className="flex w-40 flex-col items-center gap-2">
          <div className="flex size-40 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
            {preview && image !== "none" ? <img src={preview} alt={`Ảnh ${KIND[kind].title}`} className="size-full object-contain" /> : <span className="px-2 text-center text-xs text-muted-foreground">Không gửi ảnh</span>}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary">
            <ImagePlus className="size-4" /> Đổi ảnh QR
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
          <div className="flex gap-2 text-[11px]">
            <button type="button" className="underline text-muted-foreground" onClick={() => { setImage("default"); setPreview(null); }}>Ảnh có sẵn</button>
            <button type="button" className="underline text-muted-foreground" onClick={() => { setImage("none"); setPreview(null); }}>Không ảnh</button>
          </div>
          {image === "default" && <span className="text-[11px] text-muted-foreground">Sẽ dùng ảnh QR có sẵn</span>}
        </div>
        <label className="min-w-56 flex-1 space-y-1">
          <span className="text-[11px] font-semibold uppercase text-muted-foreground">Thông tin gửi kèm (STK, ngân hàng, chủ TK…)</span>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} className="text-sm" />
        </label>
      </div>
      <Button variant="neon" size="sm" disabled={busy} onClick={() => void save()}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Lưu {KIND[kind].title}</Button>
    </div>
  );
}

/** Admin: the two payment QR codes the bot sends (Custom boxes and the scoring box). */
export function PayQrPanel() {
  const q = useQuery({ queryKey: ["pay-info"], queryFn: () => getPayInfoFn() });
  const d = q.data;
  const [keywords, setKeywords] = useState("");
  const [cooldown, setCooldown] = useState(20);
  useEffect(() => { if (d) { setKeywords(d.keywords.join(", ")); setCooldown(d.cooldownSec); } }, [d?.keywords.join(","), d?.cooldownSec]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Panel title="Mã QR thanh toán">
      {!d ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải…</p> : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 text-sm">
            <label className="min-w-56 flex-1 space-y-1">
              <span className="text-[11px] font-semibold uppercase text-muted-foreground">Từ khoá người chơi nhắn để nhận QR (dùng chung 2 loại)</span>
              <Input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="qr, mã, stk" />
            </label>
            <label className="w-40 space-y-1">
              <span className="text-[11px] font-semibold uppercase text-muted-foreground">Chờ giữa 2 lần gửi (giây)</span>
              <Input type="number" min={0} max={600} value={cooldown} onChange={(e) => setCooldown(Math.max(0, Math.min(600, Number(e.target.value) || 0)))} />
            </label>
          </div>
          <p className="text-[11px] text-muted-foreground">Từ khoá và thời gian chờ được lưu khi bấm “Lưu QR box Custom”.</p>
          <div className="grid gap-4 xl:grid-cols-2">
            <QrCard key={`c-${d.custom.image}-${d.custom.text.length}`} kind="custom" data={d.custom} shared={{ keywords, cooldown }} onSaved={() => void q.refetch()} />
            <QrCard key={`t-${d.td.image}-${d.td.text.length}`} kind="td" data={d.td} shared={{ keywords, cooldown }} onSaved={() => void q.refetch()} />
          </div>
        </div>
      )}
    </Panel>
  );
}
