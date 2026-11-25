import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

import { Slider } from "@/components/ui/slider";
import { getSfxPrefs, onSfxPrefs, setSfxPrefs, type SfxPrefs } from "@/lib/live/sfx";

/** On/off + volume for the board's sound design (saved on this device). */
export function SoundToggle() {
  const [p, setP] = useState<SfxPrefs>({ on: true, volume: 0.8 });
  useEffect(() => {
    setP(getSfxPrefs());
    return onSfxPrefs(setP);
  }, []);
  return (
    <div className="ad-plate flex items-center gap-3 px-3 py-2">
      <button
        type="button"
        aria-pressed={p.on}
        onClick={() => setSfxPrefs({ on: !p.on })}
        className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-foreground"
      >
        {p.on ? <Volume2 className="size-4 text-primary" /> : <VolumeX className="size-4 text-muted-foreground" />}
        {p.on ? "Âm thanh bật" : "Âm thanh tắt"}
      </button>
      <Slider
        aria-label="Âm lượng"
        className="flex-1"
        min={0}
        max={100}
        step={1}
        disabled={!p.on}
        value={[Math.round(p.volume * 100)]}
        onValueChange={([v]) => setSfxPrefs({ volume: (v ?? 80) / 100 })}
      />
    </div>
  );
}
