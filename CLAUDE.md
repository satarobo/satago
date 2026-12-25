# SATAGO WEBSITE_APP

Đọc theo thứ tự khi mở phiên: PROGRESS.md → TASKS.md → ARCHITECTURE.md → PROJECT_DNA.md.

## Luật
- Không đọc/in `.env*`, `.data/`. Không bịa khoá, số liệu, giá, thành tích.
- Không push, deploy, chi tiền khi chưa được duyệt. Không ghi vào ../OUTPUT.
- Không chạy song song tsc / next build / next dev / vitest (máy 16 GB).
- Mọi hàm ghi trong lib/ phải kiểm quyền; ngưỡng đặt ở config/.
- Thư viện mới: quét bằng skill quet-ma-doc, `npm install --ignore-scripts`.

## Lệnh
`npm run setup` · `npm run typecheck` · `npm test` · `npm run build && npm start` · `npm run worker`
