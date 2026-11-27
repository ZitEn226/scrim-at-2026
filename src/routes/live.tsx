import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { requireAdminRoute } from "@/lib/admin/guard";
import { CheckCircle2, CloudDownload, Hourglass, ImagePlus, Loader2, Maximize2, Play, Rows3, Save, Send, Trash2, Trophy, Users, X, Zap } from "lucide-react";
import { toast } from "sonner";

import { AppNav } from "@/components/AppNav";
import { LiveBoard, ScaledBoard, type Scene } from "@/components/live/LiveBoard";
import { SoundToggle } from "@/components/live/SoundToggle";
import { LiveObsPanel, hasObsLink, playChainOnObs, replayOnObs } from "@/components/live/LiveObsPanel";
import { TeamLibrary } from "@/components/live/TeamLibrary";
import { ExportMatchImage, ExportMvpMatchImage, ExportMvpTotalImage, ExportTotalImage, renderBoardPng } from "@/components/live/ExportTotalImage";
import { queueRoomBoardsFn } from "@/lib/zalo/bot.functions";
import { roomCaption } from "@/lib/zalo/boards";
import { MvpCardEditor } from "@/components/live/MvpCardEditor";
import { MvpPhotoAdjust } from "@/components/live/MvpPhotoAdjust";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DEFAULT_PHOTO_FIT, buildBoardView, clampFit, emptyEditorState, roomResultOf, type LiveEditorState } from "@/lib/live-match/board";
import { LIVE_EDITOR_STORE } from "@/lib/live-match/editor-store";
import { useRegisteredTeamSync } from "@/lib/live-match/use-team-sync";
import { useSharedWorkspace } from "@/lib/admin/use-shared-workspace";
import { SyncBadge } from "@/components/SyncBadge";
import { saveRoomResultFn } from "@/lib/honors/honors.functions";
import { parseBoardDate, vnDate } from "@/lib/honors/honors";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link } from "@tanstack/react-router";
import { containLogo, cutoutPhoto } from "@/lib/live-match/image";
import { removePhotoBackground } from "@/lib/live-match/remove-bg";
import { imageHasBackground } from "@/components/live/board-parts";
import { fetchMatchFn } from "@/lib/live-match/matchstats.functions";
import { WAIT_MAX_MS, WAIT_RETRY_MS, afterMiss, secondsLeft, startWait, waitStep, type MatchWait } from "@/lib/live-match/auto-wait";
import { LIVE_MATCHES, cleanMatchId, computeStandings } from "@/lib/live-match/standings";
import { useSlotCodes } from "@/lib/time-slots/use-time-slots";
import { cn } from "@/lib/utils";
import { shouldSaveBoardImages } from "@/lib/live-match/board-export";

export const Route = createFileRoute("/live")({
  beforeLoad: requireAdminRoute,
  head: () => ({
    meta: [
      { title: "Bảng điểm LIVE theo MATCH ID — Custom AT" },
      {
        name: "description",
        content: "Nhập MATCH ID Free Fire, web tự lấy kết quả từ matchstats, tính tổng điểm và điền bảng điểm LIVE 1920×1080 cho OBS.",
      },
      { property: "og:title", content: "Bảng điểm LIVE theo MATCH ID — Custom AT" },
      { property: "og:description", content: "Nhập MATCH ID, tự tính điểm và hiện bảng xếp hạng có hiệu ứng chuyển cảnh trên OBS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LivePage,
});

const STORE = LIVE_EDITOR_STORE;

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="ad-panel p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="ad-panel-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** overall MVP photo must stay under the board payload limit for `mvpPhoto` */
const MVP_PHOTO_MAX = 290_000;

function ImagePick({
  value,
  onPick,
  onClear,
  label,
  big = false,
}: {
  value?: string | null | undefined;
  onPick: (file: File) => void;
  onClear: () => void;
  label: string;
  big?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => ref.current?.click()}
        aria-label={label}
        title={label}
        className={cn(
          "grid place-items-center overflow-hidden rounded-full border border-primary/50 bg-background text-muted-foreground transition-colors hover:border-primary hover:text-primary",
          big ? "size-20" : "size-9",
        )}
      >
        {value ? <img src={value} alt="" className="size-full object-contain" /> : <ImagePlus className={big ? "size-6" : "size-4"} />}
      </button>
      {value && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Xoá ảnh"
          className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-destructive text-destructive-foreground"
        >
          <X className="size-3" />
        </button>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onPick(f);
        }}
      />
    </div>
  );
}

function LivePage() {
  const LIVE_TIME_SLOTS = useSlotCodes();
  const [state, setState] = useState<LiveEditorState>(() => emptyEditorState());
  const [busy, setBusy] = useState<boolean[]>(() => Array(LIVE_MATCHES).fill(false));
  const [errors, setErrors] = useState<string[]>(() => Array(LIVE_MATCHES).fill(""));
  const [play, setPlay] = useState({ key: 0, intro: true });
  const [pin, setPin] = useState<Scene | undefined>(undefined);
  /** match slot re-opened for review in the preview (null = latest) */
  const [focus, setFocus] = useState<number | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  /** MATCH IDs not on matchstats yet: retried automatically until the result appears */
  const [waits, setWaits] = useState<(MatchWait | null)[]>(() => Array(LIVE_MATCHES).fill(null));
  const [now, setNow] = useState(0);
  const inFlight = useRef<boolean[]>(Array(LIVE_MATCHES).fill(false));
  /** this machine fetched a result itself (another admin's sync must not re-save the room or re-post to Zalo) */
  const fetchedHere = useRef(false);
  const boardEpoch = useRef(0);

  // one shared copy for every admin (server); this machine keeps a local backup for offline use
  const shared = useSharedWorkspace("live-editor", state, setState, {
    fromShared: (raw) => ({ ...emptyEditorState(), ...((raw ?? {}) as Partial<LiveEditorState>) }),
    seed: () => {
      try {
        const raw = localStorage.getItem(STORE);
        return raw ? { ...emptyEditorState(), ...(JSON.parse(raw) as Partial<LiveEditorState>) } : null;
      } catch {
        return null;
      }
    },
  });
  const hydrated = shared.ready;

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch {
      /* the server copy is the real one; the local backup may be too big */
    }
  }, [state, hydrated]);

  const sync = useRegisteredTeamSync(state, setState);

  const view = useMemo(() => buildBoardView(state), [state]);
  const shownFocus = focus != null && state.results[focus] ? focus : null;
  // the preview can re-open an earlier match; OBS always gets the latest (`view`)
  const preview = useMemo(() => (shownFocus == null ? view : buildBoardView(state, shownFocus)), [state, view, shownFocus]);
  // a newly fetched match brings the preview back to the latest one
  useEffect(() => setFocus(null), [view.played]);
  const allTeams = useMemo(() => computeStandings(state.results).rows, [state.results]);
  const fetchedCount = state.results.filter(Boolean).length;

  const patch = (p: Partial<LiveEditorState>) => setState((s) => ({ ...s, ...p }));
  const setAt = <T,>(arr: T[], i: number, v: T) => arr.map((x, j) => (j === i ? v : x));

  const fetchSlot = async (i: number, id = state.matchIds[i] ?? "") => {
    const epoch = boardEpoch.current;
    const clean = cleanMatchId(id);
    if (clean.length < 6) {
      setErrors((e) => setAt(e, i, "MATCH ID chưa đúng (chỉ gồm chữ số)."));
      return false;
    }
    setBusy((b) => setAt(b, i, true));
    setErrors((e) => setAt(e, i, ""));
    try {
      const res = await fetchMatchFn({ data: { matchId: clean } });
      if (epoch !== boardEpoch.current) return false;
      if (!res.ok) {
        setErrors((e) => setAt(e, i, res.error));
        return false;
      }
      fetchedHere.current = true;
      setState((s) => ({ ...s, matchIds: setAt(s.matchIds, i, clean), results: setAt(s.results, i, res.match) }));
      return true;
    } catch (e) {
      console.error(e);
      setErrors((er) => setAt(er, i, "Không lấy được dữ liệu trận, vui lòng thử lại."));
      return false;
    } finally {
      setBusy((b) => setAt(b, i, false));
    }
  };

  const stopWait = (i: number) => setWaits((ws) => (ws[i] ? setAt(ws, i, null) : ws));
  const beginWait = (i: number, id: string) => setWaits((ws) => setAt(ws, i, startWait(id, Date.now())));

  const fetchOne = async (i: number) => {
    stopWait(i);
    const clean = cleanMatchId(state.matchIds[i] ?? "");
    if (await fetchSlot(i)) {
      toast.success(`Đã lấy kết quả trận ${i + 1} — dữ liệu đã sẵn sàng. Bấm "Phát trọn bộ" hoặc "Chuyển cảnh" khi muốn đưa lên OBS.`);
      setPin(undefined);
    } else if (clean.length >= 6) {
      beginWait(i, clean);
      toast.info(`Matchstats chưa có trận ${i + 1}. Web sẽ tự thử lại mỗi ${WAIT_RETRY_MS / 1000} giây và báo khi đã lấy xong (OBS không tự chuyển cảnh).`);
    }
  };

  const fetchAll = async () => {
    let ok = 0;
    let waiting = 0;
    for (let i = 0; i < LIVE_MATCHES; i++) {
      const clean = cleanMatchId(state.matchIds[i] ?? "");
      if (!clean) continue;
      stopWait(i);
      if (await fetchSlot(i)) ok++;
      else if (clean.length >= 6) {
        beginWait(i, clean);
        waiting++;
      }
    }
    if (ok) {
      toast.success(`Đã lấy ${ok} trận — bảng điểm đã tính lại. Bấm "Phát trọn bộ" khi muốn đưa lên OBS.`);
      setPin(undefined);
    }
    if (waiting) toast.info(`${waiting} trận chưa có trên matchstats — web sẽ tự chờ và cập nhật.`);
    else if (!ok) toast.error("Chưa lấy được trận nào. Kiểm tra lại MATCH ID.");
  };

  // keep retrying MATCH IDs that are not on matchstats yet; a hit refreshes the board (and OBS)
  const anyWait = waits.some(Boolean);
  useEffect(() => {
    if (!anyWait) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [anyWait]);
  const fetchSlotRef = useRef(fetchSlot);
  fetchSlotRef.current = fetchSlot;
  useEffect(() => {
    if (!now) return;
    waits.forEach((w, i) => {
      if (!w || inFlight.current[i]) return;
      const step = waitStep(w, now);
      if (step === "wait") return;
      if (step === "expired") {
        stopWait(i);
        setErrors((e) => setAt(e, i, `Đã chờ ${WAIT_MAX_MS / 60_000} phút mà matchstats vẫn chưa có trận này. Kiểm tra lại MATCH ID.`));
        return;
      }
      inFlight.current[i] = true;
      void fetchSlotRef.current(i, w.id).then((ok) => {
        inFlight.current[i] = false;
        setWaits((ws) => {
          const cur = ws[i];
          if (!cur || cur.id !== w.id) return ws;
          return setAt(ws, i, ok ? null : afterMiss(cur, Date.now()));
        });
        if (ok) {
          toast.success(`Matchstats đã có kết quả trận ${i + 1} — đã lấy xong. Bấm "Phát trọn bộ" khi muốn đưa lên OBS.`);
          setPin(undefined);
        }
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, waits]);

  const clearSlot = (i: number) => {
    stopWait(i);
    setState((s) => ({ ...s, matchIds: setAt(s.matchIds, i, ""), results: setAt(s.results, i, null) }));
    setErrors((e) => setAt(e, i, ""));
  };

  const pickLogo = async (key: string, file: File) => {
    try {
      const logo = await containLogo(file);
      setState((s) => ({ ...s, logos: { ...s.logos, [key]: logo } }));
    } catch {
      toast.error("Không đọc được ảnh này, hãy thử PNG hoặc JPG khác.");
    }
  };

  const [savingRoom, setSavingRoom] = useState(false);
  const queryClient = useQueryClient();
  const savedRoom = useRef<string>("");
  const saveRoom = async (auto = false) => {
    if (!state.timeSlot) {
      if (!auto) toast.error("Chọn khung giờ trước khi lưu kết quả phòng.");
      return;
    }
    const room = roomResultOf(state);
    if (!room.matches) return;
    const playedOn = parseBoardDate(state.date) ?? vnDate();
    setSavingRoom(true);
    try {
      await saveRoomResultFn({ data: { playedOn, slot: state.timeSlot, ...room } });
      savedRoom.current = `${playedOn}|${state.timeSlot}|${state.matchIds.join(",")}`;
      toast.success(auto ? "Đủ 4 trận — đã tự lưu kết quả phòng vào Bảng vàng tuần." : "Đã lưu kết quả phòng vào Bảng vàng tuần.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không lưu được kết quả phòng.");
    } finally {
      setSavingRoom(false);
    }
  };
  // bot posts the overall table + overall MVP in the slot's Zalo group
  const [sendingBoards, setSendingBoards] = useState(false);
  const sendBoards = async (auto = false) => {
    if (!state.timeSlot) {
      if (!auto) toast.error("Chọn khung giờ trước khi gửi bảng lên Zalo.");
      return;
    }
    const slot = state.timeSlot;
    const playedOn = parseBoardDate(state.date) ?? vnDate();
    setSendingBoards(true);
    try {
      const images = [await renderBoardPng(view, "total", queryClient)];
      if (view.mvp.player) images.push(await renderBoardPng(view, "mvpTotal", queryClient));
      const room = roomResultOf(state);
      const res = await queueRoomBoardsFn({ data: { slot, playedOn, auto, images, text: roomCaption(slot, playedOn.split("-").reverse().join("/"), room.teams, room.players) } });
      if (res.held) toast.success(`Đã lưu ảnh bảng tổng${view.mvp.player ? " + MVP tổng" : ""} — gõ /tongtran trong box Zalo để bot gửi.`);
      return true;
    } catch (e) {
      console.error("Không lưu được ảnh bảng tổng cho bot", e);
      toast.error(e instanceof Error ? e.message : "Chưa lưu được ảnh bảng tổng cho bot.");
      return false;
    } finally {
      setSendingBoards(false);
    }
  };
  // Restored/shared four-match results need images too; a fetch on this device is not required.
  const savedBoards = useRef("");
  const boardSignature = `${state.date}|${state.timeSlot}|${state.matchIds.join(",")}`;
  useEffect(() => {
    if (!shouldSaveBoardImages(hydrated, fetchedCount, state.timeSlot, boardSignature, savedBoards.current)) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const save = async () => {
      if (cancelled) return;
      attempts += 1;
      if (await sendBoards(true)) savedBoards.current = boardSignature;
      else if (!cancelled && attempts < 3) timer = setTimeout(() => void save(), 10_000);
    };
    timer = setTimeout(() => void save(), 1000);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, fetchedCount, boardSignature]);
  // after the 4th match the room goes into the weekly honours board by itself
  useEffect(() => {
    if (!hydrated || fetchedCount < LIVE_MATCHES || !state.timeSlot || !fetchedHere.current) return;
    const sig = `${parseBoardDate(state.date) ?? vnDate()}|${state.timeSlot}|${state.matchIds.join(",")}`;
    if (savedRoom.current === sig) return;
    savedRoom.current = sig;
    void saveRoom(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, fetchedCount, state.timeSlot]);

  const hasMatch1 = !!state.results[0];
  const playChain = async () => {
    if (!hasMatch1) return;
    setPin(undefined);
    setPlay((p) => ({ key: p.key + 1, intro: true }));
    if (!hasObsLink()) {
      toast.warning('Máy này chưa có link OBS — bấm "Tạo link OBS" bên dưới rồi dán vào OBS.');
      return;
    }
    if (await playChainOnObs(view)) toast.success("OBS đang phát trọn bộ: BOOYAH → MVP → bảng trận → bảng tổng → Top 5 MVP → màn chờ → intro → hiện game.");
    else toast.error("Không gửi được lệnh sang OBS, thử lại.");
  };

  const fullscreen = () => {
    previewRef.current?.requestFullscreen?.().catch(() => toast.error("Trình duyệt không cho phép toàn màn hình."));
    setPlay((p) => ({ key: p.key + 1, intro: true }));
  };

  return (
    <div className="min-h-screen">
      <AppNav />
      <main className="mx-auto grid max-w-[1720px] gap-6 px-4 py-6 lg:grid-cols-[minmax(400px,0.85fr)_minmax(0,1.25fr)]">
        <div className="space-y-4">
          <section>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.4em] text-primary">Điều khiển LIVE · OBS</div>
            <h1 className="font-ffws text-3xl font-black uppercase italic leading-[1.1] sm:text-4xl">
              <span className="text-chrome">Nhập MATCH ID,</span> <span className="text-glow text-primary">bảng điểm tự điền</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Dán MATCH ID từng trận, bấm Lấy để tải kết quả và tính điểm (OBS chưa chuyển cảnh). Bấm <b className="text-foreground">Phát trọn bộ</b> để OBS tự chạy hết các cảnh.
            </p>
            <SyncBadge status={shared} className="mt-3" />
          </section>

          <Tabs defaultValue="match" className="space-y-4">
            <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl p-1">
              <TabsTrigger value="match" className="font-display font-bold uppercase">Trận đấu</TabsTrigger>
              <TabsTrigger value="teams" className="font-display font-bold uppercase">Logo & đội</TabsTrigger>
              <TabsTrigger value="mvp" className="font-display font-bold uppercase">MVP</TabsTrigger>
            </TabsList>
            <TabsContent value="match" className="space-y-4">
          <Section
            title={`MATCH ID từng trận (${fetchedCount}/${LIVE_MATCHES})`}
            action={
              <Button variant="neon" size="sm" onClick={fetchAll} disabled={busy.some(Boolean)}>
                {busy.some(Boolean) ? <Loader2 className="animate-spin" /> : <CloudDownload />} Lấy tất cả
              </Button>
            }
          >
            <p className="mb-3 flex items-start gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
              <Hourglass className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>
                Trận vừa xong mà matchstats chưa có? Cứ dán MATCH ID rồi bấm <b className="text-foreground">Lấy</b> — web tự thử lại
                mỗi {WAIT_RETRY_MS / 1000} giây cho tới khi lấy được. <b className="text-foreground">Lấy</b> chỉ tải dữ liệu, OBS không tự chuyển cảnh — bấm <b className="text-foreground">Phát trọn bộ</b> khi muốn phát. Nhớ <b className="text-foreground">giữ trang này mở</b>.
              </span>
            </p>
            <div className="space-y-3">
              {state.matchIds.map((id, i) => {
                const r = state.results[i];
                const winner = view.winners[i]?.name;
                return (
                  <div key={i} className="rounded-xl border border-border/60 bg-muted/40 p-2.5 transition-colors hover:border-primary/30">
                    <form
                      className="flex items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        fetchOne(i);
                      }}
                    >
                      <span className="w-16 shrink-0 font-display text-base font-bold uppercase text-primary">Trận {i + 1}</span>
                      <Input
                        value={id}
                        inputMode="numeric"
                        onChange={(e) => {
                          const v = cleanMatchId(e.target.value);
                          if (waits[i] && waits[i]!.id !== v) stopWait(i);
                          setState((s) => ({ ...s, matchIds: setAt(s.matchIds, i, v) }));
                        }}
                        placeholder="VD: 1989692635121453056"
                        aria-label={`MATCH ID trận ${i + 1}`}
                        className="h-9 font-mono"
                      />
                      <Button type="submit" variant="ghostNeon" size="sm" disabled={busy[i] || !id}>
                        {busy[i] ? <Loader2 className="animate-spin" /> : <CloudDownload />} Lấy
                      </Button>
                      <Button type="button" variant="ghost" size="icon" aria-label={`Xoá trận ${i + 1}`} onClick={() => clearSlot(i)}>
                        <Trash2 />
                      </Button>
                    </form>
                    {waits[i] ? (
                      <div role="status" className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-[72px] text-xs">
                        <span className="flex items-center gap-1.5 font-semibold text-primary">
                          <Loader2 className="size-3.5 animate-spin" /> Đang chờ matchstats có kết quả…
                        </span>
                        <span className="text-muted-foreground">
                          {busy[i] ? "đang thử lại" : `thử lại sau ${secondsLeft(waits[i]!, now || Date.now())}s`} · đã thử {waits[i]!.tries} lần
                        </span>
                        <button type="button" onClick={() => stopWait(i)} className="font-semibold text-foreground underline underline-offset-2 hover:text-primary">
                          Dừng chờ
                        </button>
                      </div>
                    ) : errors[i] ? (
                      <p role="alert" className="mt-1 pl-[72px] text-xs text-destructive">
                        {errors[i]}
                      </p>
                    ) : r ? (
                      <p className="mt-1 flex items-center gap-1.5 pl-[72px] text-xs text-muted-foreground">
                        <CheckCircle2 className="size-3.5 text-primary" />
                        {r.teams.length} đội{winner ? <> · Booyah: <b className="text-foreground">{winner}</b></> : null}
                        {r.startTime ? <> · {new Date(r.startTime * 1000).toLocaleString("vi-VN")}</> : null}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Section>

          <Section title="Ngày & khung giờ">
            <div className="grid gap-3 sm:grid-cols-[180px_1fr] sm:items-center">
              <Input
                value={state.date}
                onChange={(e) => patch({ date: e.target.value })}
                placeholder="dd / mm / yyyy"
                aria-label="Ngày"
                className="font-display text-lg font-bold tracking-wider md:text-lg"
              />
              <div className="flex flex-wrap gap-2">
                {LIVE_TIME_SLOTS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={state.timeSlot === t}
                    onClick={() => patch({ timeSlot: state.timeSlot === t ? null : t })}
                    className={cn(
                      "rounded-full border px-3 py-1 font-display text-base font-bold transition-all",
                      state.timeSlot === t
                        ? "border-primary bg-primary text-primary-foreground shadow-neon"
                        : "border-border text-foreground hover:border-primary/60",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </Section>

          <Section title="Bảng vàng tuần" action={<Button variant="ghostNeon" size="sm" disabled={savingRoom || !fetchedCount} onClick={() => saveRoom(false)}>{savingRoom ? <Loader2 className="animate-spin" /> : <Save />} Lưu kết quả phòng</Button>}>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Trophy className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>Đủ 4 trận là web tự lưu phòng này (ngày + khung giờ) vào <Link to="/bang-vang" className="font-semibold text-foreground underline underline-offset-2">Bảng vàng tuần</Link>, hiện trên trang đăng ký team. Lưu lại lần nữa sẽ ghi đè.</span>
            </p>
          </Section>
            </TabsContent>
            <TabsContent value="teams" className="space-y-4">
          <Section title={`Gửi logo & tên đội (${state.roster.length})`}>
            <p className="mb-3 flex items-start gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
              <Users className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>
                {sync.error ? <span className="text-destructive">{sync.error}</span> : sync.joined === null ? "Đang tải team đăng ký…" : <>Đã nạp <b className="text-foreground">{sync.joined}</b> team đăng ký {state.timeSlot ? `khung ${state.timeSlot}` : "(mọi khung giờ)"} vào bảng điểm.</>}{" "}
                Quản lý phòng, thêm team ở tab <Link to="/dang-ky" className="font-semibold text-foreground underline underline-offset-2">Team đăng ký</Link>.
              </span>
            </p>
            <TeamLibrary state={state} update={setState} />
          </Section>
          <Section title={`Đội — logo & tên ngắn (${allTeams.length})`}>
            {allTeams.length === 0 ? (
              <p className="text-sm text-muted-foreground">Lấy kết quả ít nhất một trận để hiện danh sách đội.</p>
            ) : (
              <>
                <div className="mb-2 hidden grid-cols-[28px_36px_1fr_56px_56px_64px] gap-2 px-1 font-display text-xs font-bold uppercase tracking-wider text-muted-foreground sm:grid">
                  <span>#</span>
                  <span>Logo</span>
                  <span>Tên ngắn</span>
                  <span className="text-center text-primary">Booyah</span>
                  <span className="text-center">Kill</span>
                  <span className="text-center text-primary">Points</span>
                </div>
                <div className="space-y-2">
                  {allTeams.map((t, i) => (
                    <div
                      key={t.key}
                      className={cn(
                        "grid grid-cols-[28px_36px_1fr] items-center gap-2 rounded-lg bg-muted/50 p-1.5 sm:grid-cols-[28px_36px_1fr_56px_56px_64px]",
                        i >= 15 && "opacity-60",
                      )}
                    >
                      <span
                        className={cn(
                          "grid h-8 place-items-center rounded font-display text-base font-black",
                          i < 3 ? "bg-foreground text-background" : "bg-primary text-primary-foreground",
                        )}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <ImagePick
                        value={state.logos[t.key] ?? view.logos[t.key]}
                        label={`Logo ${t.name}`}
                        onPick={(f) => pickLogo(t.key, f)}
                        onClear={() =>
                          setState((s) => {
                            const logos = { ...s.logos };
                            delete logos[t.key];
                            return { ...s, logos };
                          })
                        }
                      />
                      <Input
                        value={state.names[t.key] ?? ""}
                        onChange={(e) => setState((s) => ({ ...s, names: { ...s.names, [t.key]: e.target.value } }))}
                        placeholder={t.name}
                        aria-label={`Tên ngắn cho ${t.name}`}
                        className="h-9 font-semibold"
                      />
                      <div className="col-span-3 grid grid-cols-3 gap-2 text-center font-display text-lg font-bold sm:col-span-1 sm:contents">
                        <span className="text-primary">{t.booyah}</span>
                        <span>{t.kills}</span>
                        <span className="text-primary">{t.points}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Logo và tên ngắn được nhớ theo tên dài của team trong phòng, nên các trận sau tự dùng lại. Bảng hiện 15 đội đầu.
                </p>
              </>
            )}
          </Section>

            </TabsContent>
            <TabsContent value="mvp" className="space-y-4">
          <Section title="MVP">
            <div className="flex items-center gap-4">
              <ImagePick
                big
                value={state.mvpPhoto ?? (view.mvp.teamKey ? state.logos[view.mvp.teamKey] : null)}
                label="Ảnh MVP tổng"
                onPick={async (f) => {
                  // keep the whole photo (no square crop, which cut off the top of the head)
                  let src: string;
                  try {
                    src = await cutoutPhoto(f, 600, 860, MVP_PHOTO_MAX);
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Không đọc được ảnh này.");
                    return;
                  }
                  patch({ mvpPhoto: src, mvpPhotoFit: DEFAULT_PHOTO_FIT });
                  if (!(await imageHasBackground(src))) return;
                  const id = toast.loading("Đang xoá nền ảnh MVP tổng…");
                  try {
                    patch({ mvpPhoto: await removePhotoBackground(src, 600, 860, MVP_PHOTO_MAX) });
                    toast.success("Đã xoá nền ảnh MVP tổng.", { id });
                  } catch {
                    toast.error("Không xoá nền được ảnh này, ảnh sẽ được đặt trong khung.", { id });
                  }
                }}
                onClear={() => patch({ mvpPhoto: null, mvpPhotoFit: DEFAULT_PHOTO_FIT })}
              />
              <div className="grid flex-1 gap-3 text-sm sm:grid-cols-2">
                {view.match?.mvp ? (
                  <div className="space-y-0.5">
                    <div className="font-display text-xs font-bold uppercase tracking-wider text-primary">MVP trận {view.match.no}</div>
                    <b className="block truncate uppercase">{view.match.mvp.player}</b>
                    <span className="block truncate text-muted-foreground">
                      {view.match.mvp.team} · {view.match.mvp.kills} kill · {view.match.mvp.damage} dmg · {view.match.mvp.assists || 0} hỗ trợ
                    </span>
                  </div>
                ) : null}
                {view.mvp.player ? (
                  <div className="space-y-0.5">
                    <div className="font-display text-xs font-bold uppercase tracking-wider text-primary">MVP tổng ({view.played} trận)</div>
                    <b className="block truncate uppercase">{view.mvp.player}</b>
                    <span className="block truncate text-muted-foreground">
                      {view.mvp.team} · {view.mvp.kills} kill · {view.mvp.damage} dmg · {view.mvp.assists || 0} hỗ trợ
                    </span>
                  </div>
                ) : (
                  <p className="text-muted-foreground">MVP = người có nhiều kill nhất (bằng kill thì xét damage).</p>
                )}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <MvpPhotoAdjust
                view={view}
                fit={clampFit(state.mvpPhotoFit)}
                onChange={(mvpPhotoFit) => patch({ mvpPhotoFit })}
                disabled={!state.mvpPhoto || !view.mvp.player}
              />
              <p className="flex-1 text-xs text-muted-foreground">
                Ảnh này dùng cho MVP tổng, tải lên cùng kích thước với ảnh tuyển thủ từng trận. Bấm "Căn chỉnh" để kéo, phóng to hay thu nhỏ cho vừa toàn thân.
              </p>
            </div>
          </Section>

          <Section title="MVP từng trận — nhân vật, pet, vũ khí">
            <MvpCardEditor state={state} update={setState} />
          </Section>

            </TabsContent>
          </Tabs>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div ref={previewRef} className="grid place-items-center overflow-hidden rounded-2xl border border-primary/30 bg-ink shadow-neon">
            <ScaledBoard>
              <LiveBoard view={preview} playKey={play.key} intro={play.intro} only={pin} />
            </ScaledBoard>
          </div>
          <section className="ad-plate space-y-3 border border-primary/40 p-4" aria-label="Phát sóng">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide"><Zap className="size-5 text-primary" /> Phát sóng 1 nút</h2>
              <span className="text-xs text-muted-foreground">{hasMatch1 ? `Có dữ liệu ${fetchedCount}/${LIVE_MATCHES} trận` : "Cần dữ liệu trận 1"}</span>
            </div>
            <Button variant="neon" size="lg" className="h-14 w-full text-lg" disabled={!hasMatch1} onClick={playChain} title={hasMatch1 ? undefined : "Lấy kết quả trận 1 trước"}>
              <Play /> Phát trọn bộ
            </Button>
            <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
              {["BOOYAH", "MVP trận", "Bảng trận", "Bảng tổng", "Top 5 MVP", "Màn chờ", "Intro", "Hiện game"].map((t, i) => (
                <li key={t} className="flex items-center gap-1.5">{i > 0 && <span className="text-primary">→</span>}<span className="rounded bg-muted px-1.5 py-0.5 font-semibold text-foreground">{t}</span></li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">Sau trận 4, chuỗi kết thúc bằng MVP tổng → BOOYAH từng trận → CHAMPION rồi ẩn để hiện game.</p>
          </section>
          <SoundToggle />
          <div className="ad-plate flex flex-wrap items-center gap-1 p-1" role="group" aria-label="Xem lại trận">
            <span className="px-2 font-display text-xs font-bold uppercase tracking-wider text-muted-foreground">Xem lại</span>
            {state.results.map((r, i) => {
              const active = (shownFocus ?? (view.match ? view.match.no - 1 : -1)) === i;
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={active}
                  disabled={!r}
                  onClick={() => {
                    setFocus(i);
                    if (pin !== "mvp" && pin !== "match") setPin("match");
                    setPlay((p) => ({ key: p.key + 1, intro: false }));
                  }}
                  className={cn(
                    "flex-1 rounded-lg px-2 py-1.5 font-display text-sm font-bold uppercase transition-all duration-300 disabled:opacity-30",
                    active ? "bg-gradient-neon text-primary-foreground shadow-neon" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  Trận {i + 1}
                </button>
              );
            })}
          </div>
          <div className="ad-plate grid grid-cols-3 gap-1 p-1 sm:grid-cols-4" role="group" aria-label="Xem bảng">
            {(
              [
                [undefined, "Cả chuỗi"],
                ["mvp", preview.match ? `MVP trận ${preview.match.no}` : "MVP trận"],
                ["mvpTotal", "MVP tổng"],
                ["match", preview.match ? `Bảng trận ${preview.match.no}` : "Bảng trận"],
                ["total", "Bảng tổng"],
                ["mvpRace", "Top 5 MVP"],
                ["recap", "Booyah từng trận"],
                ["champion", "Champion"],
              ] as const
            ).map(([s, label]) => (
              <button
                key={label}
                type="button"
                aria-pressed={pin === s}
                disabled={(s === "match" && !preview.match) || (s === "mvp" && !preview.match?.mvp) || (s === "mvpTotal" && !view.mvp.player) || (s === "mvpRace" && !preview.mvpRace.length) || (s === "champion" && !preview.champion) || (s === "recap" && !preview.recap.length)}
                onClick={() => {
                  setPin(s);
                  setPlay((p) => ({ key: p.key + 1, intro: false }));
                }}
                className={cn(
                  "rounded-lg px-2 py-2 font-display text-sm font-bold uppercase transition-all duration-300 disabled:opacity-40",
                  pin === s ? "bg-gradient-neon text-primary-foreground shadow-neon" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Button
              variant="neon"
              onClick={() => {
                setPlay((p) => ({ key: p.key + 1, intro: true }));
                // OBS replays the same thing on its own (the latest match, from the pinned scene if any)
                void replayOnObs(pin).then((ok) =>
                  ok
                    ? toast.success("OBS cũng đang chuyển cảnh (1–2 giây).")
                    : toast.warning("Máy này chưa có link OBS — bấm \"Tạo link OBS\" bên dưới rồi dán link đó vào OBS để OBS tự chuyển cảnh theo."),
                );
              }}
            >
              <Play /> {preview.match?.booyah && !pin ? "Chuyển cảnh BOOYAH" : "Chuyển cảnh"}
            </Button>
            <Button variant="ghostNeon" onClick={() => setPlay((p) => ({ key: p.key + 1, intro: false }))}>
              <Rows3 /> Chạy lại bảng
            </Button>
            <Button variant="ghostNeon" onClick={fullscreen}>
              <Maximize2 /> Toàn màn hình
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <ExportMatchImage view={preview} />
            <ExportMvpMatchImage view={preview} />
            <ExportTotalImage view={view} />
            <ExportMvpTotalImage view={view} />
            <Button variant="ghostNeon" className="w-full sm:col-span-2" disabled={sendingBoards || !state.results[0]} onClick={() => void sendBoards(false)}>
              {sendingBoards ? <Loader2 className="animate-spin" /> : <Send />} Lưu ảnh bảng tổng + MVP tổng cho bot (/tongtran)
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Trên OBS: chuyển cảnh → BOOYAH của trận mới nhất → MVP trận đó (người nhiều kill nhất của đội BOOYAH, 9 giây) → bảng điểm trận đó (42 giây) → bảng tổng (đội dẫn đầu, tăng/giảm hạng). Sau trận 4: bảng tổng (42 giây) → MVP tổng → CHAMPION (1 phút) → bảng tổng.
          </p>
          <LiveObsPanel view={view} />
        </aside>
      </main>
    </div>
  );
}
