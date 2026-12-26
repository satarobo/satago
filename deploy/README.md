# Triển khai satago.vn
Push hoặc merge vào `master` → VPS tự phát hiện trong khoảng 1 phút → build → sao lưu CSDL → chạy bản mới. Build lỗi hoặc bản mới không chạy được thì web giữ/quay về bản cũ (thay đổi CSDL không tự hoàn tác; bản sao lưu ở `.data/backups-deploy/`).

Trên VPS, trong `~/satago`:
- Xem kết quả: `tail deploy/auto-deploy.log` (chi tiết: `deploy/build.log`)
- Chạy lại commit hiện tại: `rm deploy/.last-sha`
- Tạm dừng: `crontab -e`, thêm `#` trước dòng `auto-deploy.sh`

Các tệp trong thư mục `deploy/` này **không** tự cập nhật lên VPS; sửa xong phải chép tay lên `~/satago/deploy/`.
Mật khẩu nằm ở `deploy/.env` và `.data/` trên VPS, không đưa lên git.
