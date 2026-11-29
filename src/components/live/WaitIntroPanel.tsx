import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Clapperboard, Copy, EyeOff, Eye, Film, Hourglass, Link2, ListOrdered, Plus, Timer, TimerOff, Trash2, Upload, Volume1, X, Youtube } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { BoardView } from "@/lib/live-match/board";
import { createWaitVideoUploadFn, getLiveStandingsFn, updateLiveStandingsFn } from "@/lib/live-match/live-standings.functions";
import { countdownSeconds, type ShowScene } from "@/lib/live/show-director";
import { TODAY_MAPS, clock, mapName, nextMatchNo, waitSeconds } from "@/lib/live/today-maps";
import { WAIT_VIDEO_MAX_ITEMS, WAIT_VIDEO_MAX_MB, parseWaitVideos, pastedVideoLinks, serializeWaitVideos, uploadedVideoPath, waitVideoExt, youtubeId, type WaitVideoItem } from "@/lib/live/wait-video";
import { cn } from "@/lib/utils";

import { ScaledBoard } from "./LiveBoard";
import { MapIntro } from "./MapIntro";
import { WaitingScreen } from "./WaitingScreen";

export function CopyLink({ label, url }: { label: string; url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div>
      <div className="mb-1 text-xs font-bold uppercase text-muted-foreground">{label}</div>
      <div className="flex gap-2">
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={label} className="h-9 min-w-0 flex-1 rounded-md border border-primary/40 bg-background px-3 font-mono text-xs text-foreground" />
        <Button
          variant="neon"
          size="sm"
          aria-label={`Sao chép ${label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setDone(true);
              setTimeout(() => setDone(false), 1600);
            } catch {
              toast.error("Không sao chép được, hãy bôi đen link để copy.");
            }
          }}
        >
          {done ? <Check /> : <Copy />}
        </Button>
      </div>
    </div>
  );
}

const PREF_KEY = "live-wait-prefs";
interface WaitPrefs {
  /** countdown before match 1 / between matches (seconds) */
  first: number;
  between: number;
  autoIntro: boolean;
}
const DEFAULT_PREFS: WaitPrefs = { first: waitSeconds(0), between: waitSeconds(1), autoIntro: true };
function loadPrefs(): WaitPrefs {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<WaitPrefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

const PRESETS = [1, 3, 5, 10];

/** Sends `file` to its one-time storage slot, reporting progress 0–1. */
function putFile(url: string, file: File, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const form = new FormData();
    form.append("cacheControl", "3600");
    form.append("", file);
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("upload network"));
    xhr.send(form);
  });
}

/**
 * Waiting screen (countdown) and map intro controls. Every button acts on OBS from the web: the
 * all-in-one link switches scene by itself, and the separate wait / intro links replay in place.
 */
export function WaitIntroPanel({ view, link, origin, onAir }: {
  view: BoardView;
  link: { id: string; editKey: string };
  origin: string;
  /** reports which scene the all-in-one link was just switched to */
  onAir?: (scene: ShowScene) => void;
}) {
  /** the waiting screen's playlist as saved on the board (what OBS plays) */
  const [videos, setVideos] = useState<WaitVideoItem[]>([]);
  const videosRef = useRef<WaitVideoItem[]>([]);
  const [linkText, setLinkText] = useState("");
  const [show, setShow] = useState<"wait" | "intro" | null>(null);
  const [introNo, setIntroNo] = useState(nextMatchNo(view.played) ?? 4);
  const [prefs, setPrefs] = useState<WaitPrefs>(DEFAULT_PREFS);
  const firstMatch = view.played <= 0;
  const preset = firstMatch ? prefs.first : prefs.between;
  const [min, setMin] = useState(String(Math.floor(preset / 60)));
  const [sec, setSec] = useState(String(preset % 60));
  const [previewEnd, setPreviewEnd] = useState(() => Date.now() + preset * 1000);
  const [introKey, setIntroKey] = useState(0);
  const [upload, setUpload] = useState<{ name: string; progress: number; at: number; of: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setPrefs(loadPrefs()), []);
  // show the video the board already has, so reopening the editor never looks empty
  useEffect(() => {
    let live = true;
    void getLiveStandingsFn({ data: { id: link.id } })
      .then((res) => {
        if (live && res.found) {
          videosRef.current = parseWaitVideos(res.waitVideo);
          setVideos(videosRef.current);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [link.id]);
  useEffect(() => setIntroNo(nextMatchNo(view.played) ?? 4), [view.played]);
  // the time fields follow the saved length for this point of the room (before match 1 / between matches)
  useEffect(() => {
    setMin(String(Math.floor(preset / 60)));
    setSec(String(preset % 60));
  }, [preset]);

  const savePrefs = (p: Partial<WaitPrefs>) =>
    setPrefs((cur) => {
      const next = { ...cur, ...p };
      try {
        localStorage.setItem(PREF_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });

  const seconds = countdownSeconds(Number(min), Number(sec));

  const send = async (patch: { countdown?: number; intro?: number; show?: ShowScene; autoIntro?: boolean }, ok: string) => {
    const res = await updateLiveStandingsFn({ data: { id: link.id, editKey: link.editKey, ...patch } }).catch(() => null);
    if (res?.ok) {
      toast.success(ok);
      const scene = patch.show ?? (patch.intro !== undefined ? "intro" : null);
      if (scene) onAir?.(scene);
    } else toast.error("Không gửi được lệnh lên OBS.");
  };

  /** saves the whole playlist on the board; OBS picks it up within 1–2 s */
  const saveVideos = async (list: WaitVideoItem[], ok: string) => {
    const value = serializeWaitVideos(list);
    const res = await updateLiveStandingsFn({ data: { id: link.id, editKey: link.editKey, waitVideo: value } }).catch(() => null);
    if (res?.ok) {
      videosRef.current = parseWaitVideos(value);
      setVideos(videosRef.current);
      if (ok) toast.success(ok);
      return true;
    }
    toast.error("Không lưu được danh sách video lên OBS.");
    return false;
  };

  const room = () => WAIT_VIDEO_MAX_ITEMS - videosRef.current.length;

  const uploadVideos = async (files: File[]) => {
    const ok = files.filter((f) => waitVideoExt(f.name) && f.size <= WAIT_VIDEO_MAX_MB * 1024 * 1024);
    if (ok.length < files.length) toast.error(`Bỏ qua ${files.length - ok.length} file: chỉ nhận MP4, WEBM, MOV, M4V, tối đa ${WAIT_VIDEO_MAX_MB} MB.`);
    const take = ok.slice(0, Math.max(0, room()));
    if (take.length < ok.length) toast.error(`Danh sách tối đa ${WAIT_VIDEO_MAX_ITEMS} video.`);
    let done = 0;
    try {
      for (const [i, file] of take.entries()) {
        setUpload({ name: file.name, progress: 0, at: i + 1, of: take.length });
        const slot = await createWaitVideoUploadFn({ data: { id: link.id, editKey: link.editKey, ext: waitVideoExt(file.name)!, size: file.size } });
        if (!slot.ok) throw new Error(slot.reason);
        await putFile(slot.uploadUrl, file, (progress) => setUpload({ name: file.name, progress, at: i + 1, of: take.length }));
        if (!(await saveVideos([...videosRef.current, { url: slot.link, name: file.name }], ""))) throw new Error("save");
        done++;
      }
      if (done) toast.success(done > 1 ? `Đã thêm ${done} video vào màn chờ.` : "Đã thêm video vào màn chờ.");
    } catch {
      toast.error(done ? `Đã thêm ${done} video, video tiếp theo tải lên không được, thử lại nhé.` : "Tải video lên không được, thử lại nhé.");
    } finally {
      setUpload(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const addLinks = async () => {
    const have = new Set(videosRef.current.map((v) => v.url));
    const links = [...new Set(pastedVideoLinks(linkText))].filter((l) => !have.has(l));
    if (!links.length) {
      toast.error(linkText.trim() ? "Không thấy link YouTube hay link video hợp lệ (hoặc link đã có trong danh sách)." : "Dán link YouTube hoặc link video vào ô trước nhé.");
      return;
    }
    const take = links.slice(0, Math.max(0, room()));
    if (!take.length) {
      toast.error(`Danh sách tối đa ${WAIT_VIDEO_MAX_ITEMS} video.`);
      return;
    }
    if (await saveVideos([...videosRef.current, ...take.map((url) => ({ url, name: "" }))], take.length > 1 ? `Đã thêm ${take.length} link vào màn chờ.` : "Đã thêm link vào màn chờ.")) setLinkText("");
  };

  const moveVideo = (i: number, by: -1 | 1) => {
    const list = [...videosRef.current];
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    void saveVideos(list, "");
  };

  const playWait = () => {
    savePrefs(firstMatch ? { first: seconds } : { between: seconds });
    setPreviewEnd(Date.now() + seconds * 1000);
    void send({ countdown: seconds, show: "wait", autoIntro: prefs.autoIntro }, `OBS phát màn chờ, đếm ngược ${clock(seconds)}.`);
  };

  const setPreset = (m: number) => {
    setMin(String(m));
    setSec("0");
  };

  return (
    <div className="space-y-3 rounded-xl border border-primary/30 p-3">
      <h4 className="flex items-center gap-2 font-display text-lg font-bold uppercase">
        <Timer className="size-4 text-primary" /> Màn chờ & intro map
      </h4>
      <LiveMatchIdBox link={link} />

      <div className="space-y-2 rounded-lg bg-secondary/40 p-3">
        <div className="text-xs font-bold uppercase text-muted-foreground">Thời gian đếm ngược {firstMatch ? "(trước trận 1)" : "(giữa các trận)"}</div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={60}
              value={min}
              onChange={(e) => setMin(e.target.value)}
              aria-label="Số phút đếm ngược"
              className="h-10 w-16 rounded-md border border-primary/40 bg-background px-2 text-center font-display text-xl font-bold text-foreground"
            />
            phút
          </label>
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={59}
              value={sec}
              onChange={(e) => setSec(e.target.value)}
              aria-label="Số giây đếm ngược"
              className="h-10 w-16 rounded-md border border-primary/40 bg-background px-2 text-center font-display text-xl font-bold text-foreground"
            />
            giây
          </label>
          <span className="ml-auto font-display text-2xl font-bold tabular-nums text-primary">{clock(seconds)}</span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {PRESETS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={seconds === m * 60}
              onClick={() => setPreset(m)}
              className={cn("rounded-md py-1 text-xs font-bold transition-colors", seconds === m * 60 ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent")}
            >
              {m} phút
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
          <input
            type="checkbox"
            checked={prefs.autoIntro}
            onChange={(e) => {
              savePrefs({ autoIntro: e.target.checked });
              void send({ autoIntro: e.target.checked }, e.target.checked ? "Hết giờ màn chờ sẽ tự phát intro trận tiếp theo." : "Hết giờ màn chờ sẽ đứng ở chữ LIVE.");
            }}
            className="size-4 accent-primary"
          />
          Hết giờ tự phát intro trận tiếp theo (link tất cả trong 1)
        </label>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Button variant="neon" onClick={playWait}>
            <Hourglass /> Phát màn chờ {clock(seconds)}
          </Button>
          <Button variant="ghost" onClick={() => void send({ countdown: 0 }, "Đã dừng đếm ngược (màn chờ quay về thời gian mặc định).")}>
            <TimerOff /> Dừng
          </Button>
        </div>
      </div>

      <div className="space-y-2 rounded-lg bg-secondary/40 p-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase text-muted-foreground">
          <Film className="size-4 text-primary" /> Video trong màn chờ
        </div>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
          className="hidden"
          aria-label="Chọn video có sẵn"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) void uploadVideos(files);
          }}
        />
        <Button variant="neon" size="sm" className="w-full" disabled={!!upload || videos.length >= WAIT_VIDEO_MAX_ITEMS} onClick={() => fileRef.current?.click()}>
          <Upload /> {upload ? `Đang tải lên${upload.of > 1 ? ` ${upload.at}/${upload.of}` : ""} · ${Math.round(upload.progress * 100)}%` : "Tải lên video có sẵn (chọn được nhiều file)"}
        </Button>
        {upload && (
          <div className="h-2 overflow-hidden rounded-full bg-background" role="progressbar" aria-label={`Đang tải ${upload.name}`} aria-valuenow={Math.round(upload.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-primary transition-[width]" style={{ width: `${upload.progress * 100}%` }} />
          </div>
        )}
        <div className="flex gap-2">
          <textarea
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            rows={2}
            placeholder="Dán 1 hoặc nhiều link YouTube / link video (mỗi link một dòng)"
            aria-label="Link video màn chờ"
            className="min-h-9 min-w-0 flex-1 resize-y rounded-md border border-primary/40 bg-background px-3 py-2 text-xs text-foreground"
          />
          <Button variant="ghostNeon" size="sm" className="self-start" disabled={!!upload || videos.length >= WAIT_VIDEO_MAX_ITEMS} onClick={() => void addLinks()}>
            <Plus /> Thêm link
          </Button>
        </div>
        {videos.length ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase text-muted-foreground">
              <span>
                Danh sách phát ({videos.length}/{WAIT_VIDEO_MAX_ITEMS}){videos.length > 1 ? " · phát lần lượt, hết quay lại video 1" : " · phát lặp lại"}
              </span>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px]" disabled={!!upload} onClick={() => void saveVideos([], "Đã bỏ hết video, ô video trong suốt trở lại.")}>
                <Trash2 /> Bỏ hết
              </Button>
            </div>
            <ol className="space-y-1">
              {videos.map((v, i) => {
                const file = uploadedVideoPath(v.url) !== null;
                const yt = youtubeId(v.url);
                const Icon = file ? Film : yt ? Youtube : Link2;
                return (
                  <li key={`${i}:${v.url}`} className="flex items-center gap-2 rounded-md border border-primary/30 bg-background px-2 py-1.5 text-xs text-foreground">
                    <span className="w-5 shrink-0 text-center font-display font-bold text-primary">{i + 1}</span>
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate" title={v.name || v.url}>
                      {file ? v.name || "Video đã tải lên" : yt ? `YouTube · ${v.url.replace(/^https?:\/\/(www\.)?/, "")}` : v.url}
                    </span>
                    <Button variant="ghost" size="icon" className="size-7" aria-label={`Đưa video ${i + 1} lên`} disabled={!!upload || i === 0} onClick={() => moveVideo(i, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button variant="ghost" size="icon" className="size-7" aria-label={`Đưa video ${i + 1} xuống`} disabled={!!upload || i === videos.length - 1} onClick={() => moveVideo(i, 1)}>
                      <ArrowDown />
                    </Button>
                    <Button variant="ghost" size="icon" className="size-7" aria-label={`Bỏ video ${i + 1}`} disabled={!!upload} onClick={() => void saveVideos(videos.filter((_, k) => k !== i), "Đã bỏ video khỏi danh sách.")}>
                      <X />
                    </Button>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground">Chưa có video nào: ô video trong suốt, OBS hiện nguồn video/camera đặt bên dưới.</p>
        )}
        <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <Volume1 className="mt-px size-3.5 shrink-0" />
          Có video thì nhạc màn chờ tự nhỏ lại làm nền, tiếng của video nghe rõ. Không có video thì nhạc về mức bình thường. Mỗi file tối đa {WAIT_VIDEO_MAX_MB} MB, nên dùng MP4.
        </p>
      </div>

      <div>
        <div className="mb-1 text-xs font-bold uppercase text-muted-foreground">Phát intro map trên OBS</div>
        <div className="grid grid-cols-4 gap-1">
          {TODAY_MAPS.map((m) => (
            <button
              key={m.no}
              type="button"
              aria-pressed={introNo === m.no}
              onClick={() => setIntroNo(m.no)}
              className={cn("rounded-md px-1 py-1.5 text-[11px] font-bold uppercase leading-tight transition-colors", introNo === m.no ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent")}
            >
              Trận {m.no}
              <br />
              {mapName(m)}
            </button>
          ))}
        </div>
        <Button variant="neon" size="sm" className="mt-2 w-full" onClick={() => void send({ intro: introNo }, `OBS phát intro trận ${introNo} trong 1–2 giây.`)}>
          <Clapperboard /> Phát intro trận {introNo}
        </Button>
      </div>

      <div>
        <Button variant="neon" size="sm" className="w-full" onClick={() => void send({ show: "live" }, "OBS hiện bảng điểm live 30 giây trong 1–2 giây.")}>
          <ListOrdered /> Phát bảng điểm live
        </Button>
        <p className="mt-1 text-[11px] text-muted-foreground">Hiện ngay 30 giây trên game: điểm tổng + trận đang đánh, kiểm tra dữ liệu mỗi 0,1 giây, các đội tự lên/xuống theo điểm. Sau intro bảng này cũng tự hiện mỗi 5 phút.</p>
      </div>

      <Button variant="ghostNeon" size="sm" className="w-full" onClick={() => void send({ show: "off" }, "OBS ẩn lớp phủ, chỉ còn hình game.")}>
        <EyeOff /> Ẩn lớp phủ (chỉ hiện game)
      </Button>

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant={show === "wait" ? "neon" : "ghostNeon"}
          size="sm"
          onClick={() => {
            setPreviewEnd(Date.now() + seconds * 1000);
            setShow(show === "wait" ? null : "wait");
          }}
        >
          <Eye /> Xem màn chờ
        </Button>
        <Button
          variant={show === "intro" ? "neon" : "ghostNeon"}
          size="sm"
          onClick={() => {
            setShow("intro");
            setIntroKey((k) => k + 1);
          }}
        >
          <Eye /> Xem intro
        </Button>
      </div>
      {show === "wait" && (
        <ScaledBoard className="rounded-lg">
          <WaitingScreen view={view} endsAt={previewEnd} video={serializeWaitVideos(videos)} preview sound />
        </ScaledBoard>
      )}
      {show === "intro" && (
        <ScaledBoard className="rounded-lg bg-background">
          <MapIntro map={TODAY_MAPS[introNo - 1]!} date={view.date} slot={view.timeSlot} playKey={introKey} />
        </ScaledBoard>
      )}

      <details className="rounded-lg border border-primary/30 p-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-display text-sm font-bold uppercase text-foreground">Link riêng từng cảnh (nếu muốn chia nhiều cảnh OBS)</summary>
        <div className="mt-2 space-y-2">
          <CopyLink label="Link bảng điểm LIVE riêng" url={`${origin}/obs-live/${link.id}`} />
          <CopyLink label="Link màn chờ đếm ngược riêng" url={`${origin}/obs-wait/${link.id}`} />
          <CopyLink label="Link intro map riêng" url={`${origin}/obs-intro/${link.id}`} />
          <p>
            Các link riêng vẫn nhận nút bấm trên web (phát lại, phát màn chờ, phát intro), nhưng OBS phải đang mở đúng cảnh chứa link đó mới thấy. Muốn khỏi bấm gì trên OBS thì dùng{" "}
            <b className="text-foreground">link tất cả trong 1</b>.
          </p>
        </div>
      </details>
      <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
        <li>Tải video lên hoặc dán link (được nhiều video) là OBS tự phát lần lượt từng video có tiếng trong ô video, hết thì quay lại video đầu. Để trống thì ô video trong suốt: đặt nguồn video/camera của bạn ngay dưới nguồn Browser, kéo cho khớp ô video.</li>
        <li>Không bấm "Phát màn chờ" thì màn chờ tự đếm 5 phút trước trận 1 và 3 phút giữa các trận, tính từ lúc nó hiện.</li>
        <li>Intro chạy khoảng 29 giây rồi tự mờ đi để hiện game. Có kết quả trận mới là bảng điểm tự phát lại.</li>
        <li>
          Màn chờ có nhạc chạy liên tục, intro có nhạc riêng: trong nguồn Browser tick "Control audio via OBS" rồi bật tiếng ở Audio Mixer. Thêm <b className="text-foreground">?sound=0</b> vào link để tắt,{" "}
          <b className="text-foreground">?vol=60</b> để chỉnh mức.
        </li>
      </ol>
    </div>
  );
}

/** MATCH ID of the game being played: the in-game live standings panel follows it. */
function LiveMatchIdBox({ link }: { link: { id: string; editKey: string } }) {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState("");
  useEffect(() => {
    let live = true;
    void getLiveStandingsFn({ data: { id: link.id } }).then((res) => { if (live && res.found) { setValue(res.liveMatchId ?? ""); setSaved(res.liveMatchId ?? ""); } }).catch(() => {});
    return () => { live = false; };
  }, [link.id]);
  const save = async (next: string) => {
    const res = await updateLiveStandingsFn({ data: { id: link.id, editKey: link.editKey, liveMatchId: next } }).catch(() => null);
    if (res?.ok) { setSaved(next); toast.success(next ? "Bảng điểm trong trận sẽ theo MATCH ID này." : "Đã bỏ MATCH ID trận đang đánh."); }
    else toast.error("Không lưu được MATCH ID.");
  };
  return (
    <div className="space-y-2 rounded-lg bg-secondary/40 p-3">
      <div className="text-xs font-bold uppercase text-muted-foreground">MATCH ID trận đang đánh (bảng điểm live bên phải)</div>
      <div className="flex gap-2">
        <input value={value} inputMode="numeric" aria-label="MATCH ID trận đang đánh" placeholder="VD: 1234567890123" onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 25))} className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 font-mono text-sm" />
        <Button type="button" size="sm" variant="neon" disabled={value === saved} onClick={() => void save(value)}><Check /> Lưu</Button>
        {saved && <Button type="button" size="sm" variant="ghost" aria-label="Bỏ MATCH ID" onClick={() => { setValue(""); void save(""); }}><X /></Button>}
      </div>
      <p className="text-[11px] text-muted-foreground">5 phút sau intro, bảng 15 team trượt ra bên phải 30 giây (5 phút/lần), kiểm tra dữ liệu mỗi 0,1 giây. Kill mới sáng lên ngay khi MATCH ID có dữ liệu; đội bị loại hiện ELIMINATED và tối hàng, top 1 luôn sáng nhất. Matchstats chỉ trả số liệu sau khi trận được ghi nhận.</p>
    </div>
  );
}
