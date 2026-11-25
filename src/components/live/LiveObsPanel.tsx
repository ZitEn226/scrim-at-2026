import { useEffect, useState } from "react";
import { Check, Copy, Crown, ExternalLink, Link2, Loader2, PlugZap, Radio, RefreshCw, Unlink } from "lucide-react";
import { toast } from "sonner";

import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { isFinal, type BoardView } from "@/lib/live-match/board";
import { createLiveStandingsFn, updateLiveStandingsFn, type ReplayScene } from "@/lib/live-match/live-standings.functions";
import { chainCountdown, type ShowScene } from "@/lib/live/show-director";
import { probeObs } from "@/lib/live/obs-control";
import { waitSeconds } from "@/lib/live/today-maps";
import { sequenceSeconds } from "./LiveBoard";
import { PUBLISHED_ORIGIN, overlayOrigin } from "@/lib/obs-origin";
import { cn } from "@/lib/utils";

import { WaitIntroPanel } from "./WaitIntroPanel";

const STORAGE_KEY = "live-standings-obs-link";
const WS_PASS_KEY = "obs-ws-password";
/** OBS scene names this device puts in the link (device-local, like the password) */
const SCENES_KEY = "obs-scene-names";
interface ObsScenes {
  show: string;
  game: string;
  source: string;
}
const NO_SCENES: ObsScenes = { show: "", game: "", source: "" };

/** waiting-screen length the admin picked between matches (same saved setting as the waiting panel) */
function chainWaitSeconds(played: number): number {
  try {
    const raw = localStorage.getItem("live-wait-prefs");
    const p = raw ? (JSON.parse(raw) as { first?: number; between?: number }) : {};
    const v = played <= 0 ? p.first : p.between;
    return typeof v === "number" && v > 0 ? v : waitSeconds(played);
  } catch {
    return waitSeconds(played);
  }
}

/** The all-in-one link with this device's OBS settings riding along. */
export function obsShowUrl(origin: string, id: string, pass: string, scenes: ObsScenes): string {
  const q = new URLSearchParams();
  if (pass.trim()) q.set("obspw", pass.trim());
  if (scenes.show.trim()) q.set("obsshow", scenes.show.trim());
  if (scenes.game.trim()) q.set("obsgamescene", scenes.game.trim());
  if (scenes.source.trim()) q.set("obsgame", scenes.source.trim());
  const s = q.toString();
  return `${origin}/obs-show/${id}${s ? `?${s}` : ""}`;
}

const ON_AIR_LABEL: Record<ShowScene, string> = { board: "bảng điểm", wait: "màn chờ", intro: "intro", live: "bảng điểm live", off: "ẩn (hiện game)" };

interface LiveLink {
  id: string;
  editKey: string;
}

export function savedLink(): LiveLink | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LiveLink) : null;
  } catch {
    return null;
  }
}

/**
 * Tells the OBS overlay to replay with the stinger — the whole show, or from one scene on.
 * Resolves false when no OBS link was made on this device or the request failed.
 */
export async function replayOnObs(scene?: ReplayScene): Promise<boolean> {
  const link = savedLink();
  if (!link) return false;
  const res = await updateLiveStandingsFn({ data: { id: link.id, editKey: link.editKey, replay: true, replayScene: scene } }).catch(() => null);
  return !!res?.ok;
}

/**
 * "Phát trọn bộ": the all-in-one OBS link plays the latest match's BOOYAH → match MVP → match table →
 * overall table → top-5 MVP, then by itself the waiting screen (default countdown), the next map
 * intro, and finally hides so the game shows. False when this device has no OBS link.
 */
export async function playChainOnObs(view: BoardView): Promise<boolean> {
  const link = savedLink();
  if (!link) return false;
  // the countdown covers the board sequence, then the waiting time picked in "Màn chờ"
  const countdown = chainCountdown(sequenceSeconds(view), chainWaitSeconds(view.played));
  const res = await updateLiveStandingsFn({ data: { id: link.id, editKey: link.editKey, show: "board", replay: true, chain: true, countdown } }).catch(() => null);
  return !!res?.ok;
}

/** True when an OBS link was made on this device. */
export const hasObsLink = () => !!savedLink();

/** Creates a fixed OBS link for the live standings board and pushes every change to it. */
export function LiveObsPanel({ view }: { view: BoardView }) {
  const [link, setLink] = useState<LiveLink | null>(null);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [syncedAt, setSyncedAt] = useState<Date | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState(PUBLISHED_ORIGIN);
  const [onAir, setOnAir] = useState<ShowScene | null>(null);
  const [wsPass, setWsPass] = useState("");
  const [scenes, setScenes] = useState<ObsScenes>(NO_SCENES);
  const [probe, setProbe] = useState<{ busy: boolean; msg: string; ok: boolean; scenes: string[]; sources: string[] }>({ busy: false, msg: "", ok: false, scenes: [], sources: [] });

  useEffect(() => {
    setOrigin(overlayOrigin());
    setWsPass(localStorage.getItem(WS_PASS_KEY) ?? "");
    try {
      const raw = localStorage.getItem(SCENES_KEY);
      if (raw) setScenes({ ...NO_SCENES, ...(JSON.parse(raw) as Partial<ObsScenes>) });
    } catch {
      /* ignore */
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setLink(JSON.parse(raw) as LiveLink);
    } catch {
      /* ignore */
    }
  }, []);

  // one Browser Source for everything: board, waiting screen, intro — switched from this page
  // the OBS WebSocket password rides in the link so the OBS page can shrink the game into the BOOYAH frame
  const url = link ? obsShowUrl(origin, link.id, wsPass, scenes) : "";
  const saveScenes = (p: Partial<ObsScenes>) =>
    setScenes((cur) => {
      const next = { ...cur, ...p };
      try {
        localStorage.setItem(SCENES_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  const testObs = async () => {
    setProbe((p) => ({ ...p, busy: true, msg: "" }));
    const r = await probeObs(4455, wsPass.trim());
    if (r.ok) {
      setProbe({ busy: false, ok: true, scenes: r.scenes, sources: r.sources, msg: `Đã kết nối OBS · ${r.scenes.length} cảnh · đang phát: ${r.current}` });
      if (!scenes.show && r.current) saveScenes({ show: r.current });
    } else setProbe({ busy: false, ok: false, scenes: [], sources: [], msg: r.reason });
  };
  const saveWsPass = (v: string) => {
    setWsPass(v);
    try {
      if (v.trim()) localStorage.setItem(WS_PASS_KEY, v.trim());
      else localStorage.removeItem(WS_PASS_KEY);
    } catch {
      /* ignore */
    }
  };

  const forget = () => {
    localStorage.removeItem(STORAGE_KEY);
    setLink(null);
    setStatus("idle");
  };

  const create = async () => {
    setCreating(true);
    try {
      const res = await createLiveStandingsFn({ data: { data: view } });
      const next = { id: res.id, editKey: res.editKey };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setLink(next);
      setStatus("synced");
      setSyncedAt(new Date());
      toast.success("Đã tạo link OBS cho bảng điểm LIVE!");
    } catch (e) {
      console.error(e);
      toast.error("Không tạo được link OBS, vui lòng thử lại.");
    } finally {
      setCreating(false);
    }
  };

  // push every change to the overlay (debounced)
  useEffect(() => {
    if (!link) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setStatus("syncing");
      try {
        const res = await updateLiveStandingsFn({ data: { id: link.id, editKey: link.editKey, data: view } });
        if (cancelled) return;
        if (!res.ok) {
          setStatus("error");
          if (res.reason === "forbidden") {
            toast.error("Link OBS cũ không còn dùng được, hãy tạo link mới.");
            forget();
          }
          return;
        }
        setStatus("synced");
        setSyncedAt(new Date());
      } catch (e) {
        console.error(e);
        if (!cancelled) setStatus("error");
      }
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [view, link]);

  const replay = async (scene?: ReplayScene) => {
    if (!link) return;
    if (await replayOnObs(scene)) {
      setOnAir("board");
      toast.success(scene === "champion" || scene === "recap" ? "OBS sẽ phát lại BOOYAH từng trận rồi CHAMPION trong vài giây." : "OBS sẽ phát lại chuyển cảnh trong vài giây.");
    } else toast.error("Không gửi được lệnh phát lại.");
  };
  const final = isFinal(view);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Không sao chép được, hãy bôi đen link để copy.");
    }
  };

  return (
    <div className="ad-panel p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide">
          <Radio className="size-5 text-primary" /> Gắn lên OBS
        </h3>
        {link && (
          <span className={cn("flex items-center gap-1.5 text-xs", status === "error" ? "text-destructive" : "text-muted-foreground")}>
            {status === "syncing" && <Loader2 className="size-3 animate-spin" />}
            {status === "syncing"
              ? "Đang cập nhật…"
              : status === "error"
                ? "Lỗi cập nhật"
                : syncedAt
                  ? `Đã cập nhật ${syncedAt.toLocaleTimeString("vi-VN")}`
                  : "Sẵn sàng"}
          </span>
        )}
      </div>
      {!link ? (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            Tạo một link cố định để dán vào OBS. Mỗi lần bạn thêm MATCH ID hay sửa gì ở đây, OBS tự cập nhật bảng điểm.
          </p>
          <Button variant="neon" size="lg" className="w-full" onClick={create} disabled={creating}>
            {creating ? <Loader2 className="animate-spin" /> : <Link2 />} Tạo link OBS
          </Button>
        </>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase text-muted-foreground">
            <span>Link OBS tất cả trong 1 (bảng điểm + màn chờ + intro)</span>
            {onAir && (
              <span className="flex items-center gap-1.5 rounded-full bg-primary/15 px-2 py-0.5 text-primary">
                <span className="size-2 animate-pulse rounded-full bg-primary" />
                OBS: {ON_AIR_LABEL[onAir]}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Link OBS tất cả trong 1"
              className="h-10 min-w-0 flex-1 rounded-md border border-primary/40 bg-background px-3 font-mono text-xs text-foreground"
            />
            <Button variant="neon" onClick={copy} aria-label="Sao chép link">
              {copied ? <Check /> : <Copy />}
            </Button>
            <Button variant="ghostNeon" asChild aria-label="Mở thử">
              <a href={url} target="_blank" rel="noreferrer">
                <ExternalLink />
              </a>
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghostNeon" onClick={() => replay()}>
              <RefreshCw /> Phát bảng điểm
            </Button>
            <Button variant="neon" onClick={() => replay(view.recap.length ? "recap" : "champion")} disabled={!final} title={final ? undefined : "Có sau khi đủ 4 trận"}>
              <Crown /> Phát lại CHAMPION
            </Button>
            <Button variant="ghost" className="col-span-2" onClick={forget}>
              <Unlink /> Bỏ link này
            </Button>
          </div>
          <WaitIntroPanel view={view} link={link} origin={origin} onAir={setOnAir} />
          <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
            <li>
              OBS → ô <b className="text-foreground">Nguồn (Sources)</b> → dấu <b className="text-foreground">+</b> → <b className="text-foreground">Trình duyệt (Browser)</b> → OK, dán <b className="text-foreground">link tất cả trong 1</b> ở trên vào ô URL. Kéo nguồn này lên <b className="text-foreground">trên cùng</b> (trên game/camera). Chỉ làm 1 lần.
            </li>
            <li>
              Chiều rộng (Width) <b className="text-foreground">1920</b>, Chiều cao (Height) <b className="text-foreground">1080</b>, FPS 60 (máy yếu để 30), tích <b className="text-foreground">Điều khiển âm thanh qua OBS (Control audio via OBS)</b>.
            </li>
            <li>
              Tích <b className="text-foreground">Làm mới trình duyệt khi cảnh hoạt động (Refresh browser when scene becomes active)</b> nếu chỉ dùng 1 cảnh (dùng 2 cảnh thì bỏ tích). Bỏ tích <b className="text-foreground">Tắt nguồn khi không hiển thị (Shutdown source when not visible)</b>.
            </li>
            <li>
              Sau đó mọi thứ bấm trên web: <b className="text-foreground">Phát bảng điểm</b> (phát lại chuyển cảnh), <b className="text-foreground">Phát màn chờ</b>, <b className="text-foreground">Phát intro</b>, <b className="text-foreground">Ẩn lớp phủ</b> — OBS tự đổi theo sau 1–2 giây, không cần bấm gì bên OBS. "Chuyển cảnh" ở bảng xem trước cũng vậy (phải dùng link OBS tạo trên chính máy này).
            </li>
            <li>Link chỉ chạy sau khi bạn bấm Publish web.</li>
          </ol>
          <details className="rounded-lg border border-primary/30 p-3 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-display text-sm font-bold uppercase text-foreground">Thu nhỏ màn game vào khung BOOYAH (làm 1 lần)</summary>
            <p className="mt-2">
              Sau mỗi trận, bảng mở bằng màn BOOYAH: game thu nhỏ vào khung bên phải, xung quanh là logo, khung giờ, slogan và đội thắng. Để OBS tự thu nhỏ game:
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                OBS → <b className="text-foreground">Công cụ → Cài đặt máy chủ WebSocket (Tools → WebSocket Server Settings)</b> → tích <b className="text-foreground">Bật máy chủ WebSocket (Enable WebSocket server)</b>, cổng để <b className="text-foreground">4455</b>.
              </li>
              <li>
                Bấm <b className="text-foreground">Hiện thông tin kết nối (Show Connect Info)</b> → sao chép <b className="text-foreground">Mật khẩu máy chủ (Server Password)</b> → dán vào ô dưới đây → bấm <b className="text-foreground">Kiểm tra</b>.
              </li>
              <li>
                Bấm copy link ở trên lần nữa và dán lại vào nguồn Browser trong OBS (link mới có kèm mật khẩu).
              </li>
              <li>Nguồn game (Chụp trò chơi / Chụp cửa sổ / Thiết bị quay video) phải nằm cùng cảnh, dưới nguồn Trình duyệt. Hết màn BOOYAH, game tự về lại toàn màn hình.</li>
            </ol>
            <input
              type="password"
              value={wsPass}
              onChange={(e) => saveWsPass(e.target.value)}
              placeholder="Server Password của OBS"
              aria-label="Mật khẩu WebSocket của OBS"
              autoComplete="off"
              className="mt-3 h-10 w-full rounded-md border border-primary/40 bg-background px-3 font-mono text-xs text-foreground"
            />
            <p className="mt-2">Chưa làm bước này thì bảng vẫn chạy bình thường, chỉ là game không thu nhỏ mà hiện qua khung (bị cắt bớt viền). Đừng gửi link có mật khẩu cho người khác.</p>
            <div className="mt-3 space-y-2 rounded-md border border-primary/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="font-display text-sm uppercase text-foreground">Kiểm tra OBS trên máy này</b>
                <Button variant="ghostNeon" size="sm" onClick={() => void testObs()} disabled={probe.busy}>
                  {probe.busy ? <Loader2 className="animate-spin" /> : <PlugZap />} Kiểm tra
                </Button>
              </div>
              {probe.msg && <p className={probe.ok ? "text-primary" : "text-destructive"}>{probe.msg}</p>}
              <p>
                Nếu bạn để game và lớp phủ ở <b className="text-foreground">2 cảnh khác nhau</b> trong OBS, chọn tên 2 cảnh dưới đây: web sẽ tự chuyển OBS sang cảnh lớp phủ khi phát BOOYAH / bảng / màn chờ / intro và tự về cảnh game khi xong. Để trống nếu bạn chỉ dùng 1 cảnh (không cần chuyển).
              </p>
              <SceneField label="Cảnh lớp phủ (bảng điểm, màn chờ, intro)" value={scenes.show} options={probe.scenes} onChange={(v) => saveScenes({ show: v })} />
              <SceneField label="Cảnh game (khi hiện game)" value={scenes.game} options={probe.scenes} onChange={(v) => saveScenes({ game: v })} />
              <SceneField label="Nguồn game để thu nhỏ (để trống = tự tìm)" value={scenes.source} options={probe.sources} onChange={(v) => saveScenes({ source: v })} />
              <p>
                Dùng 2 cảnh thì: thêm nguồn Browser này vào <b className="text-foreground">cả 2 cảnh</b> (Add → Browser → <b className="text-foreground">Add Existing</b>), cảnh lớp phủ phải có cả nguồn game bên dưới, và <b className="text-foreground">bỏ tick</b> "Refresh browser when scene becomes active". Đổi cài đặt xong nhớ copy lại link vào OBS.
              </p>
            </div>
          </details>
          <details className="rounded-lg border border-primary/30 p-3 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-display text-sm font-bold uppercase text-foreground">Không nghe tiếng trên live?</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                Chuột phải nguồn Trình duyệt → <b className="text-foreground">Thuộc tính (Properties)</b> → tích <b className="text-foreground">Điều khiển âm thanh qua OBS (Control audio via OBS)</b> → OK. Không tích thì tiếng chỉ ra loa máy, không vào live.
              </li>
              <li>
                Trong <b className="text-foreground">Bộ trộn âm thanh (Audio Mixer)</b> sẽ có thanh mang tên nguồn này: bật loa (không tắt tiếng), kéo mức lên khoảng -6 dB.
              </li>
              <li>
                Muốn tự nghe khi đang live: ⚙ trong Bộ trộn âm thanh → <b className="text-foreground">Thuộc tính âm thanh nâng cao (Advanced Audio Properties)</b> → Giám sát âm thanh = <b className="text-foreground">Giám sát và xuất (Monitor and Output)</b>.
              </li>
              <li>
                Cùng cửa sổ đó, cột <b className="text-foreground">Rãnh (Tracks)</b> phải tích đúng rãnh đang phát lên live (thường là 1).
              </li>
              <li>Link có <b className="text-foreground">?sound=0</b> là tắt tiếng; dùng <b className="text-foreground">?vol=80</b> để chỉnh mức 0–100.</li>
            </ol>
          </details>
          <details className="rounded-lg border border-primary/30 p-3 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-display text-sm font-bold uppercase text-foreground">Hiệu ứng bị đứng trên Windows / Mac?</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                OBS → <b className="text-foreground">Thiết lập → Nâng cao → Nguồn (Settings → Advanced → Sources)</b> → tích <b className="text-foreground">Bật tăng tốc phần cứng cho nguồn trình duyệt (Enable Browser Source Hardware Acceleration)</b>, rồi khởi động lại OBS.
              </li>
              <li>Cập nhật OBS bản mới (31 trở lên) và driver card màn hình.</li>
              <li>
                Bảng điểm tự bật <b className="text-foreground">chế độ mượt</b> khi máy không dùng card đồ hoạ (bỏ bớt hiệu ứng mờ/ánh sáng, giữ nguyên chuyển động). Muốn luôn bật thì thêm <b className="text-foreground">?lite=1</b> vào cuối link OBS; muốn tắt thì <b className="text-foreground">?lite=0</b>.
              </li>
              <li>Windows: Cài đặt → Hệ thống → Màn hình → Đồ hoạ → chọn OBS → Hiệu năng cao (High performance).</li>
            </ol>
          </details>
        </div>
      )}
    </div>
  );
}

function SceneField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  const id = `obs-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <label className="block">
      <span className="mb-1 block font-bold text-foreground">{label}</span>
      <input
        list={options.length ? id : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Để trống = không chuyển"
        className="h-9 w-full rounded-md border border-primary/40 bg-background px-3 font-mono text-xs text-foreground"
      />
      {options.length > 0 && (
        <datalist id={id}>
          {options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
    </label>
  );
}
