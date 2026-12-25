# ERROR_LOG
| Ngày | Lỗi | Nguyên nhân | Sửa |
|---|---|---|---|
| 25/12 | Hàng đợi không nhận việc | Đồng hồ máy ảo Docker lệch máy chủ | Dùng `now()` của CSDL |
| 25/12 | Chặn nhầm “Số mốt” | So cụm cấm sau khi bỏ dấu | So khớp có dấu |
| 25/12 | Build hỏng `unknown utility btn` | Tailwind 4 không `@apply` được lớp thường | Khai báo `@utility btn` |
| 25/12 | Tràn ngang ở 390px | Ô lưới không co | `.grid > * { min-width: 0 }` |
| 25/12 | Lưu cài đặt không hiện thông báo | `key` làm biểu mẫu dựng lại | Bỏ `key` |
| 25/12 | Bản vá lách được danh sách tệp bảo vệ (tiêu đề giả, `[..]`) | Kiểm đường dẫn bằng chữ trong diff | Lấy danh sách từ git, literal pathspec, không phân biệt hoa thường |
| 25/12 | Mã bản vá chạy không giới hạn khi “Kiểm thử” | Chạy test thẳng trên máy | Hộp cát `sandbox-exec` |
| 25/12 | Web nghe trên mọi địa chỉ mạng | `next start` thiếu `-H` | Thêm `-H 127.0.0.1` |
| 25/12 | Điểm đến thật chưa xác minh vẫn hiện ở trang chủ/tìm kiếm | Chỉ lọc ở trang điểm đến | Lọc tại `lib/entries.ts` |
