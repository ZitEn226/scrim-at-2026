import { useRef, useState } from "react";
import { ImagePlus, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LiveEditorState } from "@/lib/live-match/board";
import { containLogo } from "@/lib/live-match/image";
import { teamKey } from "@/lib/live-match/standings";

type Patch = (fn: (s: LiveEditorState) => LiveEditorState) => void;

/** Team name from a logo file name: "FX Esports.png" → "FX Esports". */
export function nameFromFile(fileName: string) {
  return fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/** Adds (or updates) a team in the saved list, with an optional logo and display name. */
export function addTeam(s: LiveEditorState, gameName: string, logo?: string, display?: string): LiveEditorState {
  const name = gameName.trim().slice(0, 80);
  const key = teamKey(name);
  if (!key) return s;
  const roster = s.roster.some((r) => teamKey(r) === key) ? s.roster : [...s.roster, name];
  return {
    ...s,
    roster,
    logos: logo ? { ...s.logos, [key]: logo } : s.logos,
    names: display?.trim() ? { ...s.names, [key]: display.trim().slice(0, 80) } : s.names,
  };
}

/**
 * Lets the organiser send every team's logo together with its name before (or without)
 * fetching any match; the board matches them by in-game team name.
 */
export function TeamLibrary({ state, update }: { state: LiveEditorState; update: Patch }) {
  const [gameName, setGameName] = useState("");
  const [display, setDisplay] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const oneRef = useRef<HTMLInputElement>(null);
  const bulkRef = useRef<HTMLInputElement>(null);

  const add = () => {
    if (!teamKey(gameName)) {
      toast.error("Nhập tên dài của team trong phòng trước.");
      return;
    }
    update((s) => addTeam(s, gameName, logo ?? undefined, display));
    toast.success(`Đã thêm đội ${display.trim() || gameName.trim()}`);
    setGameName("");
    setDisplay("");
    setLogo(null);
  };

  const bulk = async (files: File[]) => {
    setBulkBusy(true);
    let ok = 0;
    for (const f of files) {
      const name = nameFromFile(f.name);
      if (!teamKey(name)) continue;
      try {
        const img = await containLogo(f);
        update((s) => addTeam(s, name, img));
        ok++;
      } catch {
        toast.error(`Không đọc được ảnh ${f.name}`);
      }
    }
    setBulkBusy(false);
    if (ok) toast.success(`Đã thêm logo cho ${ok} đội`);
  };

  const remove = (name: string) =>
    update((s) => {
      const key = teamKey(name);
      const logos = { ...s.logos };
      const names = { ...s.names };
      delete logos[key];
      delete names[key];
      return { ...s, roster: s.roster.filter((r) => teamKey(r) !== key), logos, names };
    });

  return (
    <div className="space-y-3">
      <form
        className="grid gap-2 sm:grid-cols-[40px_1fr_1fr_auto] sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <button
          type="button"
          onClick={() => oneRef.current?.click()}
          aria-label="Chọn logo đội"
          className="grid size-10 place-items-center overflow-hidden rounded-full border border-primary/50 bg-background text-muted-foreground hover:border-primary hover:text-primary"
        >
          {logo ? <img src={logo} alt="" className="size-full object-contain" /> : <ImagePlus className="size-4" />}
        </button>
        <input
          ref={oneRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              setLogo(await containLogo(f));
              if (!gameName) setGameName(nameFromFile(f.name));
            } catch {
              toast.error("Không đọc được ảnh này.");
            }
          }}
        />
        <Input value={gameName} onChange={(e) => setGameName(e.target.value)} placeholder="Tên dài trong phòng (VD: FLUHN ESP)" aria-label="Tên dài của team trong phòng" className="h-10" />
        <Input value={display} onChange={(e) => setDisplay(e.target.value)} placeholder="Tên ngắn trong phòng (VD: FLUHN)" aria-label="Tên ngắn của team trong phòng" className="h-10" />
        <Button type="submit" variant="neon" className="h-10">
          <Plus /> Thêm đội
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghostNeon" size="sm" disabled={bulkBusy} onClick={() => bulkRef.current?.click()}>
          {bulkBusy ? <Loader2 className="animate-spin" /> : <Upload />} Tải nhiều logo cùng lúc
        </Button>
        <span className="text-xs text-muted-foreground">Đặt tên file theo tên dài của team trong phòng, VD: FX.png, BRU.png</span>
        <input
          ref={bulkRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) bulk(files);
          }}
        />
      </div>

      {state.roster.length > 0 ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {state.roster.map((name) => {
            const key = teamKey(name);
            return (
              <div key={key} className="flex items-center gap-2 rounded-lg bg-muted/50 p-1.5">
                <div className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-background">
                  {state.logos[key] ? <img src={state.logos[key]} alt="" className="size-full object-contain" /> : null}
                </div>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate font-semibold">{state.names[key] || name}</div>
                  {state.names[key] ? <div className="truncate text-xs text-muted-foreground">Tên dài: {name}</div> : null}
                </div>
                <Button type="button" variant="ghost" size="icon" aria-label={`Xoá đội ${name}`} onClick={() => remove(name)}>
                  <Trash2 />
                </Button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có đội nào. Thêm trước giờ thi đấu để bảng có logo ngay từ trận đầu.</p>
      )}
    </div>
  );
}
