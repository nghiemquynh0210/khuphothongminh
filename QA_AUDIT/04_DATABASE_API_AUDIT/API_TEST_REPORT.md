# BÁO CÁO KIỂM THỬ API & BACKEND ENDPOINTS (API TEST REPORT)

- **Dự án**: `D:\khuphothongminh-v4` (`server.ts` + `api/*.ts` + `bruno/`)
- **Phạm vi**: Toàn bộ 7 API endpoints + tiện ích `_cors.ts` + Express server `server.ts` + bộ sưu tập `bruno/`
- **Kiểm toán viên**: `db-sec-auditor`
- **Phương pháp thực thi (4-Layer Coverage)**:
  - **Lớp 1**: Đọc 100% mã nguồn `api/_cors.ts`, `api/health.ts`, `api/chat.ts`, `api/ocr-document.ts`, `api/upload-storage.ts`, `api/staff-admin.ts`, `api/keepalive.ts`, `api/notifications.ts` (5.963 dòng), `server.ts`, `vercel.json`, `bruno/`.
  - **Lớp 2**: Chạy toàn bộ test đơn vị sẵn có (`npx vitest run`: **30 files / 143 tests PASS**; `npm run test`: **16/16 PASS**) + chạy bộ test xác minh API cục bộ giả lập (`verify_api_sec.ts`: **13 kịch bản thực thi thật trên handler cục bộ**, không đụng chạm Production).
  - **Lớp 3**: Gửi yêu cầu HTTP GET đọc-chỉ kiểm tra live headers/status trên `https://bdhkp3.vercel.app` (active prod) và `https://khuphothongminh.vercel.app` (stale prod) + đối chiếu Vercel MCP runtime error logs từ Coordinator.
  - **Lớp 4**: Các endpoint cần JWT thật hoặc ghi DB thật trên Production không chạy mutating test để đảm bảo an toàn Production (ghi nhận rõ trạng thái `MOCK-VERIFIED` vs `PROD-BLOCKED`).

---

## 1. Danh mục Toàn bộ API Endpoints & Trạng thái Kiểm soát Bảo mật

| Endpoint | Methods | Xác thực (AuthN) | Phân quyền (AuthZ) | Input Validation | Rate Limiting | Timeout / Error Handling | Đánh giá |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `GET/HEAD /api/health` (`api/health.ts`) | GET, HEAD, OPTIONS | Public | Public | Method check (405) | Không | Không rò rỉ stack | **PASS cục bộ** (nhưng **404 trên Prod `bdhkp3`** vì chưa deploy!) |
| `POST /api/chat` (`api/chat.ts`) | POST, OPTIONS | `cudan`: **Public**; `staff/canbo`: Bearer JWT | `admin`, `cadre`, **`staff`** (lệch với DB!) | Kiểm tra JSON, <=40 msg, 4000 chars; **nhưng `context` không chống Prompt Injection!** | In-memory Map 25/phút (**vô hiệu trên Serverless + spoof `x-real-ip`**) | Timeout Gemini 20s; **thiếu timeout `fetch` xác thực Supabase** | **FAIL (P1: DBSEC-18, P2: DBSEC-26)** |
| `POST /api/ocr-document` (`api/ocr-document.ts`) | POST, OPTIONS | **LỖ HỔNG BYPASS & FAIL-OPEN** | `admin`, `cadre` (nhưng bị vượt mặt qua `docType` lạ!) | Giới hạn 6MB base64, whitelist 5 MIME | In-memory Map 25/phút (spoofable) | **KHÔNG có timeout Gemini**; lỗi trả **HTTP 200** (`vision_error`) | **FAIL (P0: DBSEC-04, P2: DBSEC-25,29)** |
| `POST /api/upload-storage` (`api/upload-storage.ts`) | POST, OPTIONS | `field-reports`: **Public**; 3 bucket khác: Bearer JWT (**Fail-Open** nếu thiếu env) | `admin`, `cadre` | Magic bytes + path sanitize; **chấp nhận mọi file ZIP (`PK\x03`) làm Office** | In-memory Map 45/phút (spoofable) | Thiếu `fetch` timeout; lỗi upload trả **HTTP 200** (`upload_failed`) | **FAIL (P0: DBSEC-09, P2: DBSEC-29)** |
| `GET/POST/PATCH /api/staff-admin` (`api/staff-admin.ts`) | GET, POST, PATCH, OPTIONS | `POST register`: Public; `verify_cadre_resident`, `GET`, `PATCH`: Bearer JWT | `PATCH approve/reject/revoke/update_role`: `admin`; **`GET` cho `cadre` đọc toàn bộ CCCD & ghi DB!** | **`POST register` chỉ check mật khẩu >=6 ký tự**; lộ enum status 409 | In-memory Map 10/phút (chỉ cho POST) | Thiếu `fetch` timeout; lỗi giữa chừng tạo orphan auth user | **FAIL (P0: DBSEC-03, P1: DBSEC-12,15)** |
| `GET/HEAD /api/keepalive` (`api/keepalive.ts`) | GET, HEAD, OPTIONS | Public + `x-vercel-cron` / `CRON_SECRET` / Staff JWT | **Public GET vẫn kích hoạt gửi Zalo** & **`x-vercel-cron` giả mạo được khi thiếu `CRON_SECRET`** | Method check | In-memory throttle 60s/5m (vô hiệu trên cold start) | Budget 8.5s với `AbortController` tốt; lộ `hasServiceRole`, `meetingsSent` | **FAIL (P1: DBSEC-13)** |
| `GET/POST /api/notifications` (`api/notifications.ts` — 29 actions + Webhook) | GET, POST, OPTIONS | 3 action Public + Webhook (**Fail-Open**); 26 action Bearer JWT/Cron/ServiceRole | Chỉ 3/26 action check `isAdmin`; **23 action nhạy cảm (ZBS trả phí, broadcast, đổi Zalo Bí thư) mở cho mọi `cadre`!** | `mini_app_lookup` chặn filter injection nhưng **lộ PII theo `HK-xxx`**; `hostel_checkin` & `mini_app_report` thiếu max length | In-memory Map 10–12/phút cho 3 action public | Thiếu `fetch` timeout; `uploadRemoteImage` tải hết RAM trước khi check 8MB & follow redirect | **FAIL (P0: DBSEC-05,06, P1: DBSEC-12, P2: DBSEC-25,27,28)** |

---

## 2. Kết quả Thực thi Kiểm thử Thực tế (Executed Test Evidence)

### 2.1. Kết quả Bộ test Tự động Có sẵn
1. **`npx vitest run`**: **30/30 test files PASS — 143/143 tests PASS** (thời gian `4.47s`). Bao gồm:
   - `staffAdmin.test.ts` (4 tests PASS)
   - `keepalive.test.ts` (4 tests PASS)
   - `auditSecurityAndFixes.test.ts` (6 tests PASS)
   - `zaloAndStaffLink.test.ts`, `citizenBroadcast.test.ts`, `supabaseSync.test.ts`, `auditAndSync.test.ts`, và 23 file kiểm thử nghiệp vụ/route khác.
2. **`npm run test` (`tsx scripts/run-tests.ts`)**: **16/16 test cases PASS** (0 FAIL).

### 2.2. Kết quả Thực thi Kiểm thử Bảo mật & Hợp đồng API Cục bộ (`verify_api_sec.ts` — 13 kịch bản)

| Case ID | Endpoint & Kịch bản kiểm thử | HTTP Status | Kết quả thực tế ghi nhận | Kết luận |
| :--- | :--- | :---: | :--- | :---: |
| `API-01` | `GET /api/health` với `Origin: https://bdhkp3.vercel.app` | `200` | `ok=true`, `Access-Control-Allow-Origin: https://bdhkp3.vercel.app` | **PASS** |
| `API-02` | `GET /api/health` với `Origin: https://khuphothongminh.vercel.app` | **`403`** | `ok=false`, `"Origin không được phép truy cập API này."` | **FAIL (`DBSEC-17`)** — Thiếu domain trong `api/_cors.ts:1-15` |
| `API-03` | `POST /api/health` (Method không hợp lệ) | `405` | `Method not allowed` | **PASS** |
| `SEC-01A` | `POST /api/ocr-document` (`docType: land_certificate`, không token) | `401` | `reason=unauthorized` | **PASS** |
| `SEC-01B` | `POST /api/ocr-document` (`docType: custom_unlisted_type`, **không token**) | **`200`** | `reason=no_api_key` — **Vượt qua hoàn toàn cửa xác thực, đi thẳng vào nhánh OCR Sổ đỏ!** | **FAIL P0 (`DBSEC-04`)** |
| `SEC-01C` | `POST /api/ocr-document` (thiếu `SUPABASE_SERVICE_ROLE_KEY`, gửi `Bearer fake-token`) | **`200`** | `reason=no_api_key` — **Fail-Open xác thực!** | **FAIL P0 (`DBSEC-04`)** |
| `SEC-02A` | `POST /api/chat` (`mode: staff`, không token) | `401` | `ok=false` | **PASS** |
| `SEC-02B` | `POST /api/chat` (`mode: cudan`, không token, truyền `context.fundBalanceText`) | **`200`** | `containsInjected=true` — **Phản hồi/system prompt phản chiếu nguyên chuỗi client kiểm soát** | **FAIL P1 (`DBSEC-18`)** |
| `SEC-03` | `GET /api/keepalive` giả mạo header `x-vercel-cron: 1` khi thiếu `CRON_SECRET` | **`200`** | `trigger=vercel-cron`, `hasServiceRole=false` — **Vượt qua bộ lọc throttle!** | **FAIL P1 (`DBSEC-13`)** |
| `SEC-04` | `POST /api/staff-admin` (`action: register`, không token, mật khẩu `"123456"`, gửi CCCD) | **`201`** | `ok=true`, `hasUnmaskedCccd=true`, `hasAddress=true` — **Chấp nhận mật khẩu 6 ký tự VÀ trả thẳng CCCD không che + địa chỉ nhà!** | **FAIL P0 (`DBSEC-03` & `DBSEC-15`)** |
| `SEC-05A` | `POST /api/notifications` giả mạo Zalo Webhook (không `X-ZEvent-Signature`, thiếu `appSecret`) | **`200`** | `ok=true`, `received=true` — **Fail-Open Webhook!** | **FAIL P0 (`DBSEC-06`)** |
| `SEC-05B` | `POST /api/notifications` (`action: mini_app_lookup_resident`, không token, `query: HK-301`) | **`200`** | Trả về `name=TRAN VAN M***`, `cccd=079*****1234`, `mgmt=Quản lý đặc biệt` | **FAIL P0 (`DBSEC-05`)** |
| `SEC-06` | `POST /api/upload-storage` (không token, `bucket: field-reports`, `folder: arbitrary-dir`) | **`200`** | `ok=true`, `path=arbitrary-dir/...-test.png` — Upload công khai bằng `serviceRoleKey` | **FAIL P0 (`DBSEC-09`)** |

*Tỷ lệ đạt của 13 kịch bản kiểm thử hợp đồng & bảo mật API thực thi*: **3 PASS / 10 FAIL** (tỷ lệ lỗi phát hiện thực tế: **76,9%**).

### 2.3. Kiểm tra Live Read-Only Production (07/12/2026) & Vercel Runtime Errors
1. `GET https://bdhkp3.vercel.app/api/health` -> **HTTP 404 Not Found** (`api/health.ts` mới chỉ tồn tại cục bộ chưa commit/deploy).
2. `GET https://bdhkp3.vercel.app/privacy` -> **HTTP 200**, nhưng **trả về `Access-Control-Allow-Origin: *` và THIẾU HOÀN TOÀN `Content-Security-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`** — chứng minh bản hardening trong `vercel.json` & `api/_cors.ts` cục bộ chưa lên Production `bdhkp3` (đang ở commit `09e6254`).
3. `GET https://khuphothongminh.vercel.app/api/health` -> **HTTP 200** (project legacy stale `a9a93b4`), trả `Access-Control-Allow-Origin: *`, thiếu `X-Frame-Options`, `X-Content-Type-Options`, `CSP`.
4. **Vercel Runtime Error Log trên `bdhkp3` (7 ngày gần nhất — từ Coordinator Board #9)**:
   - Route `/api/chat`: `Gemini API error: fe [Error]: Invalid JSON` (HTTP 400) tại `api/chat.ts:46:73` trên deployment `dpl_AjAwdHNFyBbD2uMfRxfCS8Ex9Et2` (`09e6254`). Đã có bản vá bọc `try/catch` `JSON.parse` trong working tree cục bộ (`api/chat.ts:207-214`) nhưng **chưa được deploy**.

---

## 3. Kiểm toán CORS, Security Headers, Server Express & Bruno Collection

1. **CORS (`api/_cors.ts:1-15`, `DBSEC-17` & `DBSEC-33`)**:
   - Thiếu `https://khuphothongminh.vercel.app` trong `DEFAULT_ALLOWED_ORIGINS`.
   - Cho phép cố định `http://localhost:3000/5173/4173`, `http://127.0.0.1:*` trên cả môi trường Production (không kiểm tra `NODE_ENV`).
   - Mâu thuẫn header `Cross-Origin-Resource-Policy`: `vercel.json:41` và `server.ts:40` đặt `same-origin`, trong khi `api/_cors.ts:71` ghi đè `cross-origin`.
2. **CSP & Security Headers (`vercel.json:45`, `server.ts:16`, `DBSEC-17`)**:
   - `script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://unpkg.com`: `'unsafe-inline'` làm vô hiệu hóa phòng thủ XSS; `https://unpkg.com` là CDN công khai chứa hàng triệu gói npm (nguy cơ vượt CSP).
   - `connect-src` cho phép `https://generativelanguage.googleapis.com` không cần thiết (mọi lệnh gọi Gemini phải đi qua backend proxy).
3. **Express Server (`server.ts:19-25`, `DBSEC-30`)**:
   - `process.on("uncaughtException", ...)` chỉ ghi log mà **không thoát tiến trình (`process.exit(1)`)**, vi phạm khuyến nghị an toàn của Node.js (có thể làm server chạy tiếp ở trạng thái bộ nhớ lỗi).
   - Các middleware JSON dùng giới hạn `12mb` trên 4 route media nhưng không dùng thư viện rate-limit tập trung cho Express.
4. **Bruno Collection (`bruno/`, `DBSEC-32`)**:
   - `bruno/residents/search-by-name.bru:8` truy vấn cột `name, date_of_birth, residency_type` (không khớp cột thật `full_name, birth_date, status`) và gửi `Bearer {{SUPABASE_ANON_KEY}}` trong khi chú thích yêu cầu token `is_approved_staff`.
   - `bruno/businesses/get-hostels.bru:8` chọn cột `owner` thay vì `owner_name`.
   - Thiếu hoàn toàn request test cho 7 serverless endpoints `/api/*`.

---

## 4. Khuyến nghị Sửa lỗi (Safe vs Approval Split)

- **AUTO-FIX SAFE (Sửa trên nhánh `qa/audit-v2`)**:
  1. `api/ocr-document.ts`: Bắt buộc xác thực JWT cho **MỌI** `docType` (chuyển sang default-deny) + Fail-Closed (`503`) nếu thiếu `SUPABASE_SERVICE_ROLE_KEY` + thêm timeout `20s` cho Gemini & Supabase fetch + trả đúng mã HTTP 5xx khi lỗi.
  2. `api/staff-admin.ts`: Xóa hoàn toàn `linkedResident` khỏi response HTTP 201 của `action: "register"` (hoặc chỉ liên kết nội bộ khi Admin duyệt); chuẩn hóa thông báo lỗi `409` chống liệt kê tài khoản; đồng bộ mật khẩu >=8 ký tự có chữ hoa/thường/số; siết `GET /api/staff-admin` chỉ cho `admin` (hoặc ẩn CCCD/email người khác & bỏ side-effect ghi DB trên GET).
  3. `api/notifications.ts`: Bắt buộc Fail-Closed (`503/401`) cho Zalo Webhook nếu thiếu `appSecret` + kiểm tra `timestamp` trong cửa sổ 5 phút; yêu cầu xác thực 2 yếu tố / Zalo OAuth hoặc bỏ tra cứu theo `household_code` tuần tự ở `mini_app_lookup_resident` (không trả `managementStatus`); bổ sung `if (!caller.isAdmin)` cho các hành động nhạy cảm (`send_broadcast`, `send_zbs_smart_message`, `save_zalo_chat_ai_settings`, `link/unlink_cadre_zalo`, `ingest_zalo_browser_messages`, `sync_zbs_templates`); kiểm soát độ dài trường nhập & giới hạn buffer/redirect khi tải ảnh từ Zalo.
  4. `api/keepalive.ts`: Chỉ chạy `checkAndDispatchDue60mMeetings`/`Reports` khi `isScheduledProbe === true`; bắt buộc `CRON_SECRET` trên Production (Fail-Closed nếu thiếu `CRON_SECRET`, không tin `x-vercel-cron` đơn lẻ); ẩn `hasServiceRole` và số đếm nội bộ với request ẩn danh.
  5. `api/chat.ts`: Đồng bộ tập role chỉ còn `('admin', 'cadre')`; chỉ tin dữ liệu `context` từ CSDL (hoặc ép kiểu số thuần, tuyệt đối không nội suy chuỗi `fundBalanceText`/`titles` từ client vào `systemInstruction`).
  6. `api/_cors.ts`, `vercel.json`, `bruno/*`: Bổ sung `https://khuphothongminh.vercel.app`, chỉ cho phép `localhost` khi `NODE_ENV !== "production"`, loại `https://unpkg.com` khỏi CSP, cập nhật đúng tên cột trong `bruno/`.
- **REQUIRES APPROVAL**: Thiết lập biến môi trường `CRON_SECRET`, `ZALO_APP_SECRET`, kích hoạt Vercel Firewall / Upstash Redis rate limiting và triển khai bản vá lên Production `bdhkp3`.
