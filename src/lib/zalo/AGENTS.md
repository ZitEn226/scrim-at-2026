# Zalo bot rules

- Teams enter boards only when an admin replies with "TEAM GIỜ B# GIÁ" in a main or command box; automatic slot-change posts respect boardReleaseAt and only the newest due slot auto-posts (never backfill an older missed slot), while explicit /bang and /guiall bypass the release gate. /xoabang hides that day's registration board and removes the match board without deleting reusable team profiles or room boxes.
- Boxes live in `zalo_boxes`: `main` boxes (many), `command` boxes for admin-only board controls, and one `room` (ID/password) box per kind + slot + board number, reused every day; a board message takes its join link from its room box at render time (`renderBoard`), a link typed on the board overrides it for that day.
- Virtual slots are explicit `match_board_entries.is_virtual` rows with no registrant identity. Real registrations replace the lowest virtual seat before empty seats; `/slot` and reminders ignore virtual rows, and the first genuinely full board notifies the command admin once.
- Join requests are approved only in room boxes and only for the Zalo UIDs on that box's board today; every Zalo account has one member row/ID across all boxes.
- The bot has no anti-spam kicking (removed at the organiser's request); `zalo-bot/guard.mjs` still holds the shared settings/pay-info helpers (typed by `guard.d.mts`) that the bot, web and tests use, and the installers download it next to `bot.mjs`.
- Bot admins = saved admin IDs + the bot itself + owner/deputies of the box (read from Zalo), so organisers do not have to collect IDs.
- Overall table/MVP pictures wait for `/tongtran`; reminderWork derives five-minute buckets from configured starts, marks acknowledged deliveries, and mentions only real registrants with incomplete board-specific details.
