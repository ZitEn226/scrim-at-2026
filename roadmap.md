# Roadmap

## Request 2026-11-30 — HUB PIC theo bảng LIVE và căn MapTeamBG
- [x] ScoreboardBackground giữ bố cục nghiêng 12 hạng và bốn vạch điểm của ảnh 1, nhưng dùng đỏ–than, viền neon, brush và nhãn violet của bảng LIVE/HUB PIC cũ.
- [x] ScoreboardTab đúng là cụm tiêu đề trong ảnh 14: OVERALL STANDINGS / ELIMS / TOTAL PTS có chữ, nghiêng và đồng bộ đỏ–than; giữ kích thước gốc 169×22 và 939×1675.
- [x] Ghép ScoreboardTab lên ScoreboardBackground trong ảnh xem trước trang quản trị; đã kiểm tra bố cục bằng ảnh ghép thật, không cắt chữ.
- [x] Xoá vạch cũ và căn vạch chia MapTeamBG về tâm x=109 theo ảnh game; ngoài vùng vạch, artwork gốc không đổi.
- [x] ZIP có đúng 43 tệp, chỉ 3 tệp yêu cầu thay đổi và 40 tệp còn lại giữ nguyên byte; tải thử từ trang chính thức khớp từng byte, ZIP không lỗi.

## Request 2026-11-29 — admin xoá logo/đội mọi lúc
- [x] Nút thùng rác của admin xoá logo phòng thường và đội phòng giải mọi lúc, không bị chốt 5 phút.
- [x] Giữ giới hạn cho người chơi; chỉ phiên admin mới dùng được quyền xoá đặc biệt; bot /huy dùng cùng đường xoá admin.
- [x] Đã thử xoá thật trên bảng thường/giải đóng và quá hạn, xác nhận quyền anon/authenticated bị từ chối, dọn toàn bộ dữ liệu thử; 353 kiểm thử và typecheck đạt.
- [ ] Xuất bản để nút xoá trên trang chính thức nhận bản sửa; thử lại đội thật do người dùng chọn.

## Request 2026-11-29 — admin đóng/mở bảng mọi lúc
- [x] Admin đóng hoặc mở lại bảng bất cứ lúc nào; mở lại sau giờ chốt cho phép đăng ký/sửa tiếp.
- [x] Giữ chốt tự động trước 5 phút khi admin chưa mở lại; kiểm tra web, database và bot.
- [x] Sửa thêm bảng khi số bảng đề xuất đã tồn tại; chọn số tiếp theo và hiển thị đúng tên bảng mới.
- [x] Thử admin thật trên bảng 10H tạm: đóng làm ẩn link, mở lại nhận logo, xoá đội/bảng thử; 353 kiểm thử và typecheck đạt.
- [ ] Hướng dẫn cập nhật bot giữ phiên Zalo; publish/cài lại và thử Zalo thật cần thao tác của người dùng.

## Request 2026-11-29 — /autobang theo khung giờ, đúng 8 phút
- [x] `/autobang 18H` bật được trước 18:08 và tự gửi mọi bảng 18H ngay từ lúc bật; từ 18:08 trở đi không tự gửi nữa.
- [x] Cho phép bật/dừng nhiều khung giờ; bảng mới thêm trong khung đã bật cũng được áp dụng; admin dừng bất kỳ lúc nào.
- [x] Giữ /them, gửi tay và tính điểm; thử 6 bảng trên hai khung tạm, bảng thêm muộn, dừng riêng/tất cả và chặn lượt chờ sau mốc.

## Request 2026-11-29 — /them nhiều team
- [x] `/them A,B,C` trong box ID-MK dùng giờ/bảng/loại phòng của box; hỗ trợ ghi đủ giờ/bảng/giá trong lệnh.
- [x] Thêm nhiều team thật cùng lúc, chặn trùng và vượt sức chứa; giữ quy tắc chỉ tự phát bảng khi đã /autobang.
- [x] Cập nhật hướng dẫn, kiểm thử và thử lệnh qua API bot bằng dữ liệu tạm đã dọn.

## Request 2026-11-29 — /autobang và /stopautobang
- [x] Mọi bảng mặc định không tự gửi; thêm lệnh bật/dừng và chặn cả lượt tự động đang chờ.
- [x] Đã nâng lên công tắc theo khung giờ, nhiều khung và mốc +8 phút ở mục mới nhất.
- [x] Giữ `/bang` và `/guiall` gửi tay; cập nhật hướng dẫn, 351 kiểm thử đạt và thử hai lệnh qua API bot bằng bảng tạm đã dọn.
- [ ] Xuất bản, cài lại bot và thử hai lệnh trong Zalo thật — cần máy và tài khoản Zalo của người dùng.

## Request 2026-11-29 — dòng gợi ý LINK IDMK đầu bảng
- [x] Thêm dòng "LINK IDMK ở cuối tin nhắn — bấm Xem thêm để thấy slot" làm dòng ĐẦU tin nhắn; link ID-MK giữ nguyên vị trí cũ.
- [x] 32 kiểm thử liên quan đạt; giữ phòng giải 15 team và phòng thường 12 team.

## Request 2026-11-29 — sửa /guiall và lịch chạy bảng
- [x] `/guiall 18h` chỉ gửi bảng 18H; không gửi kèm 15H.
- [x] Chặn phần chạy bảng tự động gửi bù khung cũ khi đã tới lượt khung kế tiếp; giữ nguyên toàn bộ tính điểm.
- [x] Mặc định phòng thường 12 team, phòng giải 15 team ở mọi nơi tạo bảng; cập nhật bảng hôm nay khi không có team quá vị trí 12.
- [x] 349 kiểm thử đạt; thử bảng 15H giả lập không tạo bảng/xếp gửi lại và đã dọn dữ liệu thử.

## Request 2026-11-29 — bảng LIVE trong trận cập nhật liên tục
- [x] Giữ bảng 15 đội hiện 30 giây và đặt nhịp kiểm tra dữ liệu 0,1 giây.
- [x] Kill mới đổi số và bật hiệu ứng; đội bị loại hiện ELIMINATED và tối hàng; top 1 sáng nhất.
- [x] Kiểm thử quy tắc; chạy trang OBS bằng MATCH ID thật: 15 hàng, 14 hàng bị loại, 1 top sáng, tự ẩn sau 30 giây, không lỗi chạy; đã dọn bảng thử.
- [x] Xác nhận matchstats chỉ trả dữ liệu sau khi trận được ghi nhận; tốc độ hiện kill/bị loại phụ thuộc lúc nguồn cung cấp dữ liệu.

## Request 2026-11-29 — Champion Rush (CPR)
- [x] Nhận `/td ID cpr55` với mốc điểm tuỳ chỉnh; giữ tương thích các tuỳ chọn ngày/xoá trận.
- [x] Kích hoạt CPR khi đủ mốc; chỉ đội đã kích hoạt BOOYAH ở trận sau mới vô địch.
- [x] Thêm vương miện nhỏ cho đội đã kích hoạt và vương miện vàng cho nhà vô địch trên bảng web/ảnh bot.
- [x] 344 kiểm thử qua; dữ liệu thật 10H kích hoạt đúng 5 đội ở mốc 55; chạy trọn yêu cầu bot, lưu/đọc kết quả và dọn dữ liệu thử.
- [ ] Xuất bản, cài lại bot và thử gửi ảnh CPR trong Zalo thật — cần máy và tài khoản Zalo của người dùng.

## Request 2026-11-29 — bảng bot, logo và HUB PIC
- [x] /xoabang một/nhiều bảng; /guiall giờ/all/danh sách, bỏ bảng đã kết thúc.
- [x] Sửa PNG ZIP phòng giải, bỏ gửi logo phòng thường; bảng phòng riêng B1/B2 và tự gửi trước 5 phút.
- [x] Đăng ký logo một bảng, cho chuyển/xoá an toàn trước hạn.
- [x] Giữ 42 ảnh HUB PIC nguyên từng byte; chỉ căn đường chia MapTeamBG, giữ tên/kích thước cả 43 ảnh. Bộ ZIP tải ở quản trị.
- [x] Khung avatar tròn dùng chung ảnh cho LIVE/web/bot, lấy nét viền từ HUB PIC gốc.
- [x] Lịch gửi tự động sau đã được thay bằng `/autobang` theo khung: gửi ngay khi bật và dừng tại mốc tên khung +8 phút.
- [x] Nhắc đúng người thiếu thông tin mỗi 5 phút trong giờ trước trận, dừng khi chốt.
- [x] Kiểm thử quy tắc; thử web tải B2 có 11 đội, chuyển/xoá đăng ký, chặn ID trùng và mã sửa sai; thử xoá hai bảng bằng API bot, dọn bảng thử.
- [ ] Xuất bản, cài lại bot và xác nhận gửi bảng/ZIP/tag trong Zalo thật — cần máy và tài khoản Zalo của người dùng.

## Request 2026-11-28 — box lệnh admin, thao tác slot và slot ảo
- [x] Hoàn tất B1 mặc định hằng ngày và nút thêm bảng dưới từng khung giờ.
- [x] Box lệnh admin: /bang gửi bảng hiện tại kèm link vào tất cả box chính; mọi lượt lên slot đều gửi bảng ngay.
- [x] /thay đổi team và chuyển thông tin người đăng ký từ tin nhắn reply; lệnh xoá slot.
- [x] Khóa đăng ký/chỉnh sửa trước 5 phút cho cả hai loại phòng; chỉ phòng giải gửi ZIP logo và code tên.
- [x] Gọn admin: B1 cố định hằng ngày, nút Thêm bảng ngay dưới từng ô khung giờ; link đăng ký bấm khung giờ chính rồi mới mở B1/B2/B3.
- [x] /slotao tạo slot ảo, tự thay bằng người đăng ký thật và báo đủ bảng ở 15 slot.
- [x] 326 kiểm thử qua; thử API phát bảng tới mọi box chính, thay/xoá slot, 15 slot thật, chỉ người mới được duyệt; thử giao diện admin và link trên điện thoại; dữ liệu thử đã dọn.
- [ ] Xuất bản, cài lại bot và thử các lệnh trên box Zalo thật — cần máy đang chạy bot của người dùng.

## Request 2026-11-27 — khung giờ, bảng giải và ZIP trước trận
- [x] Cập nhật chính xác 8 khoảng giờ; giữ mã giờ đang dùng để không mất liên kết box.
- [x] Admin tạo nhiều bảng giải/thường, đội chọn đúng bảng khi đăng ký.
- [x] Khóa đăng ký/chỉnh sửa trước giờ bắt đầu 5 phút; chỉ phòng giải gửi hai ZIP đúng bảng/box và chống gửi lặp.
- [x] Kiểm tra web: tạo B98/B99 cùng giờ, đăng ký đội, đọc lại trên admin, ZIP chứa đúng ID 10384488199 và code tên có dấu; các bảng/đội thử đã dọn. Quy tắc giờ và gửi lại từng ZIP đã kiểm tra bằng test; bộ cài có archives.mjs.
- [ ] Gửi ZIP trên Zalo thật — cần xuất bản và cài lại bot trên máy của người dùng.

## Request 2026-11-25 — hướng dẫn sau khi duyệt box ID-MK
- [x] Tag đúng người vừa được duyệt (một/nhiều người), gửi link đúng loại phòng và video Zian bản 4 trong box.
- [x] Kiểm tra duyệt thất bại, duyệt bởi admin, chống gửi lặp và bộ cài bot.
- [ ] Thử trên box Zalo thật — cần người dùng cập nhật bot và tài khoản Zalo.

- [x] /td: pasted game ID anchors its regular-room logo board; registered teams get names/logos (newest registration wins outside that board)
- [x] "Lấy" only loads MATCH ID data; OBS changes scene only on "Phát trọn bộ" / "Chuyển cảnh"
- [ ] Import old database records and uploaded logos (waiting on export from the user)

- [x] Move the project into this app (images, sounds, database, OBS link address)
- [x] Registration labels: "Tên dài của team trong phòng" (game name) and "Tên ngắn của team trong phòng" (board name)
- [x] Room table per time slot: STT 01–15, tên dài, tên ngắn, fixed avatar per slot (Andrew…Hayato), instructions, PNG download
- [x] Admin login (admincustomat) protecting the main web; OBS and team links stay public
- [x] Admin promotions (tournaments/events/offers): poster, info, form link; carousel on the registration page
- [x] Registration page in the live-board broadcast style with top/bottom marquees

- [x] Clear all board data on reset while preserving private team profiles; let teams join custom time slots and sync only current participants

- [x] Replace organiser-issued per-team links with one shared registration link; teams keep private edit access to their own submission

- [x] Team-only private links: create/revoke invites, editable team name/logo, automatically sync into scoreboard, verify isolation and uploads

- [x] Port the full Custom AT scoreboard app (image studio, landscape OBS board, MATCH ID live board, OBS links) from zip 1
- [x] Use the new chrome Custom AT logo everywhere (board, stinger, nav, favicon)
- [x] Redesign the live board in a soft, professional FFWS-inspired broadcast style (green/black/chrome, BOOYAH poster splash, smooth stinger and scene wipes)
- [x] Restyle the editor pages (glass panels, rounded neon buttons)
- [x] Match MVP showcase after BOOYAH (player photo, active skill character big, 3 passives + pet, weapons from ff.garena.com)
- [x] Redesign live board to the old zip-2/zip-3 board layout (header, date/time bar, 4 match cards, DẪN ĐẦU box, 15-row table)
- [x] DẪN ĐẦU box: green fire + anime lightning behind it (ref image 1, 7, 8)
- [x] Comic jagged frames like ref images 2–4 for panels/cards
- [x] Cartoon-style (stepped, boiling) effects like refs 5–8, comic VFX background like ref 9
- [x] Ignite restyle: MSI-style dark grunge + crimson slashes, thorny titles, mono meta labels on every board
- [x] BOOYAH splash as a VCT-style tunnel using the exact BOOYAH! lettering
- [x] FFWS-style stinger (glitch logo → explosion with arched words → brush/shard wipe) with the Custom AT logo
- [x] MVP loadout + extra stats auto-filled from matchstats Operation data
- [x] Add weapons SKORP, M7, RPK, HAWK
- [x] MSI v2 polish: cleaner SCOREBOARD thorns, brighter readable text, BOOYAH hero band + pumping/shaking BOOYAH!, MSI-style stinger with brush paint wipe
- [x] Match cards: played maps (with booyah team) bright, unplayed stay dark
- [x] Bigger, clearer labels (KILL, POINTS, BOOYAH…) on boards and MVP stats
- [x] Use the organiser's own SCOREBOARD wordmark in the board header and stinger
- [x] Rename "DẪN ĐẦU" to "LEADER TEAM" on the overall board
- [x] 360° spin of the Custom AT logo on the boards
- [x] BOOYAH team splash restyled to match the MSI board look
- [x] Download button for the overall MVP picture
- [x] Bulk-uploaded logos auto-attach to teams whose names appear in results (fuzzy name match)
- [x] Fixed uniform frame for every team logo (logos without removed background)
- [x] MVP player photo: auto background removal, framed card when the photo keeps its background
- [x] Review MVP and table of every played match in the preview, with per-match PNG downloads
- [x] Overall MVP photo: drag / zoom placement before download
- [x] Broadcast sound design: stinger, scene wipes, BOOYAH anthem, MVP hero theme, table beds; on/off + volume in the editor, `?sound=0`/`?vol=` on the OBS link
- [x] Replace synth sounds with ElevenLabs-produced esports clips (stinger, wipe, impact, BOOYAH anthem, MVP theme, board bed)
- [x] Loop FX: swaying red claws, MVP letters shine/flicker, BOOYAH jolt, logo/name light sweep, next-match card glow + 'TRẬN TIẾP THEO...'
- [x] Room sheet download only on admin web; remove it from team registration page
- [x] Admin can reorder / remove teams in every time slot's room
- [x] Per-slot "clear" button that only clears that slot
- [x] Fix overlapping/touching text in the registration page header (title words, kicker vs thorns)
- [x] Team edit page: edit long name, short name, logo
- [x] Team members (max 5): photo, game ID, member name (no special characters)
- [x] MVP photo auto-filled from the member whose game ID matches the MVP
- [x] BOOYAH "team of the day" layout with 4 member photos when 4 uploaded IDs played in the winning team
- [x] Admin downloads a ZIP of all team logos named by each avatar's own code (like ff-logo-matcher), so logos show in the room
- [x] Simple Custom AT room-logo frame like the user's latest sample, with Custom AT logo + Vietnam flag, logo fitted inside
- [x] Move the site into this new project (new backend, images re-uploaded, OBS link address updated)
- [x] Fix: registered team logo/short name not reaching the live board when no time slot is picked; match teams by member game IDs
- [x] BOOYAH shows every registered member with a photo who played (1–4); MVP shows the registered member name and photo
- [ ] Teams re-register on the new site (old data stays on the old site) — waits on the teams
- [x] Check the admin sign-in on the new site; confirm player photos match by game ID from matchstats on BOOYAH and MVP
- [x] CHAMPION ending after match 4 (match table → overall table → CHAMPION ~1 min) + replay button, styled like the user's FragPunk-style champion reference (lime/purple)
- [x] Match MVP = top killer of that match's booyah team; overall MVP only after all 4 matches
- [x] "Chuyển cảnh" on the web editor also replays on OBS automatically
- [x] Board animations must run on Windows/macOS (not only Chrome with GPU); add/upgrade effects while keeping layout clean
- [x] Match table and overall table stay 30 s longer each for casters
- [x] Sound: explain why OBS has no sound + how to enable; more aggressive, faster, hype transition sound (with vocals if possible)
- [x] Move the site into this project (zip import: code, database, storage, images/sounds re-uploaded, OBS address updated)
- [x] Admin sign-in name/password re-entered on this project
- [ ] Teams re-register on this project (old data stays on the old site) — waits on the teams
- [x] Before CHAMPION: show each match's BOOYAH team one by one (match 1 → 4), then the CHAMPION team
- [x] Waiting screen (like video 1): countdown 5 min before match 1, 3 min between matches; video box; teams list (A→Z before match 1, standings after); today's 4 maps (next map lit, others dark, played maps show their BOOYAH team); countdown clock; Custom AT time slots
- [x] 4 map intros before each match (like video 2): M1 Đảo Quân Sự, M2 Đảo Thiên Đường, M3 Đảo Sa Mạc, M4 Đảo Thế Kỷ — use ONLY real Free Fire images (maps, characters, plane, everything) — no AI-made pictures
- [ ] Windows: animations freeze in both OBS and Chrome/Edge — find the real cause
- [x] Admin can edit any registered team's info for them (team name, logo, members, everything)
- [x] Waiting screen, map intros and BOOYAH recap must use the same look as the live scoreboard (brush strokes, colours, fonts, frames)
- [x] Redo all intro/board sounds as Brazilian funk instrumentals (no 'CUSTOM AT' voice); waiting screen gets continuous funk music
- [x] Fix: team name bar shows as a blank white box on BOOYAH, LEADER TEAM and recap cards
- [x] CHAMPION ending must use the live scoreboard look (charcoal, red brush, chrome type) like the other scenes
- [x] Redo ALL sounds in the style of "Last Level Pt. 1" (Heyson): dark heavy electro ~115 BPM, instrumental
- [x] Map intro TRẬN 1–4 part: plane flyover, Free Fire characters parachuting to the lineup, jeep, firefight + blast, scope lock on the number, with matching sounds (intro opening is OK)
- [x] Move the site into this project again (zip import: code, database, file storage, images/sounds re-uploaded, OBS address updated)
- [x] Admin sign-in name/password re-entered on this project

- [x] Move the site into this project again (zip import: code, database, file storage, images/sounds re-uploaded, OBS address updated)
- [x] Admin sign-in name/password re-entered on this project
- [x] "Phát màn chờ" button with a custom countdown (minutes/seconds, presets), like "Phát intro" / "Phát lại chuyển cảnh"
- [x] One all-in-one OBS link: board, waiting screen, intro and "hide" all switched from the web, no OBS clicks after setup
- [x] Room-logo frame redrawn in the live scoreboard style with the logo fitted as large as possible

## Current verification
- [x] Intro and waiting screen follow the live board visual system; 15 teams visible together.
- [x] Admin login, board creation, 15-team overlay readback and countdown command verified; 93 tests passed.
- [x] OBS links target this project; temporary visual route removed.
- [ ] Publish and verify actual OBS output — requires publication.
- [ ] Matchstats / AI extraction live checks — require real match ID and representative scoreboard image.
- [ ] Existing records and uploaded team files — require source exports, or teams to register again.

- [x] Same team names allowed; team login name (AT, AT1, AT2…) with optional password for members
- [x] Map intro rebuilt on the sample's rhythm: drop-zone dive onto the map with target lock (skydivers removed on request), 3D map name in a hexagon frame, lineup with "TRẬN" + hexagon number badge
- [x] Map intro lasts about 29 seconds (longer shots + today's maps + 3-2-1 start countdown), fully in the live-board look

## Request 2026-11-18 (chuyển sang dự án mới + nâng cấp điều khiển)
- [x] Move the site into this project again (code, database, file storage, images/sounds re-uploaded, OBS address)
- [x] Admin sign-in name/password re-entered on this project
- [x] Check text: stacked Vietnamese marks and "spiky" title edges (wear texture) fixed
- [x] Waiting screen plays many uploaded videos + many YouTube links (playlist) — already in, re-verified
- [x] One button "Phát trọn bộ": BOOYAH → MVP trận → bảng trận → bảng tổng → Top 5 MVP → màn chờ → intro → hiện game (only after match 1 data)
- [x] Top 5 MVP race scene after the overall table
- [x] Faster member photo upload (~10 s)
- [x] Weekly honours board (teams + players of the week) on the registration page
- [x] Remove "Studio ảnh"; admin split into tabs: LIVE, Team đăng ký (+ admin adds team), Sửa team, Sự kiện & ưu đãi, Video Shorts, Lịch & Zalo, Bảng vàng tuần
- [x] Video Shorts tab: Custom AT frame (player name, photo, quote, video slot, logo + slogan) and export video
- [x] Lịch & Zalo tab: schedule message generator (13H+15H, 20H+22H combined), box ID/password per slot, payment QR with code
- [x] All visuals (Shorts frame, weekly honours, MVP race) restyled 100% in the live scoreboard look (charcoal, red brush, chrome type)
- [x] Cool motion everywhere: Shorts frame animations (intro wipe, brush paint-on, pulsing claws, text slams) and animated row entrances on weekly honours
- [ ] Zalo bot via a spare personal Zalo account on the user's VPS: post schedule, react-to-register, private chat, QR (MB Bank 102050877), payment check (SePay), send box + approve into group, send boards after 4 matches

## Request 2026-11-18 (tiếp tục bot Zalo — dự án f26466c0)
- [x] Move the site into this project again (code, database, file storage, images/sounds re-uploaded, OBS address)
- [x] Admin sign-in name/password re-entered on this project
- [x] Bot: auto re-post the schedule with updated ✅ list after every N new teams + "đăng lại ngay" button
- [x] Bot: hold seat while paying — reminder after X min, auto-cancel after Y min (late money still accepted)
- [x] Bot: reminder in each slot group before start (box ID, password, team list)
- [x] Bot: notify admins (Zalo IDs set on web) on new paid team / unmatched transfer
- [x] Bot: announcements from the web (main group, slot group, or DM every team of a slot)
- [x] Bot: /slot and /help commands (seats left)
- [x] New admin tab "Bot tự động": automation settings, announcements, revenue stats, VPS setup guide
- [ ] Zalo bot live run on the user's VPS — waits on the user (spare Zalo account + VPS + SePay)

- [x] Bot reads "Biến Động Số Dư" Zalo group alerts to confirm payments; /ok CODE admin confirm; one-line VPS installer + detailed login guide
- [x] Review the organiser's existing bot admin at customat.id.vn/admin and carry over useful parts

## Request 2026-11-18 (chạy thử bot trên Mac)
- [x] Mac installer: one Terminal command (install-mac.sh) + double-click cai-bot-mac.command; Node 20 via Homebrew or nodejs.org pkg, restart loop under caffeinate, double-click helpers in ~/custom-at-bot
- [x] Verified the bot starts and the QR page really serves a scannable code (399x399 PNG at localhost:3939)
- [ ] Bot logged into Zalo with the organiser's account — waits on the user (scan the QR)

## Đợt 19/11/2026
- [x] Chuyển web sang dự án mới (backend mới, ảnh tải lại, link OBS theo địa chỉ hiện tại; cần xuất bản để dùng ngoài preview)
- [x] Code tên thành viên: lưu tên code, bảng màu + màu tùy chỉnh, file từng team/cả phòng; đã thử tải JSON đúng ID/tên/màu
- [x] Đồng bộ LIVE cho admin; thử hai phiên nhập đồng thời hai MATCH ID và đọc lại cả hai, giữ chuyển cảnh OBS riêng từng máy
- [x] Hai bảng tự hiện sau intro; linh vật ảnh dựng 3D tách nền và chuỗi tư thế diễn hoạt, bốn kiểu vào khác nhau; đã thử intro → bảng → ẩn
- [ ] Mô hình linh vật 3D có khớp xương và diễn xuất liên tục như phim — cần tệp mô hình/rig hoặc sản xuất hoạt hình riêng; hiện dùng sprite dựng 3D
- [x] Bộ cài bot Mac/VPS và hướng dẫn từng bước; đã kiểm tra tải bộ cài, cú pháp script và 171 bài kiểm tra
- [ ] Bot chạy trên MacBook/VPS thật — cần người dùng quét QR tài khoản Zalo và cho chạy trên máy riêng
- [x] Tab Hướng dẫn tiếng Việt: 10 chương, tìm kiếm, mục lục, quy trình, bot Mac/VPS, an toàn dữ liệu
- [x] Gọn thanh tab admin theo nhóm, kiểm tra giao diện điện thoại
- [ ] Xuất bản và kiểm tra trong OBS thật / game thật — cần xuất bản, máy OBS và data game của người dùng

## Đợt 19/11/2026 (tiếp) — chuyển dự án + hoàn thiện
- [x] Chuyển web sang dự án này (mã, dữ liệu, kho ảnh/video, ảnh & âm thanh tải lại, tài khoản admin nhập lại)
- [x] Bảng sau intro đặt đúng chỗ bảng cũ trên live (trái: dưới bản đồ nhỏ, trên thẻ người chơi; phải: góc dưới), không che giao diện game; kiểm tra trên ảnh live mẫu
- [x] Linh vật chuyển động: chạy, thở, né, tò mò, mở thùng thính ra logo xoay 3D, kéo bảng ra, quay người 3D, nhún, ngồi chơi game, cổ vũ, cúp, vẫy tay, bong bóng thoại; 4 kiểu vào bảng GAME theo trận
- [x] Trang đăng ký team siêu nhẹ (nền tĩnh nhỏ, logo 12 KB thay 780 KB, bỏ hiệu ứng nặng, tải sau sự kiện/bảng vàng); đã thử đăng ký trên điện thoại giả lập máy yếu
- [ ] Teams đăng ký lại trên dự án này — dữ liệu cũ ở dự án cũ
- [ ] Xuất bản và kiểm tra trong OBS thật — cần xuất bản và máy OBS của bạn
- [x] Phát live YouTube + TikTok cùng lúc từ PC, miễn phí — trang hướng dẫn OBS + plugin Multiple RTMP outputs (tab "Phát YouTube + TikTok")
- [x] Màn CHAMPION có lại nền gai đỏ và hiệu ứng như các bảng khác
- [x] Logo Custom AT trên 2 bảng trong trận xoay 360° kèm vệt sáng quét qua cả khung
- [x] Màn BOOYAH mới sau mỗi trận: game thu nhỏ vào khung, logo, khung giờ, slogan chạy trên/dưới, đội thắng (có ảnh tuyển thủ hoặc không)
- [ ] OBS tự thu nhỏ game thật — cần bật WebSocket trong OBS và dán mật khẩu vào web; chưa thử trên OBS thật

## Đợt 19/11/2026 (sửa giao diện)
- [x] Khung TOP 1 MVP: số KILL / DAMAGE / HỖ TRỢ không còn dính vào nhau
- [x] So sánh 2 tuyển thủ / 2 đội: bố cục đối xứng, thanh so sánh hai bên, nền chuyển động, VS nhấp nháy
- [x] Thanh trong trận: logo quay 360° liên tục, khung giờ to rõ, bỏ ngày, slogan chạy "MUỐN CÓ TƯƠNG LAI - ĐĂNG KÍ CUSTOM AT"
- [x] Trang Sự kiện: linh vật đẩy bảng poster nhỏ ở góc dưới trái
- [x] Thanh tab admin chuyển thành menu dọc ẩn, bấm mới sổ ra
- [x] Ảnh 65 nhân vật, 26 pet, 31 vũ khí lấy lại từ trang Free Fire; 47 vũ khí còn thiếu (ẩn gọn)
- [x] Bỏ phần Phát live YouTube + TikTok
- [ ] Kiểm tra toàn bộ tính năng, hiệu ứng, hình, âm thanh; làm web nhẹ mượt

- [x] Move the full site into this new project and verify OBS live links work end-to-end
- [ ] Import old data (teams, logos, results) — waiting on export from the old project
- [ ] After publishing: update OBS sources, SePay webhook URL and reinstall Zalo bot with the new address
- [x] Fix blank admin panels (MATCH ID, OBS link…) on other admins' machines
- [x] Re-host Free Fire character/pet/weapon images in this project

- [x] HUD PIC pack: redraw all 43 images in the live scoreboard style, keep file names and sizes, deliver as ZIP
- [x] HUD PIC pack: add red glow highlights and a glossy sheen layer, keep everything crisp and sharp
- [x] HUD PIC pack: red is the main colour, black for the details
- [x] HUD PIC pack: no hidden Custom AT logo; black details shine with a white highlight
- [x] HUD PIC pack v2: black main colour, red details and red light
- [x] Registration link: game ID + code name for each member; code name shows in game, on BOOYAH and MVP
- [x] Admin team editor: "Chỉnh ảnh" button to resize / fit / fill a saved team logo

## Request 2026-11-20 (bot Zalo nhiều box + OBS một nút)
- [x] Bot runs many boxes at once; one ID per Zalo account across boxes
- [x] Admin reply "AT 13H B1 25K" registers the bill sender; bot posts the board (25K giải / 8K thường, many boards per slot) with box link; admin edits boards on the web
- [x] Join requests auto-approved only for the registered UID, then team link (name, logo, code tên)
- [x] /tongtran sends the overall table + overall MVP pictures
- [x] One web button: BOOYAH game shrink + OBS scene switch (optional 2-scene setup)
- [x] "Phát trọn bộ": BOOYAH → MVP → match → total → top 5 → wait → intro → game, also after match 4
- [x] Code tên default colour white
- [x] CHAMPION: members without photos shown as 3 different faceless arms-crossed silhouettes
- [x] 8K room prizes 50K/16K/8K
- [ ] Run the bot on the VPS with the new bot file and test in real boxes — needs the user's Zalo

## Request 2026-11-21 (bot: box chính + box ID-MK, dọn bot cũ, hướng dẫn chi tiết)
- [x] Remove old automatic bot (schedule posts, payments/bank, reminders, broadcasts, /bot & /zalo pages)
- [x] Main boxes (many, add by link or /boxchinh) + one ID-MK box per board for both 25K and 8K (/boxidmk)
- [x] Admins: saved IDs + owner/deputies of main boxes
- [x] Anti-spam: kick non-admin who sends links, tag all, other box-wrecking (mass mention, flood)
- [x] Kick all in ID-MK box (admin command)
- [x] Auto reminder 1 hour before each slot in ID-MK boxes (logo code, team name, name code)
- [x] Very detailed Vietnamese guide (bot + OBS settings)
- [ ] Test the new bot in real Zalo boxes (needs the user to update the bot on the VPS)

## Đợt 21/11/2026 — chuyển dự án + 10 yêu cầu
- [ ] Import at-tournament project (code archive) into Lovable
- [ ] 1. Registration link: remove password; steps: long team name, short team name, time slot, then name code
- [ ] 2. Remove anti-bot protection
- [ ] 3. Logo registration link for normal-room Custom AT (logo, team name, 1-2 game IDs); admin can create many boards; player picks board
- [ ] 4. Scoring: admin `/td <id>` → fetch from congdong.ff.garena.vn/tinh-diem (admin logs in on web) by time slot (8 preset slots or custom range) → vertical Custom AT scoreboard in Live style, no MVP
- [ ] 5. Add 10:00 slot; admin can create time slots used everywhere
- [ ] 6. Mascot pushes event board (image 1) on Live, bottom-left, slides left→right, pose like image 3; shows ~20s then retracts; every 3 min; only after intro ends
- [ ] 7. Auto remove logo background + new highlight background + auto-fit (keep manual adjust)
- [ ] 8. Use provided image pack (characters, weapons, pets, maps + areas)
- [ ] 9. Richer per-map match intro using map area images (Custom excludes Đảo Bình Minh, Đảo Mặt Trời)
- [ ] 10. Live right-side scoreboard (image 2) for 15 teams, from matchId/matchstats; appears 5 min after intro, every 5 min, live for 30s then hides; hidden after Booyah transition until next intro ends

## Improvements round (signup, logo boards, /td, live overlay)
- [x] Team signup without password, in order: long name → short name → time slot → member codes
- [x] Remove the Zalo bot anti-spam kicking
- [x] Logo link for regular rooms by board (logo, team name, 1–2 game IDs); admin creates boards
- [x] /td scoring: bot asks for time slot, admin opens the scoring page, vertical board (live style, no MVP) is sent back to Zalo
- [ ] /td reading scores straight from congdong.ff.garena.vn/tinh-diem — needs a way to use the Garena login (not available); uses matchstats by MATCH ID instead
- [x] Admin-made time slots (10H added) shown everywhere a slot is picked or shown
- [x] Mascot pushes the event board in at bottom-left on the in-game overlay, leans 20 s, every 3 min after the intro
- [x] Logo background auto-removed, new backdrop, auto-fit (manual adjust kept)
- [x] Use the character/weapon/pet/map image pack
- [x] Map intro shows that map's areas (custom maps only, no Đảo Bình Minh / Đảo Mặt Trời)
- [x] 15-team live table on the right, out 30 s every 5 min after the intro, hidden during BOOYAH until the next intro ends
- [ ] Truly in-match kill numbers — matchstats only has finished matches; the table updates as soon as a match is recorded

## Đợt 22/11/2026 — chuyển dự án + bot tính điểm theo ID game, Bảng Vàng, bảng live
- [x] Chuyển web sang dự án này (mã, dữ liệu, kho file, ảnh/âm thanh/ảnh Free Fire tải lại, tài khoản admin nhập lại)
- [x] /td + ID game → chọn khung giờ → bot tự tính điểm từ congdong.ff.garena.vn (tìm trận theo ID, cộng các trận trong khung) và gửi ảnh bảng điểm, không cần admin mở web
- [x] Quyền: box ID-MK chỉ admin / trưởng / phó nhóm; box tính điểm (/boxtinhdiem) cho mọi người
- [x] Lượt miễn phí ở box tính điểm: điểm danh +3 (/diemdanh mỗi ngày), đăng ký phòng thường +4, phòng giải +8, cộng dồn; /luot xem lượt
- [x] Admin dán phiên Garena mới trên web khi phiên cũ hết hạn
- [x] Bảng Vàng team: 1 booyah = 1 điểm, top 1 tổng = 5, top 2 = 3, top 3 = 1
- [x] Bảng Vàng: dòng top 1 dễ đọc (chữ, số không bị vệt cọ che)
- [x] Bảng điểm live: mỗi 5 phút sau intro, hiện 20 giây, cập nhật liên tục, đội đổi chỗ lên/xuống theo điểm live (tổng + trận đang đánh)
- [x] Nút riêng "Phát bảng điểm live"
- [x] Thử /td với 1 ID game thật vừa đánh custom (ID 1759450579, 13H-15H: 4 trận, 15 đội — đúng) để chắc chắn đọc đúng điểm từ Garena
- [x] Hết lượt: báo cách nhận thêm + mua 10K = 100 lượt (QR) + admin /congluot /truluot (bot + web)
- [x] Ảnh bảng điểm bot /td: giống 100% bảng điểm live (nền + phong cách), team chưa có logo dùng logo Custom AT
- [x] Web: danh sách giao dịch chuyển khoản mua lượt, admin bấm Xác nhận → người đó tự được cộng lượt (10K = 100 lượt)
- [x] Ảnh bảng điểm bot kích thước 1408×1920 như ảnh mẫu

## Đợt 22/11/2026 (2) — xoá trận, ngày trước, ảnh bảng điểm cháy + quảng cáo, Short
- [x] /td ID xoa1 (bỏ trận 1) · xoa2 (bỏ trận 1 và 2) · xoa 3,4 (bỏ đúng các trận đó); web có ô "Bỏ trận"
- [x] /td ID hqua · hkia · 3ngay · 20/11 → tính trận ngày trước (tối đa 30 ngày)
- [x] Gửi ảnh bảng điểm nhanh: nền vẽ sẵn 1 lần, logo thu nhỏ, ảnh JPG nhẹ, "đang soạn tin" trong lúc tính
- [x] Box ID-MK chỉ gửi chữ: bot thử gửi ảnh lại, tự cài gói vẽ ảnh nếu máy thiếu, ghi lỗi rõ trong nhật ký
- [x] Ảnh bảng điểm "cháy": lửa, tia lửa, top 1–3 nổi bật, quảng cáo Custom AT với khung giờ + phí phòng giải và phòng thường (admin gõ khung giờ ở Bảng Zalo → Mẫu bảng)
- [x] Short: ảnh tuyển thủ dời vào gần khung chữ, không đè logo AT; "CÂU GÁY" → "ĐÔI LỜI"
- [ ] Cập nhật bot trên VPS (chạy lại lệnh cài bot) và thử /td trong box ID-MK thật — cần Zalo của bạn
- [x] Chuyển toàn bộ web vào dự án Lovable mới (mã, kho dữ liệu, kho file, ảnh/âm thanh, khoá bí mật)
- [x] xoaN = chỉ bỏ trận N; bỏ nhiều trận gõ xoa1,2
- [ ] Bot gửi ảnh bảng điểm trong khoảng 2 giây sau khi người dùng tính — đã làm nhanh (lấy trận sẵn lúc chọn khung, vẽ ~0,2 giây), cần thử trên bot thật
- [x] Ảnh bảng điểm bot: đúng phong cách bảng điểm live 100% nhưng thật cháy
- [x] Ảnh bảng điểm bot: lửa theo ảnh lửa vàng-đỏ mới (ảnh 6), bố cục cân đối dễ nhìn; vòng cọ tím + mũi tên đỏ kiểu MSI25
- [x] (cũ) lửa kiểu lửa lỏng mượt (ảnh mẫu 1), nền kiểu MSI25 (gai đỏ toả, nét cọ tím)
- [x] 2 mã QR thanh toán (box custom + box tính điểm): admin đổi ảnh QR và thông tin trên web
- [x] Bỏ lệ phí, giải thưởng và khung giờ quảng cáo khỏi ảnh /td; chỉ mời đăng ký Custom AT + TikTok @grayy0205 và @custom.at
- [x] Bỏ toàn bộ lửa khỏi ảnh /td; làm nền theo hai ảnh tham chiếu mới (image-7, image-8)
- [x] Khung liên hệ /td: "Đăng kí tại", biểu tượng Zalo + 0374477155, biểu tượng TikTok + @grayy0205 và @custom.at
- [x] Ảnh /td: khung liên hệ gọn lại với slogan "MUỐN CÓ TƯƠNG LAI - ĐĂNG KÝ CUSTOM AT"; thêm 4 ô bản đồ như bảng live, hiện đội BOOYAH mỗi map

## Request 2026-11-27 — sửa tính điểm
- [x] Chẩn đoán bot không nhận ID trong box ID-MK: người dùng xác nhận chưa cài lại bot.
- [x] Sửa tải ảnh bảng trận/bảng tổng và lưu ảnh cho /tongtran.
- [ ] Người dùng xuất bản và cài lại bot; kiểm tra gửi ID/bảng tổng trong Zalo thật — cần máy đang chạy bot.

## Request 2026-11-27 — bảng mặc định hằng ngày
- [x] Mỗi khung giờ có B1 riêng từng ngày cho phòng giải và phòng thường.
- [x] Nhóm bảng theo khung giờ; thêm B2, B3 bằng nút bên dưới, giữ dữ liệu ngày cũ.
- [x] Kiểm thử tạo bảng và kiểm tra giao diện quản trị.
