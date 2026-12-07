# BÁO CÁO KIỂM THỬ TÍCH HỢP HỆ THỐNG (INTEGRATION TEST REPORT)

- **Dự án**: `D:\khuphothongminh-v4` (Web SPA + Serverless Vercel API + Supabase Cloud + Zalo OA / ZBS + Zalo Mini App + Google Gemini AI + Capacitor Android/iOS)
- **Kiểm toán viên**: `db-sec-auditor`
- **Phạm vi**: Các luồng tích hợp liên tầng (Frontend <-> API <-> Supabase PostgreSQL/Auth/Storage <-> Zalo OA/ZBS/Webhook <-> Gemini AI <-> Resend Email <-> pg_cron / Vercel Cron).

---

## 1. Bản đồ & Đánh giá Các Điểm Tích hợp Cốt lõi

| # | Luồng tích hợp | Thành phần liên quan | Tình trạng kiểm thử | Lỗ hổng / Đứt gãy tích hợp phát hiện |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **Supabase Auth <-> `user_profiles` <-> API Serverless** | `LoginAndRegister.tsx`, `supabaseSync.ts`, `api/staff-admin.ts`, `api/chat.ts`, `zalo-mini-app/StaffTab.tsx` | Mock-Verified (`vitest` + `verify_api_sec.ts`) | **Lệch vai trò & xác thực**: `chat.ts:126` nhận `role='staff'` còn DB/API khác chỉ nhận `admin`/`cadre` (`DBSEC-26`); Zalo Mini App `StaffTab.tsx:226` chỉ check `approval_status` mà không check `role` (`DBSEC-24`); `staff-admin.ts:538-605` tạo user Auth không rollback nếu upsert `user_profiles` lỗi (`DBSEC-15`). |
| 2 | **Supabase `pg_cron` / Vercel Cron <-> `GET /api/keepalive` <-> Zalo OA** | `20261120_enable_auto_zalo_cron.sql`, `vercel.json:5-10`, `api/keepalive.ts` | Static + Mock-Verified (`SEC-03`) | **Đứt gãy xác thực Cron**: `20261120_enable_auto_zalo_cron.sql:19-20` gọi `https://bdhkp3.vercel.app/api/keepalive?check_meetings=1` **không có `Authorization`/`x-kp3-cron-secret`** -> khi bật `CRON_SECRET`, `pg_cron` sẽ bị coi là request thường và bỏ qua ghi heartbeat! Ngược lại, hiện trên Prod `bdhkp3` chưa đặt `CRON_SECRET` nên bất kỳ ai cũng giả mạo được `x-vercel-cron: 1` (`DBSEC-13`). Hơn nữa, nhánh `zalo-15d-scheduled` (`keepalive.ts:1043-1071`) **không hề gọi gửi tin nhắn** (`DBSEC-13B`). |
| 3 | **Zalo OA Webhook <-> `api/notifications.ts` <-> Supabase Storage & `portal_settings` <-> Gemini AI** | `api/notifications.ts:68-101, 893-926, 1339-1618` | Static + Mock-Verified (`SEC-05A`) | **Fail-Open & Rủi ro XSS/SSRF/Race**: Khi thiếu `ZALO_APP_SECRET` (hiện trống trên Vercel `bdhkp3`), webhook chấp nhận mọi sự kiện giả mạo (`DBSEC-06`). Khi có secret, thiếu kiểm tra replay `timestamp` và dễ lệch `rawBody` do Express/Vercel đã parse JSON. `uploadRemoteImageToFieldReportsStorage` không chặn HTTP redirect, không kiểm tra magic bytes trước khi tải vào `field-reports` (`DBSEC-25`). Ghi nối hội thoại vào `portal_settings` bị race condition khi nhiều tin đến cùng lúc (`DBSEC-19D`). |
| 4 | **Zalo OA Articles Sync <-> `community_news` <-> `NewsDetailPage.tsx` & Mini App** | `api/notifications.ts:1206-1235, 3906-4100`, `src/page/NewsDetailPage.tsx:343`, `zalo-mini-app/NewsDetailModal.tsx:10-16` | Static Verified | **Chuỗi Stored XSS xuyên nền tảng (`DBSEC-07`)**: `parseZaloBodyToContent` ghép HTML thô từ API Zalo OA vào `community_news.content`, sau đó Web SPA hiển thị trực tiếp bằng `dangerouslySetInnerHTML` không lọc, còn Mini App lọc bằng regex dễ vượt mặt. |
| 5 | **Zalo ZBS (ZNS trả phí) & OA CS <-> `api/notifications.ts`** | `api/notifications.ts:304-350, 5624-5940` | Static Verified | **Lỗ hổng kiểm soát chi phí (`DBSEC-12`)**: `save_zbs_config` chặn non-admin nhưng `send_zbs_smart_message` và `sync_zbs_templates` cho phép bất kỳ `cadre` thường nào kích hoạt gửi tin ZBS tốn tiền thật (120đ+/tin) mà không có hạn mức ngân sách ngày (daily spend cap) hay idempotency key chống bấm đúp! |
| 6 | **Zalo Mini App <-> `bdhkp3.vercel.app/api/notifications` & Supabase trực tiếp** | `zalo-mini-app/src/supabase.ts`, `LookupTab.tsx`, `ReportTab.tsx`, `StaffTab.tsx` | Static + Mock-Verified (`SEC-05B`) | Mini App hardcode URL & `anon` JWT của `wjdgaobhipkgzveidtra` (`DBSEC-14`); gọi `mini_app_lookup_resident` ẩn danh gây lộ PII (`DBSEC-05`); `StaffTab.tsx:327` nội suy chuỗi tìm kiếm thô vào `.or(...)` gây PostgREST filter injection (`DBSEC-24`); tuyên bố ghi nhật ký kiểm toán (`StaffTab.tsx:526`) nhưng không tích hợp `audit_logs` (`DBSEC-22`). |
| 7 | **Google Gemini AI (`gemini-2.5-flash`) <-> `api/chat.ts`, `api/ocr-document.ts`, `api/notifications.ts`** | `api/chat.ts`, `api/ocr-document.ts`, `api/notifications.ts:1556, 2853, 5529` | Static + Mock-Verified (`SEC-01B,01C,02B`) | Thiếu cơ chế Circuit Breaker / Retry có kiểm soát; `api/ocr-document.ts` **không có timeout** (có thể treo tới hết giới hạn 10s–60s của Vercel Serverless) và bị bypass xác thực qua `docType` lạ (`DBSEC-04`); `api/chat.ts` cho phép khách ẩn danh tiêm prompt hệ thống qua `context` (`DBSEC-18`). |
| 8 | **Cổng Cư dân (VietQR Quỹ) <-> `portal_settings` <-> Thủ quỹ** | `HouseholdFundLookup.tsx:252`, `NeighborhoodFunds.tsx:272`, `supabaseSync.ts:93-115` | Static Verified | **Đứt gãy kiến trúc Auth/RLS (`DBSEC-16`)**: Cư dân chưa đăng nhập bấm báo chuyển khoản VietQR gọi trực tiếp `savePortalSetting("pending_fund_confirmations", ..., true)` từ trình duyệt thay vì đi qua một API server-side có rate-limit & validation -> nếu RLS `portal_settings` đúng chuẩn (chặn `anon` ghi), tính năng này **hỏng âm thầm**; nếu RLS cho `anon` ghi, đây là lỗ hổng ghi đè cấu hình P0! |
| 9 | **Mobile Native (Capacitor Android/iOS) <-> API Production** | `src/utils/nativeRuntime.ts:5,24`, `api/_cors.ts:13-14`, `public/privacy-policy.html` | Static Verified | `nativeRuntime.ts` định tuyến mọi `/api/*` về `https://bdhkp3.vercel.app`. `api/_cors.ts` đã cho phép `capacitor://localhost` và `https://localhost`, nhưng Production `bdhkp3` hiện chưa deploy bản mới (`api/health` trả 404, `vercel.json` cũ trả `ACAO: *`). |
| 10 | **Resend Email API <-> `api/notifications.ts`** | `api/notifications.ts:1174-1204` | Static Verified | Thiếu timeout `fetch` tới `https://api.resend.com/emails`; `resendApiKey` lưu plaintext trong `portal_settings` (`zalo_oa_config_v1`); mặc định `from: onboarding@resend.dev` (domain sandbox của Resend không gửi được tới email ngoài tài khoản đăng ký Resend!). |

---

## 2. Đánh giá Chi tiết Độ tin cậy Tích hợp (Resilience, Idempotency & Error Handling)

1. **Idempotency (Tính lũy đẳng)**:
   - `api/keepalive.ts` & `api/notifications.ts` có cơ chế `dedupeKey` cho nhắc họp 60 phút và nhắc báo cáo định kỳ, **nhưng lưu trong mảng JSONB 250 phần tử của `portal_settings`** (`notification_dispatch_logs_v1`). Khi mảng vượt 250 log hoặc hai tiến trình chạy song song (race condition), `dedupeKey` cũ bị cắt bỏ hoặc ghi đè -> mất tính idempotent, gửi lặp tin nhắn Zalo.
   - `POST /api/notifications` (`mini_app_submit_report`, `public_submit_hostel_checkin`, `send_broadcast`, `send_zbs_smart_message`) **không hỗ trợ header `Idempotency-Key`** -> người dùng bấm đúp khi mạng chập chờn sẽ tạo phản ánh trùng hoặc gửi lặp tin nhắn trả phí.
2. **Timeout & Retry**:
   - Chỉ `api/keepalive.ts` (`fetchWithDeadline`, tổng budget `8.5s`) và `api/chat.ts` (Gemini `20s`) có kiểm soát timeout.
   - Toàn bộ lệnh `fetch` tới Supabase Auth/PostgREST, Zalo OA/ZBS API, Resend API trong `api/notifications.ts`, `api/staff-admin.ts`, `api/upload-storage.ts`, `api/ocr-document.ts` đều **không có `AbortController` timeout** (`DBSEC-25`).
   - Cơ chế tự làm mới Zalo Access Token khi gặp mã lỗi `-216 / -220` đã có ở `keepalive.ts` và `notifications.ts`, nhưng nếu hai request đồng thời làm mới cùng một `refresh_token` của Zalo (refresh token xoay vòng dùng 1 lần), request thứ hai có thể làm hỏng `refreshToken` trong `portal_settings` do không có khóa đồng bộ (distributed lock)!
3. **Độ lệch môi trường Staging vs Production**:
   - Đang tồn tại **2 dự án Vercel cho cùng 1 kho Git**: `bdhkp3` (đang hoạt động ở `09e6254`, thiếu `CRON_SECRET`, `APP_URL`, `ZALO_APP_SECRET`, nhưng có `SUPABASE_SERVICE_ROLE_KEY` bị cảnh báo `readable-secret`) và `khuphothongminh` (cũ ở `a9a93b4`, không có `SUPABASE_SERVICE_ROLE_KEY`, bật SSO protection). Điều này làm rối luồng tích hợp webhook và tên miền trong tài liệu/mã nguồn.

---

## 3. Khuyến nghị Tích hợp

1. **[AUTO-FIX SAFE]** Tạo lớp helper dùng chung `api/_shared.ts` chứa `fetchWithTimeout`, `verifyApprovedCaller` (chuẩn hóa role `admin|cadre` + Fail-Closed), và `checkRateLimit`; áp dụng thống nhất cho tất cả 7 endpoint.
2. **[AUTO-FIX SAFE]** Chuyển luồng báo chuyển khoản VietQR (`HouseholdFundLookup.tsx`) sang một endpoint backend riêng có rate-limit & validation thay vì gọi `savePortalSetting` từ trình duyệt ẩn danh.
3. **[REQUIRES APPROVAL]** Chuyển lưu trữ `dedupe_key` gửi tin Zalo sang bảng `public.zalo_notification_logs` với `UNIQUE INDEX` trên `dedupe_key` để đảm bảo chống gửi trùng nguyên tử ở cấp PostgreSQL (kể cả khi nhiều Serverless Function chạy đồng thời); thiết lập khóa làm mới token Zalo OA an toàn và đồng bộ `CRON_SECRET` giữa Vercel `bdhkp3` và Supabase `pg_cron` (qua Vault).
