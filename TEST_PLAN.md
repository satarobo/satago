# Kế hoạch kiểm thử

| Lớp | Lệnh | Phạm vi |
|---|---|---|
| Kiểu | `npm run typecheck` | toàn bộ |
| Đơn vị | `npm run test:unit` | CSV, điểm cơ hội, bộ phát hiện, kiểm soát nội dung, Markdown/XSS, phân quyền, lọc bản vá |
| Tích hợp | `npm test` (CSDL `satago_test`, bị xoá mỗi lần) | duyệt phiên bản, khách trùng, IDOR, agent, ngân sách, vòng phản hồi, nâng cấp lời nhắc và bản vá |
| Trình duyệt | `npm run build && npm run test:e2e` (CSDL `satago_e2e`, cổng 3601) | luồng chính + mọi màn hình ở 1440 và 390px, ảnh trong `test-results-anh/` |
| Sao lưu | `npm run backup && npm run restore:check` | khôi phục thử |
| Dữ liệu cá nhân | `npm run check:pii` | tệp đưa lên git |

Ma trận nghiệm thu theo đặc tả: `docs/NGHIEM_THU.csv`.
Chưa kiểm: 360/768/1024/1920px, trình đọc màn hình, điều hướng bàn phím đầy đủ, hiệu năng/tải, mạng chậm, Safari/Firefox, chế độ AI thật.
