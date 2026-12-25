# Vòng phản hồi

Thu thập → Phân tích → Nhận diện → Đề xuất → Thử → Đo → Học → Cải tiến.

| Bước | Thực hiện |
|---|---|
| Thu thập | Sự kiện trên web (tự đo), khách từ biểu mẫu, chi phí agent, CSV Search Console |
| Nhận diện | 8 bộ phát hiện: ít nhấp, gần trang một, đang giảm, chuyển đổi tốt, truy cập không ra khách, nội dung cũ, cạnh tranh từ khóa, agent tốn kém. Ngưỡng ở `config/business.ts` (`DETECTORS`), thiếu mẫu thì không kết luận |
| Đề xuất | Tự tạo thay đổi cho 3 loại (ít nhấp, gần trang một, không ra khách); loại còn lại xử lý tay |
| Thử | Người có quyền bấm “Duyệt & áp dụng”; hệ thống lưu bản trước |
| Đo | So trước/sau: cải thiện ≥10% thì giữ, kém ≥5% thì khôi phục, còn lại hoặc thiếu mẫu (<200 hiển thị hay <100 lượt xem) là chưa rõ |
| Học | Ghi bài học vào sổ, dùng cho đề xuất lời nhắc |

Giới hạn: so sánh trước–sau theo thời gian, **không phải A/B test**, nên mùa vụ hoặc thay đổi của Google có thể làm sai. Tiến trình nền (`npm run worker`) phân tích số liệu thật mỗi ngày và đo các thử nghiệm đã được người duyệt áp dụng sau ít nhất 14 ngày (`config/business.ts`, `EXPERIMENT.minDays`): giữ hoặc khôi phục, ghi bài học. Chưa đủ mẫu thì chờ tiếp. Việc đề xuất và áp dụng thay đổi vẫn do người bấm.

Chạy thử trọn vòng trên dữ liệu kiểm thử (chỉ trên CSDL riêng, được dùng trong `npm test` và `npm run test:e2e`): một thử nghiệm giữ, một khôi phục. Đó **không phải kết quả thật**.

## Tự nâng cấp
Đề xuất (lời nhắc / bản vá mã / tính năng / lỗi) → kiểm thử trên nhánh và thư mục riêng, chạy `tests/unit` trước và sau → chủ quản trị duyệt → gộp → hoàn tác được. Bản vá chỉ được chạm `app components lib config docs knowledge`, trừ phần đăng nhập, quyền, mã hoá, CSDL, cấu hình, kiểm thử. Mã của bản vá chạy trong hộp cát macOS (không mạng, không đọc thư mục người dùng và `.data`, chỉ ghi vào thư mục tạm); đây không phải máy ảo, và mã đã gộp chạy không giới hạn: đọc diff trước. Gộp xong cần build và khởi động lại. Lời nhắc chỉ được kiểm ràng buộc; so chất lượng hai phiên bản cần mô hình thật.
