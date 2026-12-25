# API

Mọi phản hồi JSON: `{ data, meta: { request_id, next_cursor }, error }`. Lỗi: `error = { code, message, field_errors? }`.

## Công khai
| Phương thức | Đường dẫn | Ghi chú |
|---|---|---|
| GET | /api/v1/programs, /destinations, /articles, /search | `q`, `cursor`, `limit` ≤ 50. Chỉ bản đã xuất bản. Trường `sample` đánh dấu dữ liệu mẫu |
| POST | /api/v1/leads | JSON cùng nguồn + header `idempotency-key`. 201 tạo mới, 200 gửi lại, 409 cùng khoá khác nội dung, 422 lỗi trường, 429 quá 8 lần/10 phút |
| POST | /api/v1/events | Sự kiện đo lường; chỉ tên và thuộc tính khai báo sẵn, không nhận chữ tự do. 202 |
| GET | /api/v1/health | 200 / 503 |
| GET | /api/media/{id} | Ảnh đã tải lên |

Trường của `leads`: xem `leadInput` trong `lib/leads.ts`.

## Quản trị
Không có REST riêng: thao tác ghi đi qua server action (`app/admin/actions.ts`), cần cookie phiên `sg_session` (httpOnly, SameSite=Lax, 12 giờ); quyền kiểm ở `lib/`.
Xuất tệp: `GET /admin/export/leads` (quyền crm.export), `GET /admin/export/keywords` (seo.read). 401 chưa đăng nhập, 403 thiếu quyền.

`GET /admin/export/lead?id=<mã bản ghi>` (quyền privacy.manage): JSON dữ liệu của một khách theo yêu cầu cung cấp dữ liệu, có ghi nhật ký; không gồm ghi chú nội bộ.

## Quà tặng và index
| POST | /api/v1/gift | JSON cùng nguồn: `name`, `email`, `consent: true`, `marketing?`, `page`. 201 kèm đường dẫn tải; giới hạn như `leads` |
|---|---|---|
| GET | /feed.xml, /indexnow.txt | công khai |
