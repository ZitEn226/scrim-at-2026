import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, Copy, Eye, EyeOff, Loader2, RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";

import { Panel } from "@/components/AppNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSiteOrigin } from "@/lib/obs-origin";
import { cn } from "@/lib/utils";
import { getBotStatusFn, rotateBotKeyFn, saveAdminIdsFn } from "@/lib/zalo/bot.functions";

const copy = (text: string, what: string) => navigator.clipboard.writeText(text).then(() => toast.success(`Đã sao chép ${what}.`), () => toast.error("Không sao chép được, hãy bôi đen để copy."));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Có lỗi, thử lại.");

function CopyCmd({ cmd, label }: { cmd: string; label: string }) {
  return (
    <div className="mt-1 flex gap-1">
      <Input readOnly value={cmd} className="font-mono text-xs" aria-label={label} onFocus={(e) => e.currentTarget.select()} />
      <Button variant="ghostNeon" size="icon" aria-label={`Sao chép: ${label}`} onClick={() => void copy(cmd, label.toLowerCase())}><Copy /></Button>
    </div>
  );
}

/** Bot heartbeat, the bot key, admin Zalo IDs and the install commands for Mac / Windows VPS / Ubuntu VPS. */
export function BotConnection() {
  const origin = useSiteOrigin();
  const status = useQuery({ queryKey: ["bot-status"], queryFn: () => getBotStatusFn(), refetchInterval: 15_000 });
  const d = status.data;
  const [show, setShow] = useState(false);
  const [ids, setIds] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => { if (d) setIds(d.adminIds.join(", ")); }, [d?.adminIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const online = d?.lastSeenAt ? Date.now() - new Date(d.lastSeenAt).getTime() < 2 * 60_000 : false;

  const run = async (what: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(what);
    try { await fn(); toast.success(ok); void status.refetch(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };

  return (
    <Panel title="1 · Kết nối bot">
      {!d ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải…</p> : (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("size-2.5 rounded-full", online ? "bg-primary shadow-neon" : "bg-muted-foreground/40")} />
            <Bot className="size-4 text-primary" />
            <b>{online ? `Bot đang chạy${d.botAccount ? ` — tài khoản ${d.botAccount}` : ""}` : "Bot chưa chạy"}</b>
            {d.lastSeenAt && !online && <span className="text-xs text-muted-foreground">(lần cuối thấy bot: {new Date(d.lastSeenAt).toLocaleString("vi-VN")})</span>}
          </div>

          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase text-muted-foreground">Mã bot (dán vào máy chạy bot khi cài)</span>
            <div className="flex gap-1.5">
              <Input readOnly value={show ? d.botKey : "•".repeat(24)} className="font-mono text-xs" aria-label="Mã bot" />
              <Button variant="ghostNeon" size="icon" aria-label={show ? "Ẩn mã" : "Hiện mã"} onClick={() => setShow((v) => !v)}>{show ? <EyeOff /> : <Eye />}</Button>
              <Button variant="ghostNeon" size="icon" aria-label="Sao chép mã bot" onClick={() => void copy(d.botKey, "mã bot")}><Copy /></Button>
              <Button variant="ghostNeon" size="icon" aria-label="Đổi mã bot" disabled={!!busy} onClick={() => { if (confirm("Đổi mã bot? Bot đang chạy sẽ ngừng cho tới khi bạn chạy lại lệnh cài và dán mã mới.")) void run("rotate", () => rotateBotKeyFn(), "Đã đổi mã bot."); }}><RefreshCw /></Button>
            </div>
            <p className="text-[11px] text-muted-foreground">Không gửi mã này cho ai, không chụp màn hình đăng lên nhóm. Lộ mã thì bấm nút đổi mã.</p>
          </div>

          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase text-muted-foreground">ID Zalo của admin (cách nhau bằng dấu phẩy)</span>
            <div className="flex gap-1.5">
              <Input value={ids} onChange={(e) => setIds(e.target.value)} placeholder="VD: 1234567890123456789, 9876543210987654321" />
              <Button variant="neon" size="sm" disabled={!!busy} onClick={() => void run("ids", () => saveAdminIdsFn({ data: { adminIds: ids.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean) } }), "Đã lưu — bot dùng trong vòng 1 phút.")}>{busy === "ids" ? <Loader2 className="animate-spin" /> : <Save />} Lưu</Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Trưởng nhóm và phó nhóm của box đã tự được coi là admin. Chỉ cần điền thêm người <b>không</b> phải trưởng/phó nhóm mà vẫn được reply bill, gõ lệnh admin. Lấy ID: người đó nhắn riêng cho bot chữ <code>/id</code>, bot trả về dòng “Zalo: …”.
            </p>
          </div>

          <details className="rounded-lg border border-border bg-background/40 p-3">
            <summary className="cursor-pointer font-display text-sm font-bold uppercase">Cài bot (làm 1 lần) — bấm để mở</summary>
            <div className="mt-3 space-y-4 text-xs">
              <p className="text-muted-foreground">Cần: 1 tài khoản Zalo phụ làm bot, và 1 máy chạy 24/7 (VPS). Bấm Publish web trước, lệnh cài mới tải được. Chọn đúng loại máy của bạn:</p>
              <div>
                <b className="font-display text-sm uppercase">VPS Windows (vào bằng Remote Desktop)</b>
                <ol className="mt-1 list-decimal space-y-1 pl-5">
                  <li>Trên máy bạn mở <b>Remote Desktop Connection</b> (Windows) hoặc app <b>Windows App</b> (Mac). Nhập IP VPS, tài khoản <code>Administrator</code>, mật khẩu VPS.</li>
                  <li>Trong VPS mở <b>Chrome</b>, dán địa chỉ dưới đây vào thanh địa chỉ để tải file <code>cai-bot.cmd</code>:<CopyCmd cmd={`${origin}/cai-bot/cai-bot.cmd`} label="Địa chỉ tải file cài cho VPS Windows" /></li>
                  <li>Bấm đúp file vừa tải. Chrome hỏi thì bấm <b>Giữ lại</b>; Windows hiện màn xanh thì bấm <b>Thông tin thêm (More info) → Vẫn chạy (Run anyway)</b> → <b>Có (Yes)</b>.</li>
                  <li>Cửa sổ đen hiện “Dan Ma bot”: bấm chuột phải để dán Mã bot ở trên → Enter.</li>
                  <li>Trình duyệt tự mở trang mã QR (hoặc tự mở <code>http://localhost:3939</code>). Lấy điện thoại đang đăng nhập Zalo của <b>tài khoản bot</b> → Zalo → biểu tượng quét QR → quét → bấm <b>Đăng nhập</b>.</li>
                  <li>Thư mục <code>C:\custom-at-bot</code>: bấm đúp <code>xem-log.cmd</code> để xem bot đang làm gì, <code>khoi-dong-lai.cmd</code> để khởi động lại, <code>dang-nhap-lai.cmd</code> để quét QR lại. Bot tự chạy lại khi VPS khởi động lại.</li>
                  <li>Cách khác: mở <b>PowerShell</b> bằng chuột phải → <b>Chạy với quyền quản trị (Run as administrator)</b>, dán lệnh:<CopyCmd cmd={`[Net.ServicePointManager]::SecurityProtocol='Tls12'; irm ${origin}/cai-bot/install.ps1 | iex`} label="Lệnh cài cho VPS Windows" /></li>
                </ol>
              </div>
              <div>
                <b className="font-display text-sm uppercase">VPS Ubuntu (vào bằng ssh)</b>
                <ol className="mt-1 list-decimal space-y-1 pl-5">
                  <li>Máy bạn mở <b>Terminal</b> (Mac) hoặc <b>PowerShell</b> (Windows), gõ <code>ssh root@IP-VPS</code>, gõ <code>yes</code> nếu được hỏi, nhập mật khẩu (gõ không hiện chữ là bình thường).</li>
                  <li>Dán lệnh này rồi Enter, khi được hỏi thì dán Mã bot:<CopyCmd cmd={`curl -fsSL ${origin}/cai-bot/install.sh | bash`} label="Lệnh cài cho VPS Ubuntu" /></li>
                  <li>Mở <code>http://IP-VPS:3939</code> trên máy bất kỳ, dùng Zalo của tài khoản bot quét QR.</li>
                  <li>Xem bot: <code>pm2 logs custom-at-bot</code> · khởi động lại: <code>pm2 restart custom-at-bot</code> · gõ <code>exit</code> để thoát, bot vẫn chạy.</li>
                </ol>
              </div>
              <div>
                <b className="font-display text-sm uppercase">Mac (chạy thử trên máy bạn)</b>
                <ol className="mt-1 list-decimal space-y-1 pl-5">
                  <li>Nhấn <code>Command + Space</code>, gõ <code>Terminal</code>, Enter. Dán lệnh rồi Enter, nhập mật khẩu máy nếu hỏi, dán Mã bot:<CopyCmd cmd={`curl -fsSL ${origin}/cai-bot/install-mac.sh | bash`} label="Lệnh cài trên Mac" /></li>
                  <li>Quét QR ở <code>http://localhost:3939</code>. Mac phải cắm sạc và không ngủ thì bot mới chạy.</li>
                </ol>
              </div>
              <p className="text-muted-foreground"><b>Cập nhật bot</b> (mỗi khi web có bản mới): chạy lại đúng lệnh/file cài ở trên — mã bot và phiên đăng nhập Zalo được giữ nguyên. Không mở Zalo Web/Zalo PC bằng tài khoản bot (bot sẽ bị đá ra). Không chạy 2 bot cùng 1 tài khoản.</p>
            </div>
          </details>
        </div>
      )}
    </Panel>
  );
}
