# Triển khai

satago.vn chạy trên Vercel (team SataRobo, dự án `satago`, vùng Singapore), dữ liệu ở Supabase (org SataGo).

- **Đưa bản mới lên:** push hoặc merge vào `master`, Vercel tự build. Migration chạy trong lúc build bản chính thức (`scripts/vercel-build.ts`). Build lỗi thì web giữ bản cũ.
- **Quay về bản cũ:** Vercel → Deployments → chọn bản trước → Promote. Cấu trúc cơ sở dữ liệu không tự lùi lại.
- **Biến bí mật** (chỉ nằm trên Vercel): `DATABASE_URL` (cổng 6543), `APP_KEYS`, `APP_PROVIDERS`, `CRON_SECRET`. Mất `APP_KEYS` là không đọc lại được liên hệ của khách.
- **Việc nền:** `vercel.json` gọi `/api/cron/tick` 15 phút một lần (bài hẹn giờ, hàng đợi, báo khách bị sót, đăng ký webhook Telegram). Khách gửi biểu mẫu thì báo Telegram ngay.
- **Agent tăng trưởng** (`GROWTH`) đang tắt; bản Vercel không chạy `worker/index.ts`.
- **DNS:** Cloudflare, `satago.vn` và `www` là CNAME "DNS only". Bật proxy sẽ làm giới hạn tần suất theo IP không còn đúng.
