# Zalo bot rules

- The bot never takes payments or posts schedules on its own: teams enter boards only when an admin replies to a player's message with "TEAM GIỜ B# GIÁ" in a main box (`acceptsRegistration`); the price picks the room type from the board templates. Replying "/huy" (optionally narrowed by time/board/price/team) takes that player's slot off today's board (`cancelFromReply`), so admins never edit boards by hand for cancellations.
- Boxes live in `zalo_boxes`: `main` boxes (many) and one `room` (ID/password) box per kind + slot + board number, reused every day; a board message takes its join link from its room box at render time (`renderBoard`), a link typed on the board overrides it for that day.
- Join requests are approved only in room boxes and only for the Zalo UIDs on that box's board today; every Zalo account has one member row/ID across all boxes.
- The bot has no anti-spam kicking (removed at the organiser's request); `zalo-bot/guard.mjs` still holds the shared settings/pay-info helpers (typed by `guard.d.mts`) that the bot, web and tests use, and the installers download it next to `bot.mjs`.
- Bot admins = saved admin IDs + the bot itself + owner/deputies of the box (read from Zalo), so organisers do not have to collect IDs.
- Overall table/MVP pictures saved by the live page always wait for `/tongtran` in a box; reminders are server-computed (`reminderWork`) and marked per board so each is sent once.
