import { useState } from "react";
import { Check, ChevronDown, Loader2, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { slotRange, type TimeSlotDef } from "@/lib/time-slots/time-slots";
import { cn } from "@/lib/utils";

export type TournamentBoardChoice = {
  id: string;
  timeSlot: string | null;
  boardNo: number;
  count: number;
  seats: number;
};

/** Compact two-level picker: main time first, then only that time's boards. */
export function TournamentBoardPicker({
  timeSlots,
  boards,
  selected,
  onToggle,
  disabled = false,
  busyId = null,
}: {
  timeSlots: TimeSlotDef[];
  boards: TournamentBoardChoice[];
  selected: string[];
  onToggle: (board: TournamentBoardChoice) => void;
  disabled?: boolean;
  busyId?: string | null;
}) {
  const [open, setOpen] = useState<string[]>(() => [...new Set(boards.filter((b) => selected.includes(b.id) && b.timeSlot).map((b) => b.timeSlot!))]);
  return (
    <div className="space-y-2" role="group" aria-label="Khung giờ và bảng phòng giải">
      {timeSlots.map((slot) => {
        const choices = boards.filter((b) => b.timeSlot === slot.code).sort((a, b) => a.boardNo - b.boardNo);
        const expanded = open.includes(slot.code);
        const joined = choices.filter((b) => selected.includes(b.id)).length;
        return (
          <div key={slot.code} className="overflow-hidden rounded-xl border border-border bg-background/40">
            <button
              type="button"
              className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-muted/50"
              aria-expanded={expanded}
              aria-controls={`boards-${slot.code}`}
              onClick={() => setOpen((old) => old.includes(slot.code) ? old.filter((s) => s !== slot.code) : [...old, slot.code])}
            >
              <span className="font-display text-xl font-bold">{slot.code}</span>
              <span className="text-xs text-muted-foreground">{slotRange(slot)}</span>
              <span className="ms-auto text-xs text-muted-foreground">{joined ? `${joined} đã chọn` : `${choices.length} bảng`}</span>
              <ChevronDown className={cn("size-4 shrink-0 transition-transform", expanded && "rotate-180")} />
            </button>
            {expanded && (
              <div id={`boards-${slot.code}`} className="border-t border-border p-2">
                {!choices.length ? <p className="p-2 text-sm text-muted-foreground">Chưa có bảng mở.</p> : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {choices.map((board) => {
                      const on = selected.includes(board.id);
                      const busy = busyId === board.id;
                      return (
                        <Button
                          key={board.id}
                          type="button"
                          variant="ghostNeon"
                          aria-pressed={on}
                          aria-label={`${on ? "Bỏ chọn" : "Tham gia"} ${slot.code} B${board.boardNo}`}
                          disabled={disabled || !!busyId || (!on && board.count >= board.seats)}
                          onClick={() => onToggle(board)}
                          className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 px-1", on && "border-primary bg-primary text-primary-foreground")}
                        >
                          <span className="font-display text-lg font-bold">B{board.boardNo}</span>
                          <span className="flex items-center gap-1 text-[11px]">
                            {busy ? <Loader2 className="size-3 animate-spin" /> : on ? <Check className="size-3" /> : <Plus className="size-3" />}
                            {on ? "Đã chọn" : `${board.count}/${board.seats}`}
                          </span>
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
