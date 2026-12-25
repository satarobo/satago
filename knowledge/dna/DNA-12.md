# DNA-12 — GuideGo Technology DNA
## 1. Nguồn chuẩn và phạm vi
GuideGo là nền tảng công nghệ phục vụ hoạt động SataGo, hỗ trợ điều hành đoàn, hướng dẫn viên, khách hàng, kết nối nhà trường/phụ huynh, quản lý an toàn. V4 — GuideGo Feature Spec v3.4 là nguồn kỹ thuật mới nhất quan sát được; các V1–V3 được lưu làm lịch sử. GuideGo Kids là phân hệ dành cho tour học sinh; các tính năng GPS/IoT, AI ảnh, geofence, SOS đều đang ở mức đặc tả cho đến khi có nghiệm thu. Không kinh doanh Media.
## 2. Phân hệ và cách xử lý roadmap cũ
| Module nguồn V4 | Quyết định DNA V1.0 |
|---|---|
| M1 Điều hành, M2 HDV, M_ROLE | P0 lõi: tạo tour/lịch, phân công, danh sách được phép, check-in/out, co-guide và supervisor |
| M3 Khách, M4 Kết nối, M12 Thông báo | P0 phần thiết yếu: lịch, thông báo, nhắc nhở, kênh liên lạc; booking/payment cần kiểm duyệt |
| M7 Safety, M_IOT, GuideGo Kids | Safety tối thiểu P0 đối với tour học sinh: điểm danh, phân công, liên lạc và fallback; GPS, geofence, SOS IoT chỉ pilot sau review pháp lý/an toàn |
| M11 Admin | RBAC, nhật ký, quản lý dữ liệu P0; dashboard nâng cao sau |
| M5 Affiliate, M8 điểm HDV, M9 shop, M10 Loyalty | P2 cho tour người lớn khi đã xác nhận thương mại, điều khoản và ưu tiên an toàn; không nhắm dữ liệu trẻ |
| M6 Nội dung/review, livestream cũ | Không xây mảng Media. Review/album hoạt động có quyền khi cần, liên kết hoặc phối hợp SataMediaAI theo nhiệm vụ; livestream sản xuất không thuộc lõi sản phẩm |
| M_HDV_PRO, Tour Operator, Customer Pro | Chọn các tính năng nghiệp vụ tour phù hợp; đánh giá dựa trên hiệu quả và nguồn lực |
| M_SENIOR / Family & Senior Care | Tạm hoãn ngoài phạm vi SataGo học đường; không mặc định mở sản phẩm subscription theo dõi gia đình |
## 3. Persona và quyền
Admin điều hành theo đoàn và quyền; HDV quản lý đoàn được giao; giáo viên co-guide chỉ nhóm/lớp được phân; phụ huynh xem thông tin được phép của con/đoàn, không thấy dữ liệu cá nhân khác; du khách xem tour/cá nhân mình; người hỗ trợ kỹ thuật có quyền tối thiểu có thời hạn. Phân quyền server-side, không chỉ ẩn nút UI. Học sinh không là đối tượng quảng cáo hoặc commerce.
## 4. MVP Safety và kiến trúc
Kiến trúc đề xuất từ hồ sơ: React Native/Expo, Node.js/TypeScript, PostgreSQL, thông báo push, realtime và offline-first; đội Tech kiểm tra stack hiện hành. MVP monolith có auth/RBAC, tour/itinerary, attendance event, contacts, notifications, incident log, audit log. Data minimization, mã hóa, backup và kiểm tra khôi phục, giới hạn quyền, log không ghi dữ liệu nhạy cảm không cần thiết. GPS/AI ảnh là dịch vụ tách biệt ở giai đoạn pilot; dữ liệu vị trí chỉ trong phạm vi đồng ý và đúng mục đích. Không hứa độ chính xác/thời gian phản hồi khi chưa thử nghiệm.
## 5. Acceptance criteria
| Tính năng | Nghiệm thu tối thiểu |
|---|---|
| Điều hành | Tạo/sửa lịch theo quyền, phân vai; thay đổi có lịch sử và thông báo đúng đoàn |
| Điểm danh | Check-in/out từng nhóm, danh sách thiếu rõ, xác nhận trước di chuyển, đồng bộ/đối chiếu offline |
| Kết nối | Người dùng chỉ xem đoàn được phân; kênh thông báo/nhắc nhở và phương án dự phòng |
| Safety | Bất thường được ghi nhận, người phụ trách xác minh trực tiếp; mất sóng/thiết bị không tự hiện “an toàn” |
| Quyền riêng tư | Consent theo tính năng, từ chối không làm mất quyền tham gia tour cơ bản, truy cập và xóa/quản lý theo quy trình đã thẩm định |
| IoT/AI photo pilot | Thử nghiệm pin/sóng/false alarm/sai nhận diện với dữ liệu kiểm thử phù hợp; duyệt thủ công ảnh nhạy cảm, tắt tính năng khi lỗi |
## 6. Lộ trình và rủi ro
G0: rà soát use-case, pháp lý, khảo sát HDV/GV, mô hình dữ liệu, SOP fallback. G1: MVP nghiệp vụ và an toàn cơ bản, pilot đoàn nhỏ. G2: thử nghiệm GPS/SOS, consent, thông báo, parent/co-guide nâng cao theo go/no-go. G3: booking/payment/commerce cho đối tượng phù hợp, retention và analytics; AI ảnh chỉ khi có đánh giá quyền riêng tư và accuracy. G4: nhân rộng sau kiểm thử tải, bảo mật và hỗ trợ. Các mốc nguồn 2026 không xem là hoàn thành; thiết lập lịch mới sau xác định tình trạng thực tế.
Rủi ro P0: dữ liệu trẻ, mất tín hiệu, điểm danh sai, phân quyền sai, app crash, trách nhiệm không rõ. Kiểm thử bằng dữ liệu synthetic, kiểm soát phát hành, rollback, đào tạo HDV, nhật ký. Không dùng GuideGo thay thế kiểm soát người thật. Nguồn S07–S13, S17–S20; V4 được ưu tiên, mâu thuẫn roadmap với GuideGo Kids được giải quyết bằng ưu tiên safety tối thiểu trước mở rộng.
