# ARCHITECTURE

Một ứng dụng Next.js (App Router) + một tiến trình nền, chung PostgreSQL.

```
Trình duyệt ─► Next.js :3600 ─► lib/ (nghiệp vụ, kiểm quyền) ─► PostgreSQL :5436 (Docker)
                                   ▲
worker/ (hàng đợi, lịch, hẹn giờ) ─┘──► nhà cung cấp AI: none | test | live (Anthropic)
```

| Thư mục | Vai trò |
|---|---|
| app/ | Trang công khai, khu /admin, API /api/v1 |
| components/ | Giao diện dùng chung |
| lib/ | Nghiệp vụ; mọi hàm ghi đều nhận `actor` và tự kiểm quyền |
| lib/ai, lib/feedback | 10 agent, vòng phản hồi |
| db/ | Lược đồ Drizzle và migration |
| config/ | Ngưỡng, trọng số, vai trò, trường nội dung |
| knowledge/ | DNA và từ khóa đưa vào kho tri thức |

## Quyết định
- **Một mô hình nội dung**: `entries` + `revisions` bất biến cho chương trình, điểm đến, bài viết, trang… nên duyệt luôn gắn với đúng một phiên bản.
- **Hàng đợi bằng bảng** `jobs` + `FOR UPDATE SKIP LOCKED`, không cần Redis.
- **RAG bằng full-text** trên văn bản đã bỏ dấu, không cần mô hình nhúng.
- **data_origin real|test** trên số liệu; không bao giờ cộng chung. Nguồn chưa kết nối trả `null`.
- **Nội dung mẫu** (origin `sample`): có nhãn, noindex, không vào sitemap, ẩn hẳn khi `SHOW_SAMPLE_DATA=false`.
- **Bảo mật**: phiên lưu băm; mật khẩu scrypt; liên hệ khách mã hoá AES-256-GCM, khoá ở `.data/keys.json`; CSDL chỉ nghe 127.0.0.1; Markdown tự dựng thành phần tử React (không chèn HTML thô).
