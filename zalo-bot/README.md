# Bot Zalo Custom AT

Bot chạy 24/7 bằng một tài khoản Zalo phụ, làm việc trong nhiều box cùng lúc:

- **Box chính** (nhiều box): người chơi gửi bill → admin reply `AT 13H B1 25K` → bot xếp team và gửi bảng (25K = phòng giải, 8K = phòng thường), cuối bảng có link box ID-MK.
- **Box ID-MK** (mỗi bảng 1 box, phòng giải và phòng thường riêng): ai xin vào mà đúng tài khoản đã đăng ký bảng đó thì bot tự duyệt và nhắn riêng link đăng ký tên team, logo, code tên.
- Trước giờ bắn 1 tiếng bot nhắc trong box ID-MK. Xong 4 trận gõ `/tongtran` để gửi ảnh bảng tổng + MVP tổng.
- Chống phá: kick người gửi link, tag tất cả, tag nhiều người, spam; `/kickall`, `/khoabox`, `/khoachat`, `/mochat`.

Cài đặt và cách dùng chi tiết (tiếng Việt): trang **Hướng dẫn** và trang **Bot Zalo** trên web.

File: `bot.mjs` (chương trình), `guard.mjs` (luật chống phá), `package.json`. Trên máy chạy bot còn có `.env` (SITE_URL, BOT_KEY, ADMIN_ZALO_IDS, QR_PORT) và `session.json` (phiên Zalo) — không chia sẻ hai file này.
