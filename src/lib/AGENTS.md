<!-- AGENT-MEMORY:BEGIN -->
## Image studio (poster + landscape) rules

- Scoreboard rendering lives in `src/lib/scoreboard-render.ts` as one canvas function driven by a timeline `time` (Infinity = final still); PNG, live preview and GIF all reuse it so they never drift apart.
- Template pixel geometry is measured against the 1121×1403 poster asset; if the template image changes, re-measure every coordinate constant.
- The template asset already has the four match pictures re-cropped (no stretching) and baked in; replace the asset rather than drawing match pictures at runtime.
- There are two template assets (MVP and TOP 1) with identical geometry except the bottom-left panel labels; `ScoreboardData.template` picks one, and the preview builds/caches effect layers per template.
- Looping poster effects live in `src/lib/scoreboard-fx.ts`; every period must divide `ANIM_LOOP` so the GIF loops seamlessly, and nothing is drawn at time=Infinity so the PNG stays identical to the template. Expensive blurs are baked once in `buildFx`, never per frame, because GIF export renders on a CPU canvas.
- The spinning logo uses pre-cut assets in `src/assets/fx/` (logo cut-out + background with the logo painted out); regenerate them if the template changes.
- GIF encoding (gifenc, CommonJS) is dynamically imported in the browser only, because static import breaks server rendering.
- AI extraction runs in a server function (`src/lib/ai/`) and returns logo/avatar boxes as image fractions; the browser crops them and discards near-uniform (empty-slot) crops.
- The landscape (1920×1080) OBS board lives in `src/lib/landscape/` (geometry, fx, render) with its own measured geometry and two template assets (MVP / champion); `ScoreboardData.layout` picks portrait or landscape, and its renderer uses absolute time (transition → data fill → endless loop) because OBS plays it live instead of as a GIF.
- Landscape background effects (lightning, fire, embers) are clipped to the area outside `FOREGROUND` rects so they read as behind the panels; keep those rects non-overlapping (even-odd clip).
- The room-logo frame is the user's ring art with its centre made see-through (`room-logo-frame-ring.png`); `live-match/room-logos.ts` draws a dark plate, then the logo scaled until its farthest visible pixel meets the measured ring ellipse, then the art on top. Re-measure `FRAME_RING` if the art changes.
<!-- AGENT-MEMORY:END -->
