# Nội dung đã thống nhất

## Phạm vi
- Mục tiêu: build và deploy app trong 2 giờ; thảo luận từng chức năng trước khi triển khai.
- Giữ: theo dõi ăn uống bằng ảnh, phân tích giọng nói, phân tích tiếng ho, rà soát tương tác nhiều đơn thuốc, giải thích xét nghiệm, trò chuyện/tâm sự và rèn luyện trí nhớ.
- Bỏ: radar mmWave và các tính năng khác trong ảnh không thuộc danh sách trên.

## 1. Theo dõi ăn uống
- Đã chốt: phải có ảnh làm đầu vào.
- Cập nhật: có chat để người dùng trao đổi về bữa ăn và kết quả phân tích.
- Đang đề xuất, CHƯA chốt: hai ảnh trước/sau bữa ăn; AI ước lượng lượng đã ăn; người dùng xác nhận; lưu nhật ký và theo dõi xu hướng.
- Chưa chốt chi tiết input, output và quy tắc cảnh báo.

## Cập nhật cách gom chức năng theo yêu cầu người dùng
- Theo dõi ăn uống: ảnh và chat.
- Gom hỗ trợ tinh thần, phân tích giọng nói và phân tích tiếng ho thành một chức năng hội thoại.
- Hội thoại: voice-to-voice; đầu ra gồm giọng AI và chat phản hồi; phải lưu lịch sử voice.
- Phân tích tiếng ho và đưa cảnh báo khi phát hiện dấu hiệu cần chú ý.
- Rà soát tương tác thuốc/đơn thuốc: input ảnh và text; dùng tra cứu/research; output chat.
- Chưa xác định research dùng công cụ hoặc nguồn dữ liệu nào; chưa kiểm chứng SkyTruong hỗ trợ tra cứu web tích hợp.
- Cần chốt: lưu lịch sử voice gồm file âm thanh, bản chép lời hay cả hai; đề xuất cả hai nhưng chưa được xác nhận.
- Giải thích xét nghiệm đã nằm trong phạm vi trước đó; người dùng chưa xác nhận giữ riêng hay gom vào quản lý y tế trong cách chia mới.
- Giới hạn kỹ thuật cần thể hiện đúng: hiểu nội dung lời nói khác với phân tích đặc điểm âm học; chưa có mô hình đã kiểm chứng cho dự đoán bệnh từ giọng nói/tiếng ho.

## API — kiểm tra ngày 01/12/2026
- Dùng SkyTruong theo yêu cầu người dùng. Khóa lưu riêng trong `.env.local`, đã loại khỏi Git bằng `.gitignore`.
- Base URL: `https://api.skytruong.com/v1`.
- Đã gọi thật `/models`: HTTP 200.
- Đã gọi thật `/chat/completions` với `gpt-6.2-sol`: chat văn bản HTTP 200.
- Đã gửi `anh1.jpg` vào cùng endpoint/model: HTTP 200, đọc đúng hai nhóm tính năng đầu tiên. Đây là kiểm tra đọc ảnh, chưa kiểm chứng ước lượng khẩu phần.
- Tìm thấy tích hợp Voice ở dự án bên cạnh: `../THAYTRIGDQP/app/api/voice/session/route.ts` và `../THAYTRIGDQP/lib/vendor/skytruong-voice-client.js`.
- Voice dùng POST `/voice/sessions`, model `gpt-realtime-2.1`, sau đó WebSocket `/v1/realtime` với token phiên tạm thời.
- Thử tạo phiên bằng khóa được cung cấp: HTTP 400, mã `tts_key_required`. Thông báo nhà cung cấp: "Legacy Realtime keys require an owned TTS key; use a Voice Chat key for a unified plan."
- Voice realtime chưa hoạt động với cấu hình hiện tại; cần khóa Voice Chat hoặc cấu hình TTS theo tài liệu nhà cung cấp. Chưa tích hợp Voice vào app.
- Khóa chính chỉ dùng phía server. Không ghi khóa vào tài liệu hay mã frontend.

## Tài liệu Voice Chat người dùng cung cấp
- Đã đọc `C:/Users/tuan dam duc/Downloads/txxt.txt`.
- Tài liệu xác nhận input audio vào model bằng PCM16 LE mono 24 kHz qua `input_audio_buffer.append`; không chỉ gửi transcript.
- Output gồm text (`response.output_text.delta`) và audio TTS PCM16 mono 48 kHz (`skytruong.tts.audio`).
- Có transcript đầu vào qua `conversation.item.input_audio_transcription.completed`.
- Phiên không có tools; không mặc định dùng phiên Voice để research thuốc.
- Tài liệu có event TTS done/archive_error nhưng đoạn được cung cấp không mô tả API lấy lịch sử/file; app cần chủ động thiết kế lưu audio và transcript.
- Chưa có cam kết trong tài liệu về nhận diện tiếng ho, phân tích bệnh lý giọng nói, hay gửi file audio vào model gpt-6.2-sol.
- Có thể thử hướng gửi âm thanh ho trực tiếp cho Realtime và yêu cầu mô tả; chưa kiểm chứng hiệu quả. VAD/điều kiện chỉ chấp nhận transcript có chữ có thể bỏ qua tiếng ho, cần kiểm tra riêng.
- Tài liệu khẳng định legacy Realtime key cần thêm `tts_api_key`; phù hợp lỗi `tts_key_required` đã nhận. Voice Chat key thì bỏ trường này.

## Triển khai được người dùng yêu cầu
- Giai đoạn trước: tạm thời bỏ đăng nhập để thử app. Phương án này đã được thay bằng tài khoản + room gia đình ở bản cập nhật 02/12/2026 bên dưới.
- Là web và app cài từ trình duyệt: triển khai PWA, không phải bản APK/native.
- Nền tảng deploy đã chọn: Render, sau khi push GitHub; chưa push hoặc deploy khi đang xây dựng bản local.
- Đã xây ba mục: Bữa ăn; Bạn đồng hành (tâm sự, luyện trí nhớ, voice, thử nhận xét tiếng ho); Thuốc & xét nghiệm.
- App lưu cả audio người dùng và AI, cùng transcript/chat, vào SQLite/file trên máy chủ; có phát lại/tải về/xóa. Đây là lựa chọn triển khai theo yêu cầu lưu lịch sử voice, có checkbox đồng ý ghi âm.
- Đã xác minh `/responses` với `web_search` hoạt động và trả nguồn thật, dùng cho mục Thuốc & xét nghiệm.
- `/voice/capabilities` hoạt động với khóa hiện tại; `/voice/voices` trả `service_scope_denied`. Voice thật còn cần khóa Voice Chat hoặc TTS theo luồng legacy.
- PWA không cache dữ liệu sức khỏe; chế độ ngoại tuyến chỉ mở giao diện. Cấu hình Render có persistent disk để giữ lịch sử sau restart/deploy.
- Đã kiểm tra thật: đăng nhập, chat ảnh, lưu bữa ăn, reload lịch sử, research có nguồn, kiểm tra Origin, manifest/icons/service worker, offline shell và bố cục mobile/desktop.
- Đã kiểm tra bằng provider mô phỏng: audio mic → transcript/giọng AI → lưu hai chiều → reload và phát lại. Chưa kiểm chứng phân tích ho hay biomarker y khoa.
- Đã kiểm thử mở rộng theo yêu cầu "test hết": xem `TEST_REPORT.md`. API ảnh đơn thuốc/xét nghiệm và research thật đã qua; luồng lỗi mạng, tiếng ho không có VAD, UI 5 kích thước và restart production đã qua. Voice thật lần cuối trả `scope_denied`; đây là phần còn bị chặn bởi quyền khóa.

## Tài khoản và room gia đình — 02/12/2026
- Người dùng đã yêu cầu triển khai: người tạo đăng ký tài khoản, tạo gia đình và là chủ có quyền cao nhất; người thân dùng mã gia đình + đặt tên.
- Màn hình mở đầu có Tạo gia đình, Nhập mã gia đình, Đăng nhập. Email/mật khẩu dành cho chủ gia đình; thành viên qua mã được lưu phiên trên thiết bị.
- Chủ duyệt lần đầu, đổi mã mời/tên gia đình, giao/gỡ quyền người quản lý, xóa thành viên. Người quản lý không được thay quyền chủ hoặc tự nâng quyền.
- Dữ liệu gắn gia đình và thành viên. Người quản lý xem nhật ký được chia sẻ theo người; không xem tâm sự riêng tư và không sửa dữ liệu thay thành viên.
- Bữa ăn/thuốc mặc định chia sẻ; mục đồng hành/voice mặc định riêng tư, có checkbox chia sẻ theo cuộc trò chuyện.
- Xóa thành viên thu hồi phiên; đổi mã vô hiệu hóa mã cũ. Không có email xác minh/khôi phục mật khẩu ở bản này.
- Dữ liệu cũ không có chủ sở hữu vẫn giữ trong DB nhưng không tự gán cho gia đình đầu tiên.
