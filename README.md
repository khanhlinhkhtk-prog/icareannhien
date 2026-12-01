# An Nhiên

Web app/PWA tiếng Việt hỗ trợ chăm sóc người cao tuổi. Dùng trên trình duyệt hoặc cài lên màn hình chính từ Chrome, Edge và Safari. Giao diện có ba mục: **Bữa ăn**, **Bạn đồng hành**, **Thuốc & xét nghiệm**.

## Chạy trên máy

Cần Node.js 24 trở lên.

```powershell
npm ci
npm start
```

Mở http://localhost:3218. Người tạo chọn **Tạo gia đình**, nhập tên, tên gia đình, email và mật khẩu (ít nhất 8 ký tự). Người thân chọn **Nhập mã gia đình**, nhập mã 10 ký tự và tên, chờ chủ gia đình duyệt. Người có tài khoản đăng nhập lại bằng email/mật khẩu; thành viên tham gia bằng mã được ghi nhớ trên thiết bị. Khóa SkyTruong nằm trong `.env.local`, không được commit.

## Gia đình và phân quyền

- **Chủ gia đình:** xem mã mời, đổi mã/tên gia đình, duyệt hoặc từ chối người tham gia, xóa thành viên, giao/gỡ quyền người quản lý. Chủ gia đình giữ quyền cao nhất.
- **Người quản lý:** duyệt thành viên thường, xem thông tin được chia sẻ; không đổi mã, tự nâng quyền hoặc xóa chủ gia đình/người quản lý khác.
- **Thành viên:** dùng tính năng với hồ sơ và lịch sử của mình. Bữa ăn/thuốc mặc định chia sẻ với người quản lý; tâm sự/voice mặc định riêng tư. Có thể thay đổi chia sẻ cho từng cuộc trò chuyện.
- Chủ/người quản lý chỉ xem nội dung thành viên đã chia sẻ, không chỉnh sửa hoặc trò chuyện thay họ. Trong Lịch sử có bộ lọc thành viên; mục Gia đình có nút Xem nhật ký.
- Mỗi gia đình được tách dữ liệu ở backend, kể cả đường dẫn ảnh/audio. Xóa thành viên thu hồi toàn bộ phiên truy cập của họ. Đổi mã không xóa người đã tham gia.
- Mật khẩu được băm bằng scrypt với salt riêng; phiên dùng cookie HttpOnly/SameSite, Secure khi production. Thành viên không cần tự đăng ký tài khoản; khi đổi/xóa dữ liệu thiết bị, chủ gia đình có thể xóa hồ sơ cũ để họ tham gia lại với cùng tên.
- Chưa có xác minh email, gửi email khôi phục mật khẩu hoặc chuyển quyền sở hữu cao nhất. Một tài khoản hiện tạo một gia đình.

## Các chức năng đã xây dựng

- **Bữa ăn:** tải tối đa 4 ảnh/lượt, nén ảnh trước khi gửi, chat phân tích ảnh, ghi bữa/ngày, xác nhận mức ăn, biểu đồ 7 ngày dựa trên mức ăn đã xác nhận. Thứ tự mặc định của hai ảnh là trước và sau bữa; có thể giải thích thứ tự trong tin nhắn.
- **Bạn đồng hành:** chat tâm sự và trò chơi trí nhớ; tích hợp Voice Chat theo SDK SkyTruong, text và giọng trả về cùng một phiên; tắt mic, ngắt lời, kết thúc. Người dùng đồng ý ghi âm trước khi mở mic. Lưu giọng người dùng theo phiên, giọng AI theo phản hồi, transcript và chat; có phát lại, tải về và xóa lịch sử. Cần nhấn **Kết thúc** và đợi lưu xong trước khi đóng app.
- **Tiếng ho:** nút riêng trong màn hình đồng hành, ghi tối đa 20 giây trước khi yêu cầu nhận xét. Tắt lọc nhiễu/AGC trong chế độ này để tránh làm mất âm thanh ho. Nếu VAD không ghi nhận một lượt âm thanh, ứng dụng nói rõ chưa thể phân tích và vẫn lưu bản ghi. Đây là thử nghiệm mô tả âm thanh, chưa được kiểm chứng để phát hiện bệnh hoặc làm hệ thống cảnh báo y khoa.
- **Thuốc & xét nghiệm:** ảnh và text gửi tới Responses API, bắt buộc gọi `web_search`, hiển thị nguồn trích dẫn từ kết quả API. Hướng dẫn AI đọc tên/hàm lượng, đánh dấu chữ không rõ, kiểm tra tương tác và giải thích khoảng tham chiếu; không tự thay đổi thuốc.
- **PWA:** manifest, icon, service worker, hướng dẫn cài trên iOS/Android/desktop, vỏ ứng dụng ngoại tuyến. AI và lịch sử cần Internet. Service worker không cache API, ảnh sức khỏe hay bản ghi âm.
- **Lưu trữ:** SQLite và file trong `DATA_DIR`, kiểm tra Origin, giới hạn lượt đăng ký/đăng nhập/tham gia/chat/voice. Chỉ phiên thành viên hợp lệ được đọc dữ liệu theo quyền; thành viên chờ duyệt không được dùng AI hoặc xem lịch sử gia đình.

## Cấu hình API

Xem `.env.example`. Tất cả khóa chỉ ở backend, không dùng tiền tố biến công khai.

| Biến | Ý nghĩa |
| --- | --- |
| `SKYTRUONG_API_KEY` | Khóa dùng chat, ảnh và research |
| `SKYTRUONG_CHAT_MODEL` | Mặc định `gpt-6.2-sol` |
| `SKYTRUONG_VOICE_API_KEY` | Khóa Voice Chat riêng; bỏ trống thì thử khóa chính |
| `SKYTRUONG_TTS_API_KEY` | Chỉ thêm cho khóa Realtime legacy theo luồng hai khóa |
| `SKYTRUONG_VOICE_ID` | ID preset giọng thật, lấy từ danh sách voices; không tự đặt tên giọng |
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
- Thêm khóa API vào Environment trên Render; không tải `.env.local` lên GitHub.
- Gắn persistent disk tại `/var/data`. Blueprint dùng gói Starter vì Render Free không có persistent disk. Nếu chạy Free mà không thay tầng lưu trữ, lịch sử/file có thể mất sau deploy hoặc khởi động lại.
- Tạo tài khoản/gia đình ngay trên màn hình mở đầu. `AUTH_REQUIRED` và `APP_PASSWORD` của bản cũ không còn dùng; phiên gia đình luôn được yêu cầu.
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
node scripts/family-test.mjs
node scripts/system-test.mjs
```

Chạy từng script với app đang mở và `TEST_URL` trỏ tới app. Test tự đăng ký gia đình giả lập. `smoke.mjs`/`system-test.mjs` gọi API thật cho ảnh và research, có dùng hạn mức. `family-test.mjs` kiểm tra hai gia đình, phân quyền, thu hồi phiên, chia sẻ và riêng tư. Các test Voice/cough mô phỏng provider, không kiểm chứng khả năng chẩn đoán. Có thể đặt `TEST_CHROMIUM` để dùng Chromium đã cài.

Ảnh chụp kiểm tra nằm trong `artifacts/`, dữ liệu và khóa đều được loại khỏi Git.

Chạy `npm test` để tự mở máy chủ và DB kiểm thử riêng, chạy toàn bộ rồi dọn dữ liệu giả lập. Xem `FAMILY_TEST_REPORT.md` cho bản có tài khoản gia đình; `TEST_REPORT.md` ghi kết quả giai đoạn trước.

## Nâng cấp từ bản dùng chung lịch sử

Khởi động tự thêm bảng tài khoản/gia đình và cột phân quyền, giữ nguyên dữ liệu cũ. Lịch sử cũ chưa có chủ sở hữu được giữ trong DB nhưng không tự gán hoặc công khai cho gia đình mới. Không cần xóa disk hoặc DB khi deploy.
