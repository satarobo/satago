# DATABASE SCHEMA (nguồn thật: db/schema.ts; migration: db/migrations)

| Nhóm | Bảng |
|---|---|
| Tài khoản | users, sessions |
| Nội dung & sản phẩm | entries (slug duy nhất theo namespace), revisions, redirects, assets |
| CRM | leads (email_enc, phone_enc), consent_events, lead_activities, privacy_requests |
| Đo lường | events, search_metrics |
| SEO | keywords (duy nhất theo normalized+locale+intent) |
| Agent | agent_configs, prompt_versions, jobs, agent_runs, kb_chunks |
| Vòng phản hồi | findings, experiments, lessons |
| Nâng cấp | proposals |
| Hệ thống | settings, audit_logs |

Không có bảng dữ liệu học sinh, GPS, y tế hay thanh toán.
Đổi lược đồ: sửa db/schema.ts → `npm run db:generate` → xem SQL → `npm run db:migrate`. Không sửa migration đã chạy.
