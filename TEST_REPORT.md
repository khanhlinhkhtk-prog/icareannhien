# Kết quả kiểm thử — 01/12/2026

Đây là báo cáo giai đoạn trước khi có tài khoản gia đình. Bản cập nhật hiện tại dùng tài khoản/mã gia đình và phân quyền; xem `FAMILY_TEST_REPORT.md`.

Bản được kiểm thử: web/PWA An Nhiên chạy local bằng Node 24, mặc định không cần đăng nhập. Các dữ liệu thuốc/xét nghiệm dùng trong test là giả lập; không có dữ liệu bệnh nhân thật.

| Nhóm | Kết quả | Bằng chứng/phạm vi |
| --- | --- | --- |
| Mở app không đăng nhập | PASS | Vào thẳng giao diện, API hoạt động, ẩn Đăng xuất |
| Chat tâm sự/trí nhớ | PASS | Gọi API SkyTruong thật; trả lời và lưu hai lượt chat |
| Ảnh bữa ăn và nhật ký | PASS | Gửi ảnh thật qua API, lưu ảnh/bữa, sửa mức ăn 50% → 75%, tải lại giữ dữ liệu. Ảnh kiểm thử không phải đồ ăn; AI nhận biết điều này. Chưa kiểm chứng độ chính xác ước lượng khẩu phần trên bữa ăn thực tế |
| Ảnh đơn thuốc | PASS | Đọc Warfarin 5 mg và Aspirin 81 mg từ ảnh giả lập; gọi web_search và trả nguồn thật |
| Ảnh xét nghiệm | PASS | Đọc ALT 70 U/L, HbA1c 7.2%, có khoảng tham chiếu và tra cứu. Đây là kiểm thử OCR/luồng ứng dụng, không phải thẩm định y khoa |
| Lịch sử, tải và xóa tệp | PASS | Reload giữ nội dung; tải đúng bytes; xóa cuộc trò chuyện làm mất quyền truy cập tệp tương ứng |
| Voice hai chiều | PASS mô phỏng | Mic giả + provider WebSocket mô phỏng; kiểm tra transcript, text AI, audio cả hai chiều, lưu server, reload và nạp metadata audio để nghe lại |
| Luồng kiểm tra tiếng ho | PASS mô phỏng | Cần đồng ý ghi âm; gửi PCM đúng 24 kHz/40 ms; chỉ yêu cầu phản hồi khi nhấn xác nhận; nếu VAD không nhận lượt âm thanh thì không tạo nhận xét, vẫn giữ bản ghi |
| Voice thật / phân tích tiếng ho thật | BỊ CHẶN | Nhà cung cấp trả `scope_denied` ở lần kiểm tra cuối. Trước đó có `tts_key_required`. Cần khóa Voice Chat hoặc cấu hình legacy/TTS phù hợp; chưa xác nhận khả năng phân tích tiếng ho thực tế |
| Lỗi mạng/provider | PASS | Giữ bản nháp và ảnh nếu gửi thất bại; nếu đã lưu tin nhắn thì hiển thị lại; tắt spinner, mở lại nút gửi; xóa qua UI hoạt động |
| Mobile/desktop | PASS | Chromium ở 360, 390, 768, 1024, 1440 px; không tràn ngang; tab chat/voice, cỡ chữ lớn và bộ lọc lịch sử hoạt động |
| PWA | PASS cấu hình | Manifest, icons, service worker, hộp hướng dẫn cài và offline shell. Chưa cài thực tế trên điện thoại iOS/Android |
| Production/lưu trữ | PASS local | Khởi động chế độ production không cần mật khẩu; SQLite/audio còn sau restart; đăng nhập tùy chọn vẫn hoạt động khi bật lại |
| Bảo vệ đầu vào | PASS | Chặn Origin lạ, ảnh lỗi, tệp sai loại; không phục vụ `.env.local`, mã server hoặc DB; nội dung HTML từ chat không được thực thi |
| Dependencies/cú pháp | PASS | `npm audit --omit=dev`: 0 lỗ hổng đã biết; các module JS qua kiểm tra cú pháp |

## Các điều chỉnh sau kiểm thử

- Mặc định `AUTH_REQUIRED=false`, không hiện màn đăng nhập hoặc nút Đăng xuất.
- AudioWorklet được phục vụ cùng origin, phù hợp CSP.
- SDK đợi `session.updated` trước khi bắt đầu gửi audio.
- Chấp nhận metadata codec ghi âm của Safari/iPhone, ví dụ `audio/mp4;codecs=mp4a.40.2`; chưa chạy trực tiếp Safari.
- Hiển thị thông báo rõ khi khóa không có scope Voice.
- Mobile có tab Chat/Gọi AI và thanh kết thúc cuộc gọi.

## Chạy lại

App cần đang chạy ở `http://localhost:3218`. Cài Chromium bằng `npx playwright install chromium`, sau đó chạy `npm test`. Smoke/system tests dùng API thật, có sử dụng hạn mức. Các test Voice/cough mô phỏng provider, không thể thay cho kiểm thử y khoa hoặc khóa Voice thật.

Chi tiết từng nhóm nằm trong `scripts/`. Báo cáo máy đọc được tại `artifacts/system-test-report.json`; ảnh chụp kiểm tra cũng ở `artifacts/`. Dữ liệu test được xóa sau kiểm tra.

Chưa push GitHub, chưa deploy hoặc kiểm thử trên Render. `render.yaml` đã chuẩn bị persistent disk; cần gói Render có hỗ trợ disk để giữ lịch sử.
