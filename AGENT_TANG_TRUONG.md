# Agent tăng trưởng (G6)

Chạy trong tiến trình nền (`npm run worker`). Xem và điều khiển ở `/admin/growth` hoặc Telegram.

## Một ngày (giờ Việt Nam, đổi trong `config/growth.ts`)
| Giờ | Việc |
|---|---|
| 03:00 | Xu hướng 72 giờ, từ khóa gợi ý, theo dõi đối thủ, tối ưu theo số liệu |
| từ 04:00 | Chuẩn bị 3 bài (tối đa 6 lượt thử), đăng lúc 07:30, 14:00, 20:00 |
| 07:00, 21:00 | Báo cáo Telegram (`/gio` để đổi) |

Máy tắt qua mốc nào thì chạy bù khi bật lại, không làm trùng.

## Cách viết một bài
Tìm bài đang xếp cao → chỉ đọc cấu trúc (tôn trọng robots) → viết mới → cổng cứng (nguồn, độ dài, cụm cấm, liên hệ cá nhân, trùng cụm từ > 3%, trùng ý định) → một lượt AI chấm độc lập → sửa tối đa 2 vòng → **chỉ ≥ 85/100 và không lỗi chặn mới đăng**. Sau mỗi 3 bài tự rút bài học (chỉ được siết thêm luật; quay lại được bằng `/hoantac`).

## Ảnh
- Ảnh dựng sẵn ở `public/img` (khai báo trong `config/images.ts`), vẽ bằng `npx tsx scripts/make-images.ts` (chỉ vẽ ảnh còn thiếu).
- Mỗi bài mới: agent nhờ Codex (đăng nhập ChatGPT trên máy) vẽ ảnh bìa và ảnh giữa bài, tối đa `images.perDay` ảnh mỗi ngày; dùng hạn mức của tài khoản ChatGPT. Vẽ hỏng thì bài vẫn đăng với bìa theo chuyên mục.
- Bài cũ chưa có ảnh: `npx tsx scripts/article-images.ts`.
- Mọi ảnh đều ghi “Ảnh minh họa”. Đây không phải ảnh chuyến đi thật của SataGo; thay bằng ảnh thật khi có. Không vẽ bản đồ, cờ, logo, chữ.

## Bật, tắt
- Viết ngay: `npm run write:now -- 3` (đừng chạy khi tiến trình nền đang chạy).
- Dừng: `/tamdung` hoặc nút “Dừng agent”. Bài đã hẹn giờ vẫn đăng; muốn gỡ thì lưu trữ trong CMS.
- Chờ duyệt thay vì tự đăng: `/tuduyet tat`.

## Telegram
1. Nhắn @BotFather, tạo bot, lấy token.
2. `npm run telegram:setup`, dán token vào dòng ẩn (không gửi token qua chat).
3. Gửi cho bot lệnh `/ghep <mã>` hiện trên màn hình. Gõ `/help` để xem lệnh.
4. Có khách mới thì bot báo trong khoảng 10 giây, mỗi khách một lần (`lib/telegram/leads.ts`). Tin không chứa tên, số điện thoại, email; xem trong CRM.

Chạy với `GROWTH=off` mà vẫn cần báo khách: đặt `TELEGRAM=on`. Trên VPS: `docker compose --env-file deploy/.env -f deploy/compose.yml exec worker node_modules/.bin/tsx scripts/telegram-setup.ts`.

## Chạy 24/7
`npm run build && node scripts/service.mjs install` (gỡ: `uninstall`). Lệnh này ghi hai LaunchAgent vào `~/Library/LaunchAgents`. Dịch vụ chỉ chạy khi tài khoản macOS đã đăng nhập.

## Index và quà tặng
- `/sitemap.xml`, `/feed.xml`, IndexNow (Bing, Yandex…) tự gửi khi `SITE_URL` là https công khai. Google: nộp sơ đồ trang một lần trong Search Console.
- Pop-up quà tặng trong bài (đọc ~40% hoặc 30 giây). Người đăng ký vào CRM, nội dung quà ở `public/qua-tang/` (sửa từ `assets/qua-tang/cam-nang.html`). Hệ thống chưa gửi email: người đăng ký tải ngay trên trang.

## Giới hạn
- Thứ hạng chỉ có khi nhập CSV Search Console ở SEO Center; chưa nối API.
- Điểm 85 là AI chấm AI, chưa có người kiểm chứng số liệu.
- Đăng nhiều bài AI không biên tập có rủi ro bị Google coi là lạm dụng nội dung hàng loạt.
- Dùng hạn mức gói Claude trên máy, trần 60 lượt gọi/ngày.
