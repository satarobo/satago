# DNA-11 — Website & Vibe Coding DNA
## 1. Mục đích và phạm vi MVP
Website chính thức sẽ giới thiệu SataGo, sản phẩm học đường, năng lực giáo dục, quy trình an toàn và nội dung kiến thức SEO; thu yêu cầu tư vấn nhà trường/phụ huynh. Không tự giả lập hệ thống đặt tour thanh toán/track trẻ khi chưa có backend và quy trình. Không bán Media. GuideGo là nền tảng khác, website chỉ giới thiệu trạng thái đúng và kết nối khi được duyệt.
## 2. Sitemap và màn hình
| Màn hình | Đường dẫn đề xuất | Thành phần và CTA |
|---|---|---|
| Trang chủ | / | Hero, giá trị, 5 nhóm sản phẩm, quy trình, đối tượng, bằng chứng xác minh, CTA tư vấn |
| Giới thiệu | /ve-satago | Triết lý, sứ mệnh, giá trị, phạm vi thương hiệu |
| Danh mục | /chuong-trinh | Filter theo tuổi/chủ đề/nhóm, thẻ chương trình, CTA |
| Chi tiết | /chuong-trinh/[slug] | Mục tiêu, đối tượng, lịch dự kiến, bao gồm, điều kiện, trạng thái, FAQ |
| Đối tượng | /nha-truong ; /phu-huynh | Nhu cầu, quy trình và CTA theo vai trò |
| Điểm đến | /diem-den ; /diem-den/[slug] | Điểm đã khảo sát, chủ đề học, thông tin xác minh |
| Safety | /an-toan-hoc-duong | SOP tổng quát, vai trò, quyền riêng tư, FAQ |
| GuideGo | /guidego | Giá trị, vai trò, nhãn tính năng dự kiến/đã nghiệm thu |
| Kiến thức | /kien-thuc ; /kien-thuc/[slug] | Hub, article, breadcrumb, related, CTA |
| Tư vấn | /tu-van | Form, xác nhận đã nhận, thông tin liên hệ verified |
| Tuyển dụng | /tuyen-dung | Vị trí đã duyệt hoặc trạng thái chưa có, không đăng tin giả |
| Chính sách | /chinh-sach/[slug] | Quyền riêng tư, điều khoản sau thẩm định; FAQ/contact |
## 3. Luồng chức năng
Người dùng chọn vai trò hoặc chủ đề → xem danh mục → chi tiết chương trình → form tư vấn → xác nhận nhận yêu cầu → CRM/admin phân công → tư vấn viên liên hệ. Tìm kiếm site theo bài/chương trình; filter chỉ dữ liệu công bố. Kết quả empty state rõ. Form: tên người liên hệ trưởng thành, vai trò, tổ chức tùy chọn, kênh liên hệ, cấp lớp/nhóm, số người dự kiến, khu vực, nhu cầu, đồng ý liên hệ. Không hỏi tên, ảnh, sức khỏe hoặc vị trí từng học sinh.
## 4. Data model/API đề xuất
| Entity | Trường tối thiểu |
|---|---|
| Program | id, slug, title, category, audience, learning_outcomes, duration, location_ref, status, published_at, owner, evidence_refs, quote_policy |
| Destination | id, slug, name, region, educational_theme, verification_status, accessibility_summary, verified_at |
| Article | id, slug, title, body, cluster, canonical_url, status, author, source_refs, reviewed_at |
| Lead | id, adult_contact, role, organization, region, need, program_id, consent_at, status, assigned_to, created_at |
| Asset | id, alt, rights_status, source, approval, expiry |
| GuideGoFeature | code, name, stage, verification_status, reviewed_at |
API dự kiến GET public programs/articles/destinations; POST lead có validation, rate limit, chống spam và log tối thiểu; CMS CRUD nội bộ RBAC; không trả dữ liệu lead công khai. Form gửi thất bại hiển thị retry/đầu mối đã xác nhận; thành công chỉ thông báo sau lưu thật.
## 5. Quy chuẩn UI/UX và kỹ thuật
Mobile-first; phong cách xanh SataGo, hình thật phù hợp quyền, khoảng trắng, typography theo DNA-08, CTA rõ. Accessible keyboard/focus/label/contrast. Không dùng filler badge, fake rating, “đã phục vụ X trường” thiếu bằng chứng. MVP có CMS workflow draft→review→published, SEO metadata/canonical/sitemap, performance, basic analytics có consent, bảo vệ admin và dữ liệu; không hard-code bí mật. Công nghệ cụ thể đề xuất Next.js hoặc tương đương, database phù hợp, CMS headless nếu cần; đội kỹ thuật quyết sau đánh giá.
## 6. Tiêu chí nghiệm thu và backlog
P0: responsive, 12 mẫu trang, menu, tìm/filter, program CRUD và article review, lead submit → lưu → phân công; kiểm tra validation, accessibility, SEO; chính sách không công bố trước review. P1: CRM integration, FAQ theo đối tượng, báo cáo conversion; P2: đặt tour trực tuyến/tích hợp GuideGo khi backend và điều kiện đã nghiệm thu. Không đưa payment, GPS hoặc dữ liệu trẻ vào MVP website nếu chưa được duyệt riêng. Kiểm thử mobile/desktop, keyboard, empty/error/loading, link, metadata, phân quyền, không lộ lead; nghiệm thu với Product/Operations/Tech/brand. Nguồn S04, S05, S09, S12.
