<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Shared admin workspaces use revision-checked writes with field-level three-way merging, preserving unrelated simultaneous edits; OBS links and scene commands stay device-local.
- Name-code exports are derived from persistent team member records and per-team display settings, keeping individual and room exports consistent.
- Post-intro overlay (`GameHud`) uses transparent 3D-rendered mascot poses driven by the pure time-based engine in `src/lib/live/mascot-motion.ts` (position, rotateY turns, squash/stretch, gaits) and one rAF loop writing transforms to the DOM, not a rigged 3D model or per-frame React state; panel rects live in `HUD_LAYOUT` and are tested against the measured Free Fire HUD areas (`GAME_UI`) so they stay where the old boards sat.
- Public team pages (`RegShell`) stay ultra-light for weak phones: one small static WebP background and logo, CSS-only banners, no canvas/filters/3D/blend modes, promotions and weekly honours lazy-loaded when scrolled into view, and no runtime imports of the board engine.
- Admin/registration entrance animations move content but never animate opacity, so panels stay visible when a browser pauses or skips animations.
- Time slots are database rows edited by admins (`src/lib/time-slots/`); never hardcode slot lists, because every picker, board and validator must follow the admin list.
- /td scores by game ID through the congdong.ff.garena.vn league-score API (find-match → match) with an organiser session cookie kept server-side; the web builds the SVG board (`src/lib/scoring/td-board.ts`, live-board look rebuilt from the same assets and static instances of the live fonts, since resvg has no CSS/variable axes) and the bot rasterises it with resvg, so no admin page has to be open and web/bot pictures match. The board ships as one SVG plus two layers (fixed `base` with backdrop + room advert, per-request `top`) so the bot draws the base once, keeps it, shrinks logos and sends JPEG — keep filters out of `top`. Extra /td words (past day, dropped matches) are parsed server-side and stored with the request, never kept by the bot. In an ID-MK box `/td` skips the slot menu and scores the box's own `zalo_boxes.time_slot` looked up in the admin slot list (`tdBoxWindow`), so each room box only scores its slot.
- Scoring turns live in `td_credits`/`td_credit_log` and change only through the `td_grant`/`td_checkin`/`td_spend` database functions with unique refs, so retries never double-grant or double-charge; bought turns go through `td_purchases` (/mualuot → bill photo → admin confirms on the web, ref `buy:<id>`) and the bot announces decisions from its work poll.
- Web and bot scoring share the identity resolver for both registration sources; exact member IDs win over names, uniquely matched masked Garena IDs are supported, and the requester's regular-room board/slot wins conflicts so names/logos cannot drift between outputs.
- Fetching a MATCH ID ("Lấy") only loads data; OBS pages never replay or switch scenes on a new match, only on explicit replay/show commands, so a live game is never interrupted.
- /td identity anchors on the newest logo board holding the pasted game ID (slot-preferred); outside that board the newest registration wins instead of leaving teams blank.
- Room onboarding is recorded only after confirmed Zalo joins; shared registration URLs and videos are sent with exact member mentions through the persisted, step-resumable welcome helper, never exposing private team edit tokens in groups.
- Offscreen LiveBoard image exports reuse the page QueryClientProvider, because scene children read admin-defined time slots; restored four-match results also save held bot images independently of local match fetching, so reopening Live can recover /tongtran pictures.
- Registration boards share `logo_boards` with explicit room kind, board number and Vietnam play date; tournament rosters use `registration_teams`, while legacy slot participation stays an aggregate for Live identity so existing links keep working.
- Registration deadlines derive from the admin-configured slot start and are enforced at insertion and team-detail updates; the existing bot work poll snapshots board-specific rosters and resumes each ZIP independently, avoiding a new recurring scheduler or cross-box fallback.
- Registration board management lives in a shared component outside route modules, so both admin entry pages use the same controls without importing a split route component.
- Daily registration B1 rows are materialized idempotently on registration reads and the existing bot work poll using the unique room/slot/board/date identity; extra boards use server-selected sequential numbers and never reset earlier rosters.
- Board release/reminder timing is pure logic in board-selection.ts; the existing bot work poll queues automatic sends through a row-locked database function so restarts and concurrent polls do not duplicate releases.
- Room sheets share one SVG renderer between admin PNG downloads and bot exports; bot image normalization uses sharp in the external Node bot only, since resvg cannot decode stored WebP logos.
- Public regular-logo edits require a hashed private capability; board moves are transactional and retain the original entry if validation fails. Tournament board moves are likewise transactional and preserve separate historical days.
- One shared round avatar-frame asset is used by LIVE, browser logo exports and bot ZIPs, keeping the artwork identical across outputs.
