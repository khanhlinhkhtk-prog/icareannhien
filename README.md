# An Nhiên

Web app/PWA tiếng Việt hỗ trợ chăm sóc người cao tuổi. Dùng trên trình duyệt hoặc cài lên màn hình chính từ Chrome, Edge và Safari. Giao diện có ba mục: **Bữa ăn**, **Bạn đồng hành**, **Thuốc & xét nghiệm**.

## Chạy trên máy

Cần Node.js 24 trở lên.

```powershell
npm ci
npm start
```

Mở http://localhost:3218. Khóa SkyTruong đang nằm trong `.env.local`, không được commit. Nếu chưa đặt `APP_PASSWORD`, ứng dụng sinh mật khẩu cục bộ tại `data/local-password.txt`. Đây là không gian chung cho một gia đình, dùng một mật khẩu chung; chưa có tài khoản riêng cho từng thành viên.

## Các chức năng đã xây dựng

- **Bữa ăn:** tải tối đa 4 ảnh/lượt, nén ảnh trước khi gửi, chat phân tích ảnh, ghi bữa/ngày, xác nhận mức ăn, biểu đồ 7 ngày dựa trên mức ăn đã xác nhận. Thứ tự mặc định của hai ảnh là trước và sau bữa; có thể giải thích thứ tự trong tin nhắn.
- **Bạn đồng hành:** chat tâm sự và trò chơi trí nhớ; tích hợp Voice Chat theo SDK SkyTruong, text và giọng trả về cùng một phiên; tắt mic, ngắt lời, kết thúc. Người dùng đồng ý ghi âm trước khi mở mic. Lưu giọng người dùng theo phiên, giọng AI theo phản hồi, transcript và chat; có phát lại, tải về và xóa lịch sử. Cần nhấn **Kết thúc** và đợi lưu xong trước khi đóng app.
- **Tiếng ho:** nút riêng trong màn hình đồng hành, ghi tối đa 20 giây trước khi yêu cầu nhận xét. Tắt lọc nhiễu/AGC trong chế độ này để tránh làm mất âm thanh ho. Nếu VAD không ghi nhận một lượt âm thanh, ứng dụng nói rõ chưa thể phân tích và vẫn lưu bản ghi. Đây là thử nghiệm mô tả âm thanh, chưa được kiểm chứng để phát hiện bệnh hoặc làm hệ thống cảnh báo y khoa.
- **Thuốc & xét nghiệm:** ảnh và text gửi tới Responses API, bắt buộc gọi `web_search`, hiển thị nguồn trích dẫn từ kết quả API. Hướng dẫn AI đọc tên/hàm lượng, đánh dấu chữ không rõ, kiểm tra tương tác và giải thích khoảng tham chiếu; không tự thay đổi thuốc.
- **PWA:** manifest, icon, service worker, hướng dẫn cài trên iOS/Android/desktop, vỏ ứng dụng ngoại tuyến. AI và lịch sử cần Internet. Service worker không cache API, ảnh sức khỏe hay bản ghi âm.
- **Lưu trữ:** SQLite và file trong `DATA_DIR`, đăng nhập bằng cookie HttpOnly/SameSite, kiểm tra Origin, giới hạn lượt đăng nhập/chat/voice. Chỉ người có mật khẩu gia đình được truy cập lịch sử và file.

## Cấu hình API

Xem `.env.example`. Tất cả khóa chỉ ở backend, không dùng tiền tố biến công khai.

| Biến | Ý nghĩa |
| --- | --- |
| `SKYTRUONG_API_KEY` | Khóa dùng chat, ảnh và research |
| `SKYTRUONG_CHAT_MODEL` | Mặc định `gpt-6.2-sol` |
| `SKYTRUONG_VOICE_API_KEY` | Khóa Voice Chat riêng; bỏ trống thì thử khóa chính |
| `SKYTRUONG_TTS_API_KEY` | Chỉ thêm cho khóa Realtime legacy theo luồng hai khóa |
| `SKYTRUONG_VOICE_ID` | ID preset giọng thật, lấy từ danh sách voices; không tự đặt tên giọng |
| `APP_PASSWORD` | Mật khẩu gia đình, bắt buộc ở production |
| `DATA_DIR` | Nơi lưu SQLite và file, mặc định `./data` |

Đã xác minh khóa hiện tại dùng được `/models`, chat, ảnh và `/responses` + `web_search` có dẫn nguồn. `/voice/capabilities` hoạt động. `/voice/voices` trả `service_scope_denied` và tạo phiên trả `tts_key_required`. Muốn voice thật hoạt động, phải bổ sung khóa TTS phù hợp hoặc thay bằng khóa Voice Chat có scope `voice`. Không suy ra khả năng chẩn đoán tiếng ho từ việc API nhận được audio.

Tham khảo tài liệu nhà cung cấp: https://app.skytruong.com/docs/voice-chat (cần đăng nhập). SDK trong `public/skytruong-voice-client.js` lấy từ tích hợp sẵn của dự án bên cạnh; chỉnh lại để chờ `session.updated`, dùng AudioWorklet cùng origin và giữ âm thanh ho khi ghi riêng.

## Deploy Render từ GitHub

Repo có `render.yaml` để deploy bằng **New → Blueprint** sau khi đẩy lên GitHub. Hoặc tạo **Web Service** với:

- Runtime: Node; Node version: 24.
- Build command: `npm ci --omit=dev`.
- Start command: `npm start`.
- Health check: `/health`.
- `NODE_ENV=production`, `DATA_DIR=/var/data`.
- Thêm khóa API và `APP_PASSWORD` vào Environment trên Render; không tải `.env.local` lên GitHub.
- Gắn persistent disk tại `/var/data`. Blueprint dùng gói Starter vì Render Free không có persistent disk. Nếu chạy Free mà không thay tầng lưu trữ, lịch sử/file có thể mất sau deploy hoặc khởi động lại.
- `APP_PASSWORD` trong Blueprint được sinh tự động; xem giá trị ở Render Environment để đăng nhập.
- Chỉ chạy một instance khi dùng SQLite trên disk cục bộ. Muốn nhiều instance cần chuyển DB/file sang dịch vụ dùng chung.

Render cung cấp HTTPS, cần cho micro và cài PWA. Sau deploy, mở URL Render bằng Chrome/Edge, chọn **Cài ứng dụng**; iOS dùng Safari → Chia sẻ → Thêm vào Màn hình chính. Không cần xuất APK để cài PWA từ trình duyệt.

## Kiểm tra

```powershell
npm run check
npx playwright install chromium
node scripts/smoke.mjs
node scripts/voice-smoke.mjs
node scripts/cough-test.mjs
node scripts/error-ui-test.mjs
node scripts/production-test.mjs
node scripts/system-test.mjs
```

Chạy app trước khi kiểm tra. `smoke.mjs` gọi API thật cho chat ảnh và research (có dùng hạn mức), kiểm tra đăng nhập, dữ liệu bữa ăn/lịch sử, nguồn trích dẫn, CSRF, PWA, offline shell và bố cục desktop/mobile. `voice-smoke.mjs` mô phỏng provider WebSocket, dùng mic giả của trình duyệt, kiểm tra lưu transcript, hai chiều audio, reload và phát lại; không kiểm chứng kết nối Voice thật hoặc phân tích tiếng ho. Có thể đặt `TEST_URL`, `APP_PASSWORD` và `TEST_CHROMIUM` cho môi trường khác.

Ảnh chụp kiểm tra nằm trong `artifacts/`, dữ liệu và khóa đều được loại khỏi Git.

Xem `TEST_REPORT.md` để biết kết quả và giới hạn kiểm thử. Có thể chạy toàn bộ bằng `npm test` khi app đang mở; một số kiểm tra dùng API thật và sử dụng hạn mức.
