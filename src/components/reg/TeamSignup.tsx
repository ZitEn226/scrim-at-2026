import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Crop,
  ImagePlus,
  Loader2,
  LogIn,
  Pencil,
  Send,
} from "lucide-react";

import { TeamParticipation } from "@/components/live/TeamParticipation";
import { LazyPromoCarousel, LazyWeeklyHonors, WhenVisible } from "@/components/reg/Deferred";
import { RegShell } from "@/components/reg/RegShell";
import { LogoCropDialog } from "@/components/reg/LogoCropDialog";
import { RegMemberCodes } from "@/components/reg/RegMemberCodes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  codeRowsError,
  codeRowsPayload,
  emptyCodeRows,
  type MemberCodeRow,
} from "@/lib/live-match/member-codes";
import { randomTeamKey, teamAccessSchema, teamDetailsSchema } from "@/lib/live-match/team-sharing";
import {
  getTeamRegistrationFn,
  joinTournamentBoardFn,
  registerSharedTeamFn,
  saveInvitedTeamFn,
} from "@/lib/live-match/team-sharing.functions";
import { listTournamentBoardsFn } from "@/lib/logo-boards/logo-boards.functions";
import { slotRange } from "@/lib/time-slots/time-slots";
import { useTimeSlots } from "@/lib/time-slots/use-time-slots";
import { cn } from "@/lib/utils";

/** Any id works: every sign-up link registers into the admin's single main list. */
export const MAIN_SIGNUP_ID = "00000000-0000-0000-0000-000000000000";

const STEPS = ["Tên team", "Khung giờ", "Code tên"] as const;

/**
 * Public team sign-up, one step at a time: 1) logo + long & short team name, 2) time slots,
 * 3) member game IDs & code names, then everything is sent together. No password step.
 */
export function TeamSignup({ collectionId }: { collectionId: string }) {
  const [step, setStep] = useState(0);
  const [gameName, setGameName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [codes, setCodes] = useState<MemberCodeRow[]>(emptyCodeRows);
  const [logo, setLogo] = useState<string | null>(null);
  const [logoHd, setLogoHd] = useState<string | undefined>(undefined);
  const [access, setAccess] = useState<{ id: string; key: string } | null>(null);
  const [editUrl, setEditUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [cropping, setCropping] = useState(false);
  const timeSlots = useTimeSlots();
  const boards = useQuery({
    queryKey: ["tournament-boards"],
    queryFn: () => listTournamentBoardsFn(),
    refetchInterval: 15000,
  });
  const storageKey = `custom-at-my-team-${collectionId}`;
  useEffect(() => {
    try {
      const parsed = teamAccessSchema.safeParse(
        JSON.parse(localStorage.getItem(storageKey) ?? "null"),
      );
      if (parsed.success) {
        setAccess(parsed.data);
        setEditUrl(`${window.location.origin}/team/${parsed.data.id}#${parsed.data.key}`);
      }
    } catch {
      /* no previous submission */
    }
  }, [storageKey]);
  const registration = useQuery({
    queryKey: ["team-registration", collectionId],
    queryFn: () => getTeamRegistrationFn({ data: { id: collectionId } }),
    retry: false,
  });

  const nameError = () => {
    if (!gameName.trim()) return "Nhập tên dài của team trong phòng.";
    if (!displayName.trim()) return "Nhập tên ngắn của team trong phòng.";
    if (!teamDetailsSchema.safeParse({ displayName: displayName.trim(), logo, logoHd }).success)
      return "Chọn logo hợp lệ (PNG, JPG, WebP).";
    return "";
  };
  const next = () => {
    const err = step === 0 ? nameError() : "";
    setMessage(err);
    if (!err) setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const submit = async () => {
    const err = nameError();
    if (err) {
      setStep(0);
      setMessage(err);
      return;
    }
    if (!slots.length) {
      setStep(1);
      setMessage("Chọn ít nhất một bảng giải.");
      return;
    }
    const codeError = codeRowsError(codes);
    if (codeError) {
      setMessage(codeError);
      return;
    }
    const details = teamDetailsSchema.parse({ displayName: displayName.trim(), logo, logoHd });
    const members = codeRowsPayload(codes);
    setBusy(true);
    setMessage("");
    try {
      // Persist the claim before requesting registration so a network retry cannot lose ownership.
      const pendingKey = `${storageKey}-pending`;
      const savedKey = localStorage.getItem(pendingKey);
      const key = savedKey && /^[a-f0-9]{48}$/.test(savedKey) ? savedKey : randomTeamKey();
      localStorage.setItem(pendingKey, key);
      const { loginName, ...result } = await registerSharedTeamFn({
        data: { id: collectionId, gameName, key },
      });
      localStorage.setItem(storageKey, JSON.stringify(result));
      await saveInvitedTeamFn({
        data: { ...result, ...details, ...(members.length ? { members } : {}) },
      });
      await registration.refetch();
      const failed: string[] = [];
      for (const slot of slots) {
        try {
          await joinTournamentBoardFn({ data: { ...result, boardId: slot, join: true } });
        } catch {
          failed.push(slot);
        }
      }
      localStorage.removeItem(pendingKey);
      setAccess(result);
      setEditUrl(`${window.location.origin}/team/${result.id}#${result.key}`);
      setMessage(
        `Đã đăng ký team ${displayName.trim()}${
          slots.length
            ? ` vào khung ${
                slots
                  .filter((s) => !failed.includes(s))
                  .map((id) => boards.data?.find((b) => b.id === id)?.title ?? "bảng")
                  .join(", ") || "—"
              }`
            : ""
        }${members.length ? `, ${members.length} thành viên` : ""}. Tên đăng nhập team: ${loginName}.${failed.length ? ` Chưa vào được khung ${failed.map((id) => boards.data?.find((b) => b.id === id)?.title ?? "bảng").join(", ")} — chọn lại bên dưới.` : ""}`,
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Không đăng ký được team.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <RegShell kicker="Custom AT · Free Fire · Đăng ký team" title="Đăng ký" accent="Team">
      <div className="space-y-8">
        <div>
          {access ? (
            <div className="space-y-6">
              <TeamParticipation access={access} />
              <section className="rg-panel space-y-4 p-5 sm:p-7">
                <span className="rg-tag">Link chỉnh sửa riêng</span>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={editUrl}
                    aria-label="Link chỉnh sửa của team bạn"
                    className="rg-input min-w-0 text-xs normal-case"
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <Button
                    variant="ghostNeon"
                    size="icon"
                    className="h-[52px] w-[52px] rounded-none"
                    aria-label="Sao chép link chỉnh sửa"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(editUrl);
                        setMessage("Đã sao chép link chỉnh sửa.");
                      } catch {
                        setMessage("Hãy chọn và sao chép link bên cạnh.");
                      }
                    }}
                  >
                    <Copy />
                  </Button>
                </div>
                <Button variant="neon" className="h-12 w-full" asChild>
                  <a href={editUrl}>
                    <Pencil /> Sửa thông tin team & thành viên
                  </a>
                </Button>
                <p className="rg-hint">
                  Giữ riêng link này để sửa trên thiết bị khác; không gửi cho đội khác.
                </p>
              </section>
            </div>
          ) : registration.isPending ? (
            <p role="status" className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" /> Đang tải…
            </p>
          ) : registration.isError || !registration.data?.open ? (
            <div role="alert" className="rg-panel p-6">
              <span className="rg-tag">Đã đóng</span>
              <p className="mt-4 text-lg">Link đăng ký đã đóng hoặc không tồn tại.</p>
            </div>
          ) : (
            <form
              className="rg-panel space-y-6 p-5 sm:p-8"
              onSubmit={(e) => {
                e.preventDefault();
                if (step < STEPS.length - 1) next();
                else void submit();
              }}
            >
              <ol className="grid grid-cols-3 gap-2" aria-label="Các bước đăng ký">
                {STEPS.map((label, i) => (
                  <li key={label}>
                    <button
                      type="button"
                      disabled={busy || i > step}
                      onClick={() => setStep(i)}
                      aria-current={i === step ? "step" : undefined}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg border px-2 py-2 text-left text-sm font-semibold transition-colors",
                        i === step
                          ? "border-primary bg-primary/10 text-foreground"
                          : i < step
                            ? "border-primary/40 text-foreground"
                            : "border-border text-muted-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-6 shrink-0 place-items-center rounded-full text-xs",
                          i <= step ? "bg-primary text-primary-foreground" : "bg-muted",
                        )}
                      >
                        {i < step ? <Check className="size-3.5" /> : i + 1}
                      </span>
                      <span className="truncate">{label}</span>
                    </button>
                  </li>
                ))}
              </ol>

              {step === 0 && (
                <>
                  <span className="rg-tag">1 · Tạo tên team</span>
                  <p className="rg-note">
                    Ghi <b>ĐÚNG</b> tên dài và tên ngắn giống hệt tên team bạn sẽ dùng trong phòng —
                    logo và bảng điểm khớp theo hai tên này.
                  </p>
                  <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
                    <div className="flex flex-col items-center gap-2">
                      <button
                        type="button"
                        className="rg-logo-pick"
                        aria-label="Chọn logo team"
                        disabled={busy}
                        onClick={() => fileRef.current?.click()}
                      >
                        {logo ? (
                          <img src={logo} alt="Logo team" className="size-full object-contain" />
                        ) : (
                          <ImagePlus className="size-9 text-primary" />
                        )}
                      </button>
                      <span className="rg-label">Logo team</span>
                      {logoFile && (
                        <Button
                          type="button"
                          variant="ghostNeon"
                          size="sm"
                          disabled={busy}
                          onClick={() => setCropping(true)}
                        >
                          <Crop /> Căn chỉnh
                        </Button>
                      )}
                    </div>
                    <div className="space-y-5">
                      <div className="space-y-2">
                        <label htmlFor="game-name" className="rg-label">
                          Tên dài của team trong phòng
                        </label>
                        <Input
                          id="game-name"
                          value={gameName}
                          onChange={(e) => setGameName(e.target.value)}
                          maxLength={80}
                          disabled={busy}
                          className="rg-input"
                          placeholder="VD: FLUHN ESPORTS"
                        />
                        <p className="rg-hint">Đúng tên team hiển thị trong phòng custom</p>
                      </div>
                      <div className="space-y-2">
                        <label htmlFor="display-name" className="rg-label">
                          Tên ngắn của team trong phòng
                        </label>
                        <Input
                          id="display-name"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          maxLength={80}
                          disabled={busy}
                          className="rg-input"
                          placeholder="VD: FLUHN"
                        />
                        <p className="rg-hint">Tên này hiện trên bảng điểm</p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {step === 1 && (
                <>
                  <span className="rg-tag">2 · Chọn khung giờ</span>
                  <p className="rg-hint">
                    Bấm để chọn một hoặc nhiều khung giờ team sẽ đánh. Có thể đổi lại sau khi gửi.
                  </p>
                  <div
                    className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                    role="group"
                    aria-label="Khung giờ custom"
                  >
                    {timeSlots.map((s) => {
                      const choices = boards.data?.filter((b) => b.timeSlot === s.code) ?? [];
                      return (
                        <div key={s.code} className="space-y-2">
                          <span className="rg-label">
                            {s.code} · {slotRange(s)}
                          </span>
                          {choices.length === 0 && <p className="rg-hint">Chưa có bảng mở</p>}
                          {choices.map((b) => {
                            const on = slots.includes(b.id);
                            return (
                              <Button
                                key={b.id}
                                type="button"
                                variant="ghostNeon"
                                aria-pressed={on}
                                disabled={busy || b.count >= b.seats}
                                onClick={() =>
                                  setSlots((x) => (on ? x.filter((y) => y !== b.id) : [...x, b.id]))
                                }
                                className={cn(
                                  "flex min-h-16 flex-col items-center justify-center rounded-xl border px-2 py-2 transition-colors",
                                  on
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border hover:border-primary/60",
                                )}
                              >
                                <span className="font-display text-2xl font-bold">{b.title}</span>
                                <span className="text-xs opacity-80">
                                  {b.playDate} · {b.count}/{b.seats}
                                </span>
                              </Button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <span className="rg-tag">3 · Code tên thành viên</span>
                  <p className="rg-note text-sm">
                    Ghi <b>ĐÚNG ID GAME</b> và <b>tên code</b> muốn hiện (được viết có dấu, VD:{" "}
                    <b>AT. Minh Quân</b>). Tên code sẽ hiện <b>trong game</b>, trên màn hình{" "}
                    <b>BOOYAH</b> và <b>MVP</b>. Ảnh thành viên up sau ở link chỉnh sửa riêng.
                  </p>
                  <RegMemberCodes
                    value={codes}
                    onChange={setCodes}
                    disabled={busy}
                    onTeamName={(t) => {
                      if (!gameName.trim()) setGameName(t);
                      if (!displayName.trim()) setDisplayName(t);
                    }}
                  />
                </div>
              )}

              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (
                    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
                    file.size > 10 * 1024 * 1024
                  ) {
                    setMessage("Chọn ảnh PNG, JPG hoặc WebP dưới 10 MB.");
                    return;
                  }
                  setMessage("");
                  setLogoFile(file);
                  setCropping(true);
                }}
              />
              <LogoCropDialog
                file={cropping ? logoFile : null}
                onCancel={() => setCropping(false)}
                onDone={(out) => {
                  setLogo(out.logo);
                  setLogoHd(out.logoHd);
                  setCropping(false);
                }}
              />
              <div className="flex gap-2">
                {step > 0 && (
                  <Button
                    type="button"
                    variant="ghostNeon"
                    className="h-14"
                    disabled={busy}
                    onClick={() => {
                      setMessage("");
                      setStep((s) => s - 1);
                    }}
                  >
                    <ArrowLeft /> Quay lại
                  </Button>
                )}
                {step < STEPS.length - 1 ? (
                  <Button
                    type="submit"
                    variant="neon"
                    className="rg-sweep h-14 flex-1 text-lg"
                    disabled={busy}
                  >
                    Tiếp: {STEPS[step + 1]} <ArrowRight />
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    variant="neon"
                    className="rg-sweep h-14 flex-1 text-lg"
                    disabled={busy}
                  >
                    {busy ? <Loader2 className="animate-spin" /> : <Send />} Gửi đăng ký team
                  </Button>
                )}
              </div>
            </form>
          )}
          {message && (
            <p role="status" className="rg-note mt-4 break-words text-sm">
              {message}
            </p>
          )}
          <Link to="/team-login" className="mt-4 flex items-center gap-2 text-sm underline">
            <LogIn className="size-4" /> Thành viên đội đã đăng ký? Đăng nhập team
          </Link>
        </div>

        <WhenVisible minHeight={200}>
          <LazyPromoCarousel />
        </WhenVisible>
        <WhenVisible minHeight={200}>
          <LazyWeeklyHonors />
        </WhenVisible>
      </div>
    </RegShell>
  );
}
