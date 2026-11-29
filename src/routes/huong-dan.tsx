import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Search } from "lucide-react";
import { AdminPage } from "@/components/AppNav";
import { Input } from "@/components/ui/input";
import { requireAdminRoute } from "@/lib/admin/guard";

export const Route = createFileRoute("/huong-dan")({
  beforeLoad: requireAdminRoute,
  head: () => ({ meta: [
    { title: "Hướng dẫn quản trị — Custom AT" },
    { name: "description", content: "Hướng dẫn tiếng Việt chi tiết cho admin Custom AT: đăng ký team, code tên, LIVE, cài đặt OBS, bot Zalo (box chính, box ID-MK, chống phá, nhắc giờ, /tongtran)." },
    { property: "og:title", content: "Hướng dẫn quản trị Custom AT" },
    { property: "og:description", content: "Từng bước tổ chức phòng, xuất code tên, phát sóng OBS và chạy bot Zalo." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Guide,
});

const chapters: { id: string; title: string; steps: string[] }[] = [
  { id: "buoi", title: "01 · Quy trình một buổi custom (tóm tắt)", steps: [
    "Sáng/trưa: bật máy chạy bot (VPS) — trang Bot Zalo phải hiện chấm xanh “Bot đang chạy”. Nếu chưa, xem chương 09–10.",
    "Người chơi gửi bill (ảnh chuyển khoản) hoặc nhắn trong BOX CHÍNH. Admin tự kiểm tra tiền đã về tài khoản chưa — bot KHÔNG tự xác nhận tiền.",
    "Tiền đúng: admin bấm giữ vào tin/bill của người đó → chọn Trả lời (Reply) → gõ TÊN TEAM + GIỜ + BẢNG + GIÁ, ví dụ: AT 13H B1 25K → gửi. Bot gửi ngay bảng mới (có ✅ tên team) kèm link box ID-MK của bảng đó.",
    "Người chơi bấm link box ID-MK → Xin vào nhóm. Bot kiểm tra đúng tài khoản Zalo đã được xếp vào bảng đó thì tự duyệt, rồi nhắn riêng link để họ đăng ký TÊN TEAM, LOGO TEAM và CODE TÊN (ID game từng thành viên).",
    "Trước giờ bắn 1 tiếng: bot tự vào từng box ID-MK, tag tất cả, nhắc làm logo, tên team, code tên và ghi rõ team nào còn ❌.",
    "Trước giờ bắn: vào Code tên tải file PlayerNameOverwrite cho phòng; vào Điều khiển LIVE chọn ngày + khung giờ; máy phát sóng mở OBS (chương 05–06). Admin tự gửi ID và mật khẩu phòng game vào box ID-MK.",
    "Mỗi trận xong: dán MATCH ID vào ô trận 1–4 → Lấy kết quả (chỉ tải dữ liệu, OBS không tự chuyển cảnh) → khi sẵn sàng bấm Phát trọn bộ (hoặc Chuyển cảnh BOOYAH) để OBS tự chạy.",
    "Xong trận 4: web tự lưu ảnh bảng điểm tổng + MVP tổng. Admin gõ /tongtran trong box (box ID-MK hoặc box chính) → bot gửi 2 ảnh vào đó.",
    "Dọn box ID-MK cho ngày hôm sau: admin gõ /kickall trong box đó rồi gõ /kickall OK trong 60 giây.",
  ] },
  { id: "team", title: "02 · Team đăng ký và hồ sơ lâu dài", steps: [
    "Đăng ký: lấy link đăng ký chung và gửi cho các đội. Bật/tắt nhận đăng ký để kiểm soát thời gian nhận đội mới.",
    "Đội nhập tên dài đúng như trong game, tên ngắn để hiện trên bảng, logo và tối đa 5 thành viên. Mỗi thành viên có ID game, tên, tên code và ảnh.",
    "Tên code là tên muốn hiển thị trong data game; nếu để trống, file dùng tên thành viên. Nhập ID chính xác, không dùng tên đăng nhập hay số điện thoại thay ID.",
    "Có thể dán nhanh danh sách ID và tên vào phần thành viên rồi kiểm tra lại từng dòng. Ảnh/logo tải lên được lưu cùng hồ sơ.",
    "Đội giữ link sửa riêng hoặc tài khoản team để cập nhật lần sau; không gửi link sửa riêng vào nhóm công khai. Admin có thể hỗ trợ tại Sửa team.",
    "Hồ sơ team và việc tham gia phòng là hai việc khác nhau: rời/xóa một phòng không có nghĩa xóa hồ sơ đội. Đội vẫn cần chọn khung giờ tham gia cho buổi mới.",
    "Trong danh sách phòng, admin sắp xếp thứ tự, xóa đội khỏi phòng và tải bảng phòng/logo. Kiểm tra đúng khung giờ trước khi bấm xóa.",
  ] },
  { id: "code-ten", title: "03 · Code tên, màu và file game", steps: [
    "Mở Code tên: chọn Tất cả team hoặc một phòng cụ thể. Ô tìm kiếm lọc theo tên team, ID hoặc tên thành viên; file tải cả phòng chỉ gồm các đội đang được hiển thị.",
    "Mỗi đội có tên team trong file (PlayerNation), bảng màu có sẵn và mã màu tùy chỉnh #RRGGBB. Bấm biểu tượng bút để sửa tên team trong file, rồi Lưu.",
    "Màu tên code mặc định là TRẮNG (#FFFFFF). Màu được lưu theo đội. Đổi màu hàng loạt áp cho tất cả đội đang hiển thị; kiểm tra bộ lọc trước khi chọn.",
    "Bấm File team để lấy một file cho đội, hoặc Tải file cả phòng để lấy chung. Nút Copy nội dung file dành cho trường hợp cần dán toàn bộ JSON.",
    "File có PlayerNameList: PlayerID là số ID game, PlayerNameOverwrite là tên code, PlayerNation là tên đội, Color là mã màu đã chọn. TeamRegionList chứa khu vực phòng; mặc định 15 vị trí.",
    "Mục Khu vực phòng chỉnh tên khu vực, màu và số vị trí. Tên mặc định SCRIM AT; chỉ đổi khi data game của bạn cần giá trị khác.",
    "Hồ sơ và lựa chọn màu được lưu lâu dài trên web; file được tạo lại từ dữ liệu hiện tại khi tải, không phải một bản đính kèm cố định. Đổi ID, tên code, tên đội, khu vực hoặc màu đều làm nội dung file thay đổi.",
    "Sao lưu PlayerNameOverwrite.json gốc, kiểm tra ID trùng/thiếu, rồi đặt nội dung vào nơi công cụ game của bạn đọc dữ liệu. Nếu công cụ yêu cầu đúng tên PlayerNameOverwrite.json, đổi tên bản tải về cho đúng. Web không tự sửa file trong game.",
  ] },
  { id: "live", title: "04 · Điều khiển LIVE và MATCH ID", steps: [
    "Chọn ngày thi đấu, khung giờ và điền lần lượt MATCH ID 1–4. Mỗi ID được lấy riêng; web cộng điểm trong bảng tổng.",
    "Nếu kết quả chưa có trên matchstats, web chờ và thử lại. Kiểm tra thông báo lỗi; không nhập ID một phòng khác để thay thế.",
    "Logo/tên ngắn tự ghép từ hồ sơ đã đăng ký. ID tuyển thủ giúp tìm ảnh và tên cho BOOYAH/MVP; kiểm tra ID nếu hiện sai hoặc thiếu người.",
    "Bản xem trước có thể mở lại từng trận và tải ảnh riêng; bảng tổng vẫn tính theo dữ liệu mới nhất. Xem lại một trận không thay đổi trận đang phát trên OBS.",
    "MVP có thể chỉnh ảnh và bộ kỹ năng/vũ khí. Lựa chọn thủ công được ưu tiên; tổng MVP và CHAMPION xuất hiện theo trình tự tổng kết.",
    "Xóa một ô trận chỉ khi nhập sai; đặt lại toàn bộ là thao tác khác. Luôn xác nhận ngày/phòng và báo các admin khác trước khi xóa dữ liệu.",
  ] },
  { id: "obs", title: "05 · OBS: cài đặt lần đầu (làm 1 lần trên máy phát sóng)", steps: [
    "Cài OBS Studio bản 30 trở lên từ obsproject.com. Mở OBS. Nếu OBS đang tiếng Việt: Tệp → Thiết lập → Chung → Ngôn ngữ để đổi; hướng dẫn dưới đây ghi cả tên tiếng Việt và tên tiếng Anh trong ngoặc.",
    "Đặt khung hình: Tệp → Thiết lập (File → Settings) → Video: Độ phân giải nền (Base Canvas) = 1920x1080, Độ phân giải đầu ra (Output) = 1920x1080, FPS = 60 (máy yếu để 30) → Áp dụng → OK.",
    "Tạo cảnh: ô Cảnh (Scenes) ở góc dưới trái → bấm dấu + → đặt tên “LIVE CUSTOM” → OK.",
    "Thêm hình game: ô Nguồn (Sources) → dấu + → chọn Chụp trò chơi (Game Capture) nếu chơi giả lập trên máy, hoặc Chụp cửa sổ (Window Capture), hoặc Thiết bị quay video (Video Capture Device) nếu dùng card capture/điện thoại → đặt tên “GAME” → OK → chọn đúng cửa sổ/thiết bị → OK. Kéo cho hình game đầy khung (chuột phải nguồn → Biến đổi (Transform) → Vừa với màn hình (Fit to screen)).",
    "Trên web: vào Điều khiển LIVE → khung “Gắn lên OBS” → bấm Tạo link OBS (chỉ làm 1 lần trên máy này; link được nhớ trên máy). Bấm nút sao chép bên cạnh “Link OBS tất cả trong 1”.",
    "Trong OBS: Nguồn (Sources) → dấu + → Trình duyệt (Browser) → đặt tên “BANG DIEM” → OK. Ô URL: dán link vừa sao chép. Chiều rộng (Width) = 1920, Chiều cao (Height) = 1080, FPS = 60. Tích Điều khiển âm thanh qua OBS (Control audio via OBS). BỎ tích Tắt nguồn khi không hiển thị (Shutdown source when not visible). Nếu chỉ dùng 1 cảnh thì tích Làm mới trình duyệt khi cảnh hoạt động (Refresh browser when scene becomes active) → OK.",
    "Thứ tự nguồn rất quan trọng: trong ô Nguồn, “BANG DIEM” phải nằm TRÊN “GAME” (kéo thả để đổi). Lớp trên đè lên lớp dưới; nền bảng điểm trong suốt nên lúc không phát gì vẫn thấy game.",
    "Để BOOYAH tự thu nhỏ màn game (không bấm gì trong OBS): OBS → Công cụ → Cài đặt máy chủ WebSocket (Tools → WebSocket Server Settings) → tích Bật máy chủ WebSocket (Enable WebSocket server), Cổng (Server Port) để 4455, tích Bật xác thực (Enable Authentication) → bấm Hiện thông tin kết nối (Show Connect Info) → bấm Sao chép cạnh Mật khẩu máy chủ (Server Password) → OK.",
    "Quay lại web, khung Gắn lên OBS → mở mục “Thu nhỏ màn game vào khung BOOYAH” → dán mật khẩu vào ô Server Password → bấm Kiểm tra: hiện “Đã kết nối OBS” là đúng (web và OBS phải trên cùng một máy).",
    "Mật khẩu đã nằm trong link nên PHẢI copy link một lần nữa: bấm nút sao chép link → OBS → chuột phải nguồn “BANG DIEM” → Thuộc tính (Properties) → dán đè vào ô URL → OK. Từ giờ không gửi link này cho ai.",
    "Nếu bạn để game và bảng điểm ở 2 cảnh khác nhau: ở web chọn tên “Cảnh lớp phủ” và “Cảnh game” (danh sách hiện sau khi bấm Kiểm tra). Thêm nguồn “BANG DIEM” vào CẢ 2 cảnh bằng Nguồn → + → Trình duyệt → Thêm nguồn có sẵn (Add Existing) → chọn BANG DIEM. Cảnh lớp phủ phải có cả nguồn GAME bên dưới. BỎ tích “Làm mới trình duyệt khi cảnh hoạt động”. Copy lại link vào OBS. Từ giờ web tự chuyển cảnh OBS: phát bảng/màn chờ/intro → cảnh lớp phủ; xong → về cảnh game.",
    "Nếu OBS có nhiều nguồn quay (game + camera…): ở web điền “Nguồn game để thu nhỏ” đúng tên nguồn GAME để BOOYAH không thu nhỏ nhầm camera.",
    "Âm thanh lên live: ô Bộ trộn âm thanh (Audio Mixer) sẽ có thanh “BANG DIEM” — không tắt tiếng, kéo khoảng -6 dB. Muốn tự nghe: bánh răng ⚙ trong Bộ trộn → Thuộc tính âm thanh nâng cao (Advanced Audio Properties) → Giám sát âm thanh (Audio Monitoring) = Giám sát và xuất (Monitor and Output). Cột Rãnh (Tracks) tích đúng rãnh đang phát live (thường là 1).",
    "Hiệu ứng giật/đứng: Tệp → Thiết lập → Nâng cao → Nguồn (Settings → Advanced → Sources) → tích Bật tăng tốc phần cứng cho nguồn trình duyệt (Enable Browser Source Hardware Acceleration) → khởi động lại OBS. Windows: Cài đặt → Hệ thống → Màn hình → Đồ hoạ → chọn OBS → Hiệu năng cao. Vẫn giật thì thêm ?lite=1 vào cuối link OBS.",
    "Bấm Publish web trước khi dùng link OBS — link chỉ chạy trên bản đã xuất bản.",
    "Thử: trên web bấm Phát bảng điểm → trong 1–2 giây OBS phải hiện bảng. Bấm Ẩn lớp phủ → bảng biến mất, thấy game.",
  ] },
  { id: "obs-live", title: "06 · OBS: trong lúc live (chỉ bấm trên web)", steps: [
    "Mọi nút đều bấm trên web (Điều khiển LIVE), OBS tự đổi sau 1–2 giây. Không cần bấm chuyển cảnh trong OBS. Chỉ máy đã tạo link OBS mới điều khiển được (link lưu trên máy đó).",
    "Phát trọn bộ (nút to nhất): sau khi lấy kết quả trận, bấm 1 lần là OBS chạy lần lượt: BOOYAH (màn game thu nhỏ vào khung) → MVP trận → Bảng trận → Bảng tổng → Top 5 MVP → Màn chờ (đếm ngược theo thời gian bạn đặt ở mục Màn chờ) → Intro trận tiếp theo → Hiện game. Sau trận 4 vẫn chạy đủ, thêm MVP tổng và CHAMPION.",
    "Chuyển cảnh BOOYAH (ở bảng xem trước): chỉ phát phần bảng (BOOYAH → MVP → bảng trận → bảng tổng → Top 5) rồi ẩn để hiện game; OBS tự thu nhỏ rồi trả game về toàn màn hình.",
    "Phát màn chờ: chọn phút/giây đếm ngược → bấm. Bật “Tự phát intro” để hết giờ tự chạy intro rồi hiện game.",
    "Phát intro: chọn trận 1–4 → bấm. Intro xong tự hiện game và 2 bảng linh vật ở góc.",
    "Ẩn lớp phủ: tắt hết, chỉ còn game. Phát lại CHAMPION: có sau khi đủ 4 trận.",
    "Không thấy OBS đổi: kiểm tra đã Publish web, link trong OBS đúng link mới nhất, máy bấm là máy đã tạo link. Chuột phải nguồn BANG DIEM → Làm mới (Refresh) rồi thử lại.",
    "Game không thu nhỏ khi BOOYAH: bấm Kiểm tra ở mục OBS trên web; sai mật khẩu → dán lại mật khẩu và copy lại link vào OBS; nguồn game phải nằm cùng cảnh, dưới BANG DIEM.",
  ] },
  { id: "admins", title: "07 · Nhiều admin cùng làm việc", steps: [
    "Các admin đăng nhập cùng khu vực quản trị. Dữ liệu bàn LIVE và cài đặt khu vực code tên được lưu chung; nhãn đồng bộ cho biết đang lưu, đã lưu hoặc mất kết nối.",
    "Đặt tên máy dễ nhận biết qua nhãn đồng bộ, ví dụ Máy nhập trận hoặc Máy phát sóng. Dữ liệu mới từ máy khác thường về sau vài giây.",
    "Chờ trạng thái Đã lưu trước khi đóng trang. Khi mạng lỗi, giữ trang mở và kết nối lại; đừng xóa dữ liệu trình duyệt khi chưa lưu xong.",
    "Thay đổi các ô khác nhau được gộp; nếu hai máy sửa cùng một ô, lần lưu sau cùng được ưu tiên. Chia vai trò: một người nhập trận, một người kiểm tra team, một người phát OBS.",
    "Danh sách team, màu code, sự kiện và bot Zalo đọc từ dữ liệu chung; nút chuyển cảnh/bản xem trước và link OBS của từng máy không được đưa vào vùng làm việc chung.",
  ] },
  { id: "bot", title: "08 · Bot Zalo: chuẩn bị box và tài khoản", steps: [
    "Tạo 1 tài khoản Zalo phụ chỉ dùng làm bot (số điện thoại riêng). Không dùng Zalo chính của admin. Đăng nhập tài khoản này trên 1 điện thoại để lát nữa quét QR.",
    "BOX CHÍNH: là các nhóm Zalo nơi người chơi gửi bill/chat (có thể nhiều box). Thêm tài khoản bot vào từng box chính. Trưởng nhóm vào Tuỳ chọn → Thành viên → chọn bot → Bổ nhiệm làm phó nhóm (để bot kick người phá được).",
    "BOX ID-MK: mỗi bảng 1 nhóm Zalo riêng, ví dụ “AT 13:00 B1 GIẢI”, “AT 13:00 B1 THƯỜNG”, “AT 20:00 B2 GIẢI”… Phòng giải 25K và phòng thường 8K phải là các box KHÁC nhau. Box dùng lại mỗi ngày.",
    "Trong mỗi box ID-MK: thêm bot, bổ nhiệm bot làm phó nhóm. Tuỳ chọn nhóm → Cài đặt nhóm → bật Chế độ phê duyệt thành viên mới (Duyệt thành viên) — bắt buộc, để người lạ xin vào phải chờ bot duyệt. Bật Link tham gia nhóm và sao chép link (dạng https://zalo.me/g/…).",
    "Cách nhanh nhất để báo cho bot box nào là box gì (sau khi bot đã chạy): trong box chính gõ /boxchinh; trong box ID-MK gõ /boxidmk + giờ + bảng + giá, ví dụ /boxidmk 13H B1 25K hoặc /boxidmk 20H B2 8K. Bot trả lời ✅ là xong, và tự lấy link mời của box.",
    "Hoặc làm trên web: trang Bot Zalo → mục 2 dán link box chính → Thêm; mục 3 chọn Giải/Thường, gõ khung giờ (20H), số bảng, dán link box ID-MK → Lưu. Trong 1 phút cột trạng thái phải hiện “Bot đã nhận”; báo lỗi đỏ thì bot chưa ở trong box đó hoặc link sai.",
    "Gõ /khoabox trong mỗi box để bot khoá đổi tên/ảnh, ghim, ghi chú, bình chọn và bật duyệt thành viên.",
  ] },
  { id: "bot-windows", title: "09 · Bot Zalo: cài trên VPS Windows (từng bước)", steps: [
    "Bấm Publish web trước. Trang Bot Zalo → mục 1 → bấm biểu tượng con mắt để thấy Mã bot, bấm sao chép. Dán tạm vào Ghi chú trên máy bạn.",
    "Vào VPS: trên Windows bấm Start, gõ “Remote Desktop Connection”, mở → ô Computer nhập IP VPS → Connect → tài khoản Administrator, mật khẩu VPS → Yes nếu hỏi chứng chỉ. Trên Mac: cài app “Windows App” từ App Store → Add PC → nhập IP.",
    "Trong VPS mở Chrome (chưa có thì mở Edge). Trang Bot Zalo → mục 1 → mở “Cài bot” → sao chép “Địa chỉ tải file cài cho VPS Windows” → dán vào thanh địa chỉ Chrome trong VPS → Enter → file cai-bot.cmd được tải về.",
    "Mở file vừa tải (bấm vào nó ở góc tải xuống). Chrome cảnh báo → Giữ lại. Windows hiện màn xanh “Windows protected your PC” → bấm “More info” (Thông tin thêm) → “Run anyway” (Vẫn chạy). Hộp thoại quyền quản trị → Yes.",
    "Cửa sổ đen tự cài Node.js và bot (1–3 phút). Khi thấy chữ “Dan Ma bot”: bấm chuột phải vào cửa sổ để dán Mã bot → Enter.",
    "Trình duyệt tự mở trang có mã QR (nếu không, mở http://localhost:3939). Lấy điện thoại đang đăng nhập Zalo của TÀI KHOẢN BOT → mở Zalo → biểu tượng QR ở góc trên → quét → bấm Đăng nhập. Chỉ phải quét lần đầu.",
    "Kiểm tra: trang Bot Zalo trên web hiện “Bot đang chạy — tài khoản …”. Trong box chính gõ /help → bot trả lời là chạy đúng.",
    "Thư mục C:\\custom-at-bot có sẵn: xem-log.cmd (xem bot đang làm gì), khoi-dong-lai.cmd (khởi động lại), dang-nhap-lai.cmd (quét QR lại). Bot tự chạy lại khi VPS khởi động lại.",
    "Cập nhật bot khi web có bản mới: tải lại cai-bot.cmd và chạy như trên. Mã bot và phiên Zalo được giữ nên không phải quét lại.",
  ] },
  { id: "bot-linux", title: "10 · Bot Zalo: cài trên VPS Ubuntu hoặc chạy thử trên Mac", steps: [
    "VPS Ubuntu: trên máy bạn mở Terminal (Mac) hoặc PowerShell (Windows), gõ ssh root@IP-VPS → Enter → gõ yes nếu hỏi → nhập mật khẩu VPS (gõ không hiện chữ là bình thường) → Enter.",
    "Trang Bot Zalo → mục 1 → Cài bot → sao chép “Lệnh cài cho VPS Ubuntu” → dán vào cửa sổ ssh → Enter. Khi hỏi “Dán Mã bot” thì dán Mã bot → Enter.",
    "Mở http://IP-VPS:3939 trên trình duyệt bất kỳ, dùng Zalo của tài khoản bot quét QR.",
    "Lệnh hay dùng: pm2 logs custom-at-bot (xem bot), pm2 restart custom-at-bot (khởi động lại). Gõ exit để thoát ssh, bot vẫn chạy.",
    "Mac (chạy thử): Command + Space → gõ Terminal → Enter → dán “Lệnh cài trên Mac” → Enter → nhập mật khẩu máy nếu hỏi → dán Mã bot. Quét QR ở http://localhost:3939. Mac phải cắm sạc và không ngủ (Cài đặt hệ thống → Màn hình → Ngăn tự động ngủ).",
    "Chỉ chạy MỘT bot cho một tài khoản. Chuyển sang VPS thì tắt bot trên Mac trước. Không mở Zalo Web/Zalo PC bằng tài khoản bot — bot sẽ bị đá ra.",
  ] },
  { id: "bot-web", title: "11 · Bot Zalo: thiết lập trên trang Bot Zalo", steps: [
    "Mục 1 · Kết nối bot: xem trạng thái, Mã bot, ô ID Zalo admin. Trưởng nhóm và phó nhóm của box đã tự là admin. Người khác muốn được reply bill: nhắn riêng bot /id → copy số sau chữ “Zalo:” → dán vào ô, cách nhau dấu phẩy → Lưu.",
    "Mục 2 · Box chính: danh sách box chính, bật/tắt từng box. Reply đăng ký chỉ có tác dụng trong box chính (nếu chưa có box chính nào, bot tạm nhận ở mọi box trừ box ID-MK).",
    "Mục 3 · Box ID-MK: mỗi dòng là một bảng (giờ + số bảng) của phòng giải hoặc phòng thường. Link của box này tự nằm cuối tin bảng bot gửi.",
    "Mục 4 · Chống phá & nhắc giờ: xem chương 13. Ô “Nhắc trước giờ bắn” = 60 là nhắc trước 1 tiếng.",
    "Mục 5 · Bảng đấu: chọn ngày để xem các bảng. Mỗi bảng sửa được tiêu đề, phí, giải thưởng, BLV, số slot; thêm team bằng tay, sửa tên team, sửa ID Zalo người đăng ký, đổi thứ tự bằng mũi tên, xoá team, xoá bảng. Chọn box ở cuối bảng → Gửi lại bảng để bot gửi bảng mới nhất.",
    "Mẫu bảng mặc định: phòng giải 25K (giải 130K – 50K – 25K) và phòng thường 8K (giải 50K – 16K – 8K). Ô “Giá admin gõ” là số bot dùng để phân biệt 2 phòng (25 và 8) — hai số phải khác nhau. Sửa mẫu chỉ áp dụng cho bảng tạo sau đó.",
    "ID thành viên Zalo: mỗi tài khoản Zalo có MỘT ID duy nhất (AT0001, AT0002…) dù ở nhiều box. Người chơi gõ /id để xem.",
  ] },
  { id: "bot-ngay", title: "12 · Bot Zalo: một ngày làm việc", steps: [
    "Không còn tin lịch tự gửi trước khung giờ. Bảng chỉ xuất hiện khi admin xếp team.",
    "Người chơi gửi bill trong box chính. Admin kiểm tra tiền trong app ngân hàng.",
    "Đúng tiền: bấm giữ tin/bill của người đó → Trả lời → gõ: TÊN TEAM  GIỜ  B(số bảng)  GIÁ. Ví dụ: AT 13H B1 25K (team AT, 13:00, bảng 1, phòng giải) · QDN ESP 20H B2 8K (phòng thường) · 23H40 viết 23H40. Thiếu B thì hiểu là B1.",
    "Bot gửi bảng theo mẫu (👑 PHÒNG GIẢI AT 👑 … 0️⃣1️⃣ AT✅ … link box ID-MK). Bảng đầy thì bot báo, admin xếp sang B2. Gõ lại đúng tên team đã có thì bot chỉ gửi lại bảng, không thêm trùng.",
    "Muốn huỷ slot: admin reply tin nhắn của tài khoản đó trong box chính rồi gõ /huy. Bot xoá slot hôm nay và gửi lại bảng mới. Nếu có nhiều slot, bot hỏi slot cần huỷ; admin gõ rõ hơn, ví dụ /huy 13H B1 hoặc /huy AT 20H 8K.",
    "Người chơi bấm link box ID-MK → Xin vào nhóm. Đúng tài khoản Zalo đã được reply → bot duyệt ngay (bot cũng tự quét danh sách chờ duyệt mỗi 1,5 phút). Người không có trong bảng thì vẫn nằm chờ, admin tự quyết.",
    "Bot nhắn riêng người vừa được duyệt link đăng ký TÊN TEAM, LOGO TEAM, CODE TÊN. Nếu người đó chặn tin người lạ, bot tag họ trong box ID-MK kèm link. Mất link: người chơi nhắn riêng bot /link.",
    "Trước giờ bắn 1 tiếng: bot tag tất cả trong box ID-MK, nhắc làm logo, tên team, code tên, liệt kê ✅/❌ từng team.",
    "Admin tự gửi ID phòng và mật khẩu phòng game vào box ID-MK khi tới giờ.",
    "Bắn xong 4 trận (trang LIVE đã lấy đủ 4 MATCH ID): web tự lưu ảnh. Gõ /tongtran trong box ID-MK (bot tự biết khung giờ) hoặc /tongtran 20H trong box chính → bot gửi ảnh bảng điểm tổng + MVP tổng.",
    "Cuối ngày: trong mỗi box ID-MK gõ /kickall, rồi /kickall OK trong 60 giây → bot mời hết thành viên ra (trừ trưởng/phó nhóm, admin) để hôm sau dùng lại box.",
  ] },
  { id: "chong-pha", title: "13 · Chống phá box", steps: [
    "Bot chỉ bảo vệ các box có trong danh sách (box chính + box ID-MK) và phải là trưởng/phó nhóm.",
    "Người thường gửi link (http…, zalo.me/g/…, abc.com, link rút gọn…) → bot thu hồi tin, mời ra khỏi box và báo lý do. Link trang web của bạn (link đăng ký team) luôn được phép; thêm tên miền khác vào ô “Tên miền được phép”.",
    "Tag tất cả (@All) → kick. Tag từ 5 người trở lên trong 1 tin → kick. Gửi từ 6 tin trong 10 giây → kick. Tin dài quá 1500 ký tự → kick. Các con số chỉnh ở mục 4; đặt 0 để tắt từng luật.",
    "Trưởng nhóm, phó nhóm, người có ID trong ô admin và chính bot không bao giờ bị kick.",
    "Tích “Chặn luôn người bị kick” nếu muốn họ không vào lại bằng link (gỡ chặn: Tuỳ chọn nhóm → Thành viên bị chặn).",
    "/khoabox: khoá đổi tên/ảnh, ghim, ghi chú, bình chọn và bật duyệt thành viên. /khoachat tắt chat thành viên (VD lúc đang bắn), /mochat mở lại.",
    "Muốn tắt bot hẳn ở một box: mục “Box bot đang ở” → bấm Đang bật để chuyển thành Đã tắt.",
  ] },
  { id: "lenh", title: "14 · Toàn bộ lệnh của bot", steps: [
    "Reply bill: AT 13H B1 25K — admin, trong box chính hoặc box lệnh: xếp team ngay. Không có bảng nào tự gửi nếu chưa bật /autobang cho đúng bảng đó.",
    "/autobang 18H — admin bật lúc nào trước 18:08 cũng được: bot gửi ngay mọi bảng 18H từ lúc bật và tự dừng từ 18:08; bảng thêm sau cũng được áp dụng. /autobang 18H,20H,23H40 — bật nhiều khung. /stopautobang — dừng tất cả bất kỳ lúc nào; thêm danh sách khung để dừng từng khung.",
    "/them AT,VCA,BCE — admin trong box ID-MK: thêm nhiều team thật theo giờ/bảng/loại phòng đã gắn với box. Có thể gõ /them AT,VCA,BCE 20H B2 8K để chọn bảng rõ ràng.",
    "Reply /huy — admin, trong box chính: huỷ slot hôm nay của tài khoản được reply. Có nhiều slot thì gõ /huy 13H B1; có thể lọc thêm bằng giá hoặc tên team, ví dụ /huy AT 20H 8K.",
    "/boxlenh — admin: đặt box đang chat làm box lệnh; /bang 13H B1 25K từ box này gửi bảng tới tất cả box chính.",
    "/xoabang 10H B1 25K, 13H B2 25K — xoá một/nhiều bảng hôm nay, giữ box Zalo và hồ sơ đội.",
    "/guiall 10H — gửi mọi bảng khung đó; /guiall all — gửi tất cả bảng chưa kết thúc; /guiall 10H B1 25K, 13H B2 25K — chọn cụ thể. Cả phòng giải và thường, bỏ bảng đã hết giờ. Lệnh này luôn gửi tay, không cần bật /autobang.",
    "Trong box lệnh: reply tin đăng ký team mới với /thay AT,VCA 13H B1 25K — VCA chiếm slot AT và người mới được tự duyệt; /xoa AT 13H B1 25K — xoá slot; /slotao AT,VCA,BCE 13H B1 25K — lên slot ảo, đăng ký thật tự thay dần và báo khi đủ 15 team.",
    "/tongtran (hoặc /tongtran 20H) — admin: gửi ảnh bảng điểm tổng + MVP tổng.",
    "/boxchinh — admin: đặt box đang chat làm box chính.",
    "/boxidmk 20H B1 25K — admin: đặt box đang chat làm box ID-MK của bảng đó (8K = phòng thường).",
    "/kickall rồi /kickall OK — admin, trong box ID-MK: mời hết thành viên ra.",
    "/khoabox · /khoachat · /mochat — admin: khoá box, tắt/mở chat.",
    "/slot — mọi người: bảng nào còn chỗ. /id — mọi người: ID thành viên và ID Zalo. /help — danh sách lệnh.",
    "/link (nhắn riêng bot) — người chơi: nhận lại link đăng ký team.",
  ] },
  { id: "bot-loi", title: "15 · Bot Zalo: xử lý lỗi", steps: [
    "Trang Bot Zalo báo “Bot chưa chạy”: vào VPS bấm đúp khoi-dong-lai.cmd (Windows) hoặc gõ pm2 restart custom-at-bot (Ubuntu). Xem lỗi bằng xem-log.cmd / pm2 logs custom-at-bot.",
    "Log báo “Mã bot sai”: bạn đã đổi mã bot trên web → chạy lại file/lệnh cài và dán mã mới.",
    "Log báo cần quét QR, hoặc mã đóng kết nối 3000: tài khoản bot vừa đăng nhập Zalo Web/PC ở chỗ khác → đăng xuất chỗ đó, chạy dang-nhap-lai.cmd và quét lại.",
    "Reply mà bot im lặng: kiểm tra đúng mẫu (có giờ viết H, có giá viết K), đang reply trong BOX CHÍNH, người reply là trưởng/phó nhóm hoặc có ID trong ô admin.",
    "Bot không duyệt người vào box ID-MK: box đã bật Duyệt thành viên chưa, bot có là phó nhóm không, box có “Bot đã nhận” ở mục 3 không, và người xin vào có đúng là tài khoản đã được reply (xem cột ID Zalo trong bảng; sửa được trên web).",
    "Bot không kick được: bot chưa là phó nhóm, hoặc người đó là trưởng/phó nhóm.",
    "/tongtran báo chưa có ảnh: mở trang Điều khiển LIVE, đúng khung giờ, đủ 4 trận; hoặc bấm “Lưu ảnh bảng tổng + MVP tổng cho bot” rồi gõ lại.",
    "Tin bảng không có link box: bảng chưa có box ID-MK → gõ /boxidmk trong box đó hoặc thêm ở mục 3.",
  ] },
  { id: "khac", title: "16 · Bảng vàng, Shorts, sự kiện và lỗi chung", steps: [
    "Bảng vàng tổng hợp kết quả đã lưu theo tuần. Chọn đúng khoảng ngày, kiểm tra phòng/trận được ghi nhận rồi tải ảnh; dữ liệu sai phải sửa từ kết quả gốc.",
    "Shorts: điền tên tuyển thủ, ảnh, câu nói và video, xem trước rồi xuất. Giữ trang mở khi xử lý; độ dài video và cấu hình máy ảnh hưởng thời gian xuất.",
    "Sự kiện: tạo/sửa poster, thông tin và link biểu mẫu; bật sự kiện muốn hiển thị. Kiểm tra link thật và ảnh dễ đọc trên trang đăng ký/màn chờ.",
    "Ảnh thiếu: thử tải lại trang, kiểm tra hồ sơ team và ID. Điểm sai: kiểm tra MATCH ID, thứ tự trận và khung giờ, không chỉ sửa tên đội để che lỗi dữ liệu.",
    "OBS đen/đứng: kiểm tra link, kết nối mạng, làm mới Browser Source; dùng chế độ nhẹ nếu máy yếu. Thử trong Chrome để phân biệt lỗi OBS với lỗi dữ liệu.",
    "Không thấy dữ liệu máy khác: kiểm tra cùng web và nhãn đồng bộ; chờ vài giây, giữ mạng ổn định. Nếu cùng sửa một ô, kiểm tra lần lưu mới nhất với admin kia.",
    "Đăng xuất khi dùng máy chung. Không chia sẻ mật khẩu admin, mã bot, link sửa đội, link có quyền điều khiển OBS hay phiên đăng nhập Zalo.",
  ] },
];

function Guide() {
  const [q, setQ] = useState("");
  const shown = chapters.filter((c) => `${c.title} ${c.steps.join(" ")}`.toLocaleLowerCase("vi").includes(q.toLocaleLowerCase("vi")));
  return <AdminPage kicker="Sổ tay ban tổ chức" title="Hướng dẫn" accent="quản trị" wide>
    <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-border pb-5">
      <BookOpen className="size-6 text-primary" /><span className="font-semibold">Custom AT · Từ đăng ký đến kết thúc buổi đấu</span>
      <div className="relative w-full sm:ml-auto sm:w-80"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input aria-label="Tìm trong hướng dẫn" placeholder="Tìm: code tên, Mac, OBS…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" /></div>
    </div>
    <div className="grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
      <nav aria-label="Mục lục" className="space-y-2 lg:sticky lg:top-32 lg:self-start">{shown.map((c) => <a key={c.title} href={`#guide-${c.id}`} className="block border-l-2 border-border py-2 pl-3 text-sm text-muted-foreground hover:border-primary hover:text-foreground">{c.title}</a>)}<Link to="/bang-zalo" className="block pt-3 font-semibold text-primary">Mở trang Bot Zalo →</Link></nav>
      <div className="space-y-10">{shown.map((c) => <section id={`guide-${c.id}`} key={c.title} className="scroll-mt-32 border-b border-border pb-8"><h2 className="mb-5 font-display text-xl font-bold">{c.title}</h2><ol className="list-decimal space-y-4 pl-5 text-sm leading-7 text-muted-foreground marker:font-bold marker:text-primary">{c.steps.map((s) => <li key={s}>{s}</li>)}</ol></section>)}{!shown.length && <p className="text-muted-foreground">Không tìm thấy nội dung phù hợp.</p>}</div>
    </div>
  </AdminPage>;
}