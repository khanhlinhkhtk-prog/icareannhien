# Tài khoản và gia đình — kết quả 02/12/2026

## Đã triển khai

- Màn hình đầu có Tạo gia đình, Nhập mã gia đình, Đăng nhập.
- Người tạo đăng ký email/mật khẩu, đặt tên gia đình, nhận quyền chủ cao nhất và mã mời 10 ký tự. Đăng ký xong mở ngay trang mã gia đình.
- Người thân nhập mã + tên, được ghi nhớ trên thiết bị, chờ duyệt lần đầu. Không cần đăng ký tài khoản riêng.
- Chủ duyệt/từ chối, xóa thành viên, đổi tên/mã mời, giao/gỡ quyền quản lý. Người quản lý không thể thay đổi chủ hoặc quyền của chính mình.
- Mỗi lịch sử gắn với gia đình và thành viên. Có lọc nhật ký theo thành viên; thông tin chia sẻ của người khác chỉ được xem.
- Bữa ăn/thuốc mặc định chia sẻ với người quản lý; mục đồng hành và audio mặc định riêng tư. Thành viên có thể chia sẻ hoặc thu hồi theo cuộc trò chuyện.

## Kiểm thử

Đã chạy bộ `npm test` gồm 7 nhóm trên máy chủ và DB tạm riêng; chạy lại family/production sau điều chỉnh cuối của màn đăng ký và xử lý đăng ký đồng thời.

| Nhóm | Kết quả |
| --- | --- |
| Đăng ký/đăng nhập | PASS: tên/email hợp lệ, trùng email, sai mật khẩu, logout; hai yêu cầu cùng email tạo đúng một tài khoản/gia đình |
| Tham gia/duyệt | PASS: mã + tên, tên trùng, chờ duyệt không đọc dữ liệu/dùng AI; duyệt xong vào app |
| Chủ/người quản lý | PASS: giao/gỡ quyền, không tự nâng quyền, không xóa chủ, không quản lý gia đình khác |
| Thu hồi quyền | PASS: đổi mã chặn mã cũ; xóa thành viên vô hiệu hóa phiên; hạ quyền chặn truy cập dữ liệu người khác |
| Riêng tư và cách ly | PASS: hai gia đình không đọc lẫn thread/ảnh/audio; người thường không đọc người khác; chủ không xem tâm sự riêng tư; thu hồi chia sẻ chặn cả file |
| Giao diện | PASS: đăng ký từ form, mở trang mã mời, nhập mã/chờ/duyệt trên mobile, dashboard chủ, bộ lọc thành viên, nội dung chia sẻ chỉ đọc |
| Production/migration | PASS: cookie Secure/HttpOnly/SameSite, tài khoản/phòng/phiên/chat/audio còn sau restart; mật khẩu băm scrypt; dữ liệu cũ giữ nguyên nhưng không gán cho gia đình mới |
| Chức năng chăm sóc | PASS: API thật cho chat, ảnh, thuốc/xét nghiệm và research có nguồn; nhật ký và lưu/xóa; UI 5 kích thước, PWA và offline shell |
| Voice và tiếng ho | PASS mô phỏng: ghi/nhận audio, transcript, nghe lại, không VAD không tạo nhận xét. Voice thật vẫn bị giới hạn scope/TTS của khóa, chưa kiểm chứng phân tích ho thực tế |
| Lỗi mạng/đầu vào | PASS: giữ bản nháp, phục hồi ô gửi, chặn ảnh lỗi/Origin lạ, HTML không thực thi, tệp bí mật không được phục vụ |

## Giới hạn bản này

- Chưa có xác minh email, email khôi phục mật khẩu hoặc chuyển quyền sở hữu cao nhất; có giao quyền quản lý.
- Hồ sơ thành viên qua mã gắn thiết bị. Đổi/xóa dữ liệu thiết bị cần chủ duyệt lại; để dùng lại tên, chủ có thể xóa hồ sơ cũ.
- SQLite cần persistent disk trên Render, một instance. Khi nâng cấp, lịch sử cũ chưa có chủ sở hữu được giữ nhưng không tự đưa vào gia đình mới.
- Chưa kiểm thử cài app trên điện thoại thật hoặc môi trường Render. Không thay đổi kết luận giới hạn y khoa của tính năng AI.

Chạy lại: `npm test` (tự mở máy chủ riêng, dùng API thật cho một số ca). Chạy riêng hai nhóm: `node scripts/run-tests.mjs family-test production-test`.
