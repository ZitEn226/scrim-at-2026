import { useState } from "react";
import { Check, Palette } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { HEX_RE, NAME_COLORS, normalizeHex } from "@/lib/name-code/name-code";
import { cn } from "@/lib/utils";

/** Swatch button + palette of name-code colours, with a free #RRGGBB box. */
export function ColorPicker({ value, onChange, disabled, label = "Chọn màu" }: { value: string; onChange: (hex: string) => void; disabled?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(value);
  const cur = normalizeHex(value);
  const name = NAME_COLORS.find((c) => c.hex === cur)?.label ?? cur;
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setCustom(cur); }}>
      <PopoverTrigger asChild>
        <Button variant="outline" type="button" disabled={disabled} aria-label={`${label}: ${name}`} className="h-9 gap-2 px-2 text-xs">
          <span className="size-5 rounded border border-foreground/30" style={{ background: cur }} />
          <span className="max-w-[110px] truncate">{name}</span>
          <Palette className="size-3.5 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-3" align="start">
        <div className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="grid grid-cols-8 gap-1.5">
          {NAME_COLORS.map((c) => (
            <Button
              key={c.hex}
              type="button"
              variant="outline"
              size="icon"
              title={`${c.label} ${c.hex}`}
              aria-label={c.label}
              onClick={() => { onChange(c.hex); setOpen(false); }}
              className={cn("relative grid size-7 place-items-center rounded border transition-transform hover:scale-110", c.hex === cur ? "border-primary ring-2 ring-primary" : "border-foreground/25")}
              style={{ background: c.hex }}
            >
              {c.hex === cur && <Check className="size-3.5 text-primary drop-shadow" />}
            </Button>
          ))}
        </div>
        <form
          className="mt-3 flex items-center gap-2"
          onSubmit={(e) => { e.preventDefault(); const v = custom.trim().startsWith("#") ? custom.trim() : `#${custom.trim()}`; if (HEX_RE.test(v)) { onChange(v.toUpperCase()); setOpen(false); } }}
        >
          <input type="color" value={HEX_RE.test(custom) ? custom : cur} onChange={(e) => setCustom(e.target.value.toUpperCase())} aria-label="Bảng màu tự do" className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent" />
          <input value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={7} aria-label="Mã màu #RRGGBB" className="h-8 min-w-0 flex-1 rounded border border-border bg-background px-2 font-mono text-xs uppercase" placeholder="#FF0000" />
          <Button type="submit" className="h-8 px-2 text-xs">Dùng</Button>
        </form>
        <p className="mt-2 text-[11px] text-muted-foreground">#FFFFFF (trắng) là màu mặc định của CODE TÊN.</p>
      </PopoverContent>
    </Popover>
  );
}

/** How a name code reads in game: coloured text on a dark nameplate (black = default white). */
export function NamePreview({ text, color, className }: { text: string; color: string; className?: string }) {
  const hex = normalizeHex(color);
  return (
    <span className={cn("inline-flex max-w-full items-center truncate rounded bg-ink/90 px-2 py-0.5 text-sm font-bold ring-1 ring-foreground/15", className)} style={{ color: hex === "#000000" ? undefined : hex, textShadow: "0 1px 2px rgb(0 0 0 / 0.9)" }}>
      {text || "—"}
    </span>
  );
}
