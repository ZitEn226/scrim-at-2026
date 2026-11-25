# Live match board rules

- Each MATCH ID is fetched separately (search → single_match_id → match_data) and totals are added up in our code, because matchstats rejects multi-match requests across events.
- Team logos and display names on the live board are keyed by `teamKey(in-game name)` so they carry over to later matches automatically.
- Rank movement compares overall standings with and without the latest match slot; new `BoardView` fields carry zod defaults so rows saved before them still parse.
- Hand-registered teams live in `LiveEditorState.roster` (in-game names) with logos/names keyed by `teamKey`, so a logo sent before any match attaches automatically when that name appears in matchstats.
- Match MVP loadouts reference ids in the bundled `ff-catalog.json` (images are CDN assets); matchstats player data (`op`: skills, pet, weapons, extra stats) is mapped to catalog ids by name aliases in `ff-catalog.ts`, and a slot picked by hand always wins over the auto-filled one.
- Saved teams (logos/names keyed by `teamKey`) are matched to in-game names with `matchTeamKey` (`src/lib/live-match/team-match.ts`: accent/punctuation-insensitive, filler words, tag prefix; ambiguous → no match) inside `buildBoardView`, so bulk-uploaded logo file names need not be spelled exactly like matchstats.
- `buildBoardView(state, focus)` can re-open an earlier match slot for the editor preview and per-match PNG exports; totals and rank movement always stay on the latest match, and OBS only ever receives the unfocused view.
