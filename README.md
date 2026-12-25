# SataGo — Website & AI SEO Engine (chạy trên Mac mini)

## Chạy
Cần: Node 26, Docker (colima đang chạy), Google Chrome (cho kiểm thử trình duyệt), gitleaks.

```bash
npm install --ignore-scripts     # lần đầu
npm run setup                    # bật Postgres (127.0.0.1:5436), tạo bảng, nạp dữ liệu khởi tạo
npm run build && npm start       # http://localhost:3600
npm run worker                   # cửa sổ thứ hai: hàng đợi agent, hẹn giờ xuất bản
```

- Quản trị: http://localhost:3600/admin — tài khoản và mật khẩu sinh ngẫu nhiên, nằm ở `.data/tai-khoan-quan-tri.txt`.
- Sửa mã thì phải `npm run build` rồi khởi động lại. Khi phát triển dùng `npm run dev`.
- Không tự khởi động cùng máy (chưa cài LaunchAgent).

## Vận hành hằng ngày
| Việc | Ở đâu |
|---|---|
| Soạn, duyệt, xuất bản | Sản phẩm / Nội dung: người soạn gửi → người duyệt duyệt → người xuất bản đăng |
| Khách gửi biểu mẫu | CRM Center |
| Từ khóa, nhập số liệu Search Console, vòng phản hồi | SEO Center |
| Giao việc cho agent, ngân sách, đề xuất nâng cấp | AI Agent Center |
| Chế độ AI, tài khoản | Cài đặt |

## Sao lưu và khôi phục
```bash
npm run backup          # .data/backups/<thời điểm>/ (CSDL, ảnh, khoá giải mã)
npm run restore:check   # khôi phục thử vào CSDL tạm, đối chiếu rồi xoá
```
Khôi phục thật (ghi đè dữ liệu đang dùng): dừng web và worker, chép `keys.json` và `uploads` về `.data/`, rồi
`docker compose exec -T db pg_restore -U satago -d satago --clean --if-exists < .data/backups/<thời điểm>/db.dump`.
**Mất `.data/keys.json` là mất khả năng đọc liên hệ khách.** Nên chép bản sao lưu sang ổ khác; hiện chưa có lịch tự động.

## Bật AI thật
1. Lấy khoá API Claude; đặt `ANTHROPIC_API_KEY` hoặc sao `config/providers.example.json` thành `.data/providers.json` rồi điền.
2. Cài đặt → Chế độ “Thật”. Mỗi agent có trần 5 USD/tháng, sửa ở Agent Center.
3. Mô hình mặc định `claude-opus-5-6` yêu cầu tổ chức cho phép lưu dữ liệu 30 ngày phía Anthropic.

Chế độ “Thật” chưa từng được chạy (chưa có khoá).

## Trước khi đưa lên Internet (chưa làm)
Tên miền, HTTPS, mật khẩu cho Postgres, `SITE_URL`, `SHOW_SAMPLE_DATA=false`, giới hạn tần suất tại proxy (hiện nằm trong bộ nhớ và dựa vào `x-forwarded-for`), sao lưu định kỳ, giám sát, rà chính sách quyền riêng tư.

Từ rà bảo mật 25/12, còn phải làm trước khi mở ra Internet: để khoá giải mã tách khỏi bản sao lưu; thêm chức năng đổi mật khẩu rồi xoá `.data/tai-khoan-quan-tri.txt`; siết CSP (đang cho script nội dòng) và bật HSTS; xoá EXIF/GPS của ảnh tải lên; proxy phải tự ghi `x-forwarded-for` và chặn yêu cầu quá lớn.

Mặc định web chỉ nghe trên 127.0.0.1.

## Nâng cấp
`git log` để xem mốc; chạy `npm run typecheck`, `npm test`, `npm run test:e2e` (CSDL riêng `satago_e2e`, cổng 3601) trước khi commit. Đổi lược đồ: sửa `db/schema.ts` → `npm run db:generate` → `npm run db:migrate`.

Tài liệu: ARCHITECTURE · DATABASE_SCHEMA · API_CONTRACT · AI_AGENT_REGISTRY · SEO_STRATEGY · FEEDBACK_LOOP · TEST_PLAN · PROGRESS.

## Agent tăng trưởng
Xem `AGENT_TANG_TRUONG.md`.
