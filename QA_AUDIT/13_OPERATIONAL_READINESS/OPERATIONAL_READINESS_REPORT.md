# BÁO CÁO ĐÁNH GIÁ MỨC ĐỘ SẴN SÀNG VẬN HÀNH (OPERATIONAL READINESS REPORT)

- **Dự án:** Hệ thống Quản lý Thông minh & Cổng Cư dân số Khu phố 3, Phường An Phú (`khuphothongminh-v4`)
- **Phạm vi kiểm toán (Module 11):** Giám sát (Monitoring), Ghi nhật ký (Logging), Cảnh báo (Alerting), Theo dõi lỗi (Error Tracking), Giám sát Uptime, Quy trình Ứng phó Sự cố (Incident Response Runbooks), Kế hoạch Rollback, Tài liệu Quản trị/Người dùng, Vòng đời Tài khoản và Quản lý Phiên bản
- **Ngày kiểm toán:** 07/12/2026 (UTC+7)
- **Đánh giá Sẵn sàng Vận hành:** 🔴 **CHƯA ĐẠT TIÊU CHUẨN VẬN HÀNH CHÍNH THỨC (NOT OPS-READY — ĐIỂM: 32/100)**

---

## 1. Bảng Điểm Sẵn sàng Vận hành (Operational Readiness Scorecard)

| Hạng mục Vận hành | Mức đạt | Hiện trạng thực tế (Bằng chứng mã nguồn & hạ tầng) | Mức độ Rủi ro |
|---|---:|---|---|
| **1. Error Tracking & APM** | **10/100** | Không tích hợp Sentry / Datadog / LogRocket / OpenTelemetry. `AppErrorBoundary` (`src/App.tsx:197-199`) chỉ ghi `console.error` trên trình duyệt người dùng — quản trị viên **mù hoàn toàn** khi cư dân/cán bộ gặp crash UI | P1 (`DEVOPS-P1-06`) |
| **2. Structured Logging & Audit Trail** | **30/100** | Server (`server.ts:116`, `api/*.ts`) dùng `console.warn`/`console.error` tự do, không có JSON structured logs, không có `requestId`/correlation ID. Bảng `notification_dispatch_logs_v1` cắt gọn 250 bản ghi trong JSON `portal_settings` (`api/keepalive.ts:614`) — dễ mất dấu vết lịch sử | P2 |
| **3. Uptime Monitoring & Alerting** | **20/100** | Không có dịch vụ giám sát uptime độc lập (UptimeRobot, BetterStack, Pingdom) hay cảnh báo tự động (Email/Zalo/Telegram/PagerDuty) khi Production sập hoặc API trả 5xx. `supabase-keepalive.yml` chỉ gửi thông báo mặc định của GitHub Actions nếu fail; nhánh backup còn đặt `continue-on-error: true` (`supabase-keepalive.yml:25`) | P1 (`DEVOPS-P1-06`) |
| **4. Scheduled Jobs & Heartbeat Reliability** | **25/100** | Cơ chế `isScheduledProbe` tại `api/keepalive.ts:867-885` từ chối mọi request không có secret từ `supabase-keepalive.yml:20` và `pg_cron` (`20261120_enable_auto_zalo_cron.sql:19`) khi `hasServiceRole: true` → `system_heartbeat` chỉ được ghi 1 lần/ngày qua Vercel Cron | P1 (`DEVOPS-P1-03`) |
| **5. WAF / Rate Limiting & Edge Defense** | **25/100** | Vercel Firewall chưa cấu hình (`configured: false`). Rate limit của `api/chat.ts` chỉ lưu trong RAM của từng serverless instance (vô hiệu khi scale đa instance hoặc cold start) | P1 (`DEVOPS-P1-06`) |
| **6. Incident Response & Rollback Runbook** | **20/100** | Không có `RUNBOOK.md`, không có bảng phân cấp sự cố Sev1–Sev4, không có kịch bản ứng phó sự cố lộ lọt dữ liệu cá nhân trong **72 giờ theo Nghị định 13/2023/NĐ-CP** (trong khi đang quản lý 11.229+ nhân khẩu & phân hệ mật ANTT!). Kế hoạch rollback (`QA_AUDIT/10_RELEASE_READINESS.md:45-48`) ghi sai Deployment ID cũ và thiếu rollback DB | P2 (`DEVOPS-P2-04`) |
| **7. Tài liệu Quản trị & Người dùng** | **45/100** | Có `ADMIN_GUIDE.md` (30 dòng) và `USER_GUIDE.md` (22 dòng), nhưng quá sơ lược, thiếu hướng dẫn ứng dụng Android/iOS, thiếu đường dẫn `/privacy`, thiếu quy trình thu hồi tài khoản khi cán bộ chuyển công tác. Đặc biệt `PlanArchitecture.tsx:2088-2108` **hiển thị thông tin sai sự thật** về sao lưu 30 ngày / Cold Storage 5 năm / MFA | P1 / P2 |
| **8. Quản lý Vòng đời Tài khoản (IAM Lifecycle)** | **55/100** | Có luồng đăng ký chờ duyệt (`pending`), phê duyệt (`approve`), từ chối (`reject`), thu hồi (`revoke`) trong `api/staff-admin.ts` và `SettingsAndPermissions.tsx`. Tuy nhiên thiếu MFA (2FA) cho tài khoản Admin/Bí thư, thiếu quy trình rà soát quyền định kỳ (quarterly access review) và thiếu ghi nhận khóa tài khoản tự động sau nhiều lần đăng nhập sai | P2 |
| **9. Quản lý Phiên bản & Phát hành (Release Mgmt)** | **30/100** | Lệch phiên bản nghiêm trọng: `package.json` (`1.0.0`) ≠ Git tag (`v4.0.1`) ≠ Android/iOS (`4.0.2` / build `11`) ≠ Android CI Release (`android-v1.1.1` / `versionCode: 3`). Không có `CHANGELOG.md` chuẩn hóa | P2 (`DEVOPS-P2-02`) |
| **10. Backup & Disaster Recovery** | **0/100** | Supabase Free Tier không có backup tự động / PITR; không có script/CI backup ngoài; không có RPO/RTO; không có diễn tập khôi phục (xem chi tiết tại `BACKUP_RESTORE_REPORT.md`) | P0 (`DEVOPS-P0-05`) |

---

## 2. Phân tích Chi tiết Các Hạng mục Vận hành

### 2.1. Giám sát, Ghi nhận Lỗi & Cảnh báo (Observability)

- **Frontend (`src/App.tsx:187-205`):** Lớp `AppErrorBoundary` bắt được lỗi render React và hiển thị màn hình fallback để tránh trắng trang, nhưng `componentDidCatch` chỉ gọi `console.error(...)` cục bộ — không đẩy telemetry về máy chủ hay dịch vụ theo dõi lỗi.
- **Backend (`server.ts:19-25,108-118`, `api/*.ts`):**
  - `server.ts:23-25` bắt `uncaughtException` và **chỉ `console.error` mà không thoát tiến trình an toàn** (trong Node.js dài hạn / Docker, tiếp tục chạy sau `uncaughtException` có thể làm hỏng trạng thái bộ nhớ).
  - Trên Vercel Serverless, `api/health.ts` đã được viết cục bộ (untracked) nhưng **chưa có trên Production (`https://bdhkp3.vercel.app/api/health` trả `404`)**, khiến các công cụ giám sát uptime không có endpoint nhẹ không chạm DB để kiểm tra sống/chết.
  - Đã ghi nhận lỗi thực tế trên Production qua Vercel MCP: `/api/chat` trả HTTP 400 (`Gemini API error: fe [Error]: Invalid JSON` tại `api/chat.ts:46:73` vào `2026-12-07T04:38:45Z`), nhưng đội vận hành hoàn toàn không nhận được cảnh báo chủ động.

### 2.2. Kiểm toán Tài liệu Vận hành (`ADMIN_GUIDE.md`, `USER_GUIDE.md`, `DEPLOYMENT_REPORT.md`, `README.md`)

| Tài liệu | Kiểm chứng tính chính xác & đầy đủ | Sai lệch / Thiếu sót phát hiện |
|---|---|---|
| `ADMIN_GUIDE.md` (30 dòng) | Có hướng dẫn đăng nhập, duyệt cán bộ, ghép Zalo OA, lưu ý bảo mật khóa | Thiếu hướng dẫn ứng dụng Android/iOS v4.0.2; thiếu hướng dẫn phân hệ mật ANTT (NĐ 13/2023); thiếu quy trình thu hồi tài khoản khi cán bộ nghỉ/chuyển công tác; thiếu quy trình xử lý sự cố (Zalo token hết hạn, Gemini quota hết, Supabase chậm); thiếu mục lục kiểm tra `system_heartbeat` |
| `USER_GUIDE.md` (22 dòng) | Có URL web, Zalo Mini App, Zalo OA, hướng dẫn 1022 & tra cứu cư trú | Thiếu link tải ứng dụng Android/iOS; thiếu liên kết Chính sách Quyền riêng tư (`/privacy`) và hướng dẫn cư dân thực hiện quyền yêu cầu chỉnh sửa/xóa dữ liệu cá nhân theo NĐ 13/2023/NĐ-CP |
| `DEPLOYMENT_REPORT.md` (34 dòng) | Ghi nhận thông số deploy cũ | **Lỗi thời nghiêm trọng:** ghi Deployment ID `dpl_61tPscuLgEv6JJNncg4d7WX33bQa` (commit `cb6cd8e`), không phản ánh bản hiện hành `dpl_AjAwdHNFyBbD2uMfRxfCS8Ex9Et2` (`09e6254`), và không hề đề cập đến 2 dự án Vercel khác (`khuphothongminh` & `khuphothongminh-six`) |
| `README.md` (155 dòng) | Mô tả kiến trúc, công cụ, bảo mật | Tuyên bố sai tại dòng `136` (*"Gitleaks scan tự động trước commit"* — thực tế không có git hook), dòng `52` (*`pytest scripts/tests/`* — thư mục `scripts/tests/` không tồn tại), dòng `105` (*`docs/ROADMAP.md`* — không tồn tại), và lệnh deploy dòng `150` cho phép đẩy thẳng prod không kiểm thử |
| `src/components/PlanArchitecture.tsx:2076-2108` | Tab "Bảo mật & Sao lưu" hiển thị trong ứng dụng | **Sai lệch tuân thủ nghiêm trọng:** khẳng định hệ thống có *"hỗ trợ MFA"*, *"JWT 24 giờ"*, *"tự động Snapshot 02:00 sáng lưu giữ 30 phiên bản"*, *"Sao lưu hàng tuần Cold Storage ngoại tuyến, lưu trữ 5 năm"* — trái ngược hoàn toàn thực tế chạy Supabase Free Tier |

### 2.3. Quy trình Ứng phó Sự cố & Tuân thủ Pháp lý (Incident Response & NĐ 13/2023/NĐ-CP)

Do hệ thống lưu trữ dữ liệu cá nhân nhạy cảm của công dân Việt Nam (CCCD 12 số, ngày sinh, thường trú/tạm trú, số điện thoại, dữ liệu Đảng viên, và phân hệ quản lý đối tượng đặc thù ANTT):
- **Tình huống sự cố thực tế ĐANG DIỄN RA:** 15 ảnh chụp màn hình chứa dữ liệu cư dân/nhà trọ trong `public/` đang công khai `HTTP 200` trên Internet (`bdhkp3.vercel.app` và `khuphothongminh.vercel.app`), đồng thời `SUPABASE_SERVICE_ROLE_KEY` và PAT từng bị commit ở `8562f55`.
- **Thiếu Runbook Ứng phó Sự cố:** Chưa có tài liệu quy định:
  1. Ai là Incident Commander (ví dụ Bí thư Chi bộ / Quản trị kỹ thuật) và kênh liên lạc khẩn cấp.
  2. Quy trình cô lập sự cố trong < 15 phút (tắt public access, thu hồi & xoay toàn bộ keys, rollback deploy).
  3. Quy trình đánh giá phạm vi lộ lọt dữ liệu cá nhân và lập hồ sơ thông báo cơ quan chức năng trong vòng **72 giờ** theo Điều 23 Nghị định 13/2023/NĐ-CP (khi xảy ra vi phạm bảo vệ dữ liệu cá nhân).

---

## 3. Lộ trình Đạt Chuẩn Vận hành (Operational Readiness Roadmap)

1. **Khẩn cấp (Trong 24–48 giờ — REQUIRES APPROVAL):**
   - Xoay toàn bộ khóa đã lộ trong lịch sử Git (`SUPABASE_SERVICE_ROLE_KEY`, Supabase PAT, Vercel PATs), chuyển `SUPABASE_SERVICE_ROLE_KEY` thành `sensitive` chỉ cho `production`.
   - Gỡ bỏ 15 ảnh PII khỏi Production và ngừng phục vụ tên miền cũ `khuphothongminh.vercel.app`.
   - Nâng cấp sao lưu CSDL (xem `BACKUP_RESTORE_REPORT.md`).
2. **Ngắn hạn (Tuần 1 — AUTO-FIX SAFE + REQUIRES APPROVAL):**
   - Deploy `api/health.ts` và thiết lập giám sát Uptime miễn phí/chuyên dụng (BetterStack/UptimeRobot) kiểm tra `/api/health` và `/api/keepalive` mỗi 5 phút, gửi cảnh báo tức thì qua Email + Zalo OA/Telegram cho Quản trị viên khi 2 chu kỳ liên tiếp lỗi.
   - Tích hợp Sentry (gói Free/Developer đủ dùng cho quy mô 1 khu phố) vào `AppErrorBoundary` và tất cả API routes (`api/*.ts`) với cấu hình **scrub PII** (tuyệt đối không gửi CCCD/SĐT/tên cư dân lên Sentry!).
   - Sửa lỗi auth cron (`CRON_SECRET`) và bật Vercel Firewall rate-limiting trên `/api/chat`, `/api/staff-admin`, `/api/ocr-document`.
   - Biên soạn `RUNBOOK.md` (ứng phó sự cố, xoay khóa, rollback Web + DB, ứng phó vi phạm dữ liệu NĐ 13/2023) và cập nhật trung thực `PlanArchitecture.tsx`, `ADMIN_GUIDE.md`, `USER_GUIDE.md`, `CHANGELOG.md`.
3. **Trung hạn (Tháng 1):**
   - Bật MFA (TOTP) bắt buộc cho tài khoản Admin/Bí thư; thiết lập lịch rà soát danh sách cán bộ hoạt động mỗi quý; đồng nhất phiên bản semantic versioning (`v4.0.2`) xuyên suốt `package.json`, Git tags, Android và iOS.
